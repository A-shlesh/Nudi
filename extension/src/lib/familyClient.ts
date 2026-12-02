// Family Connect in the background worker: invites, helpers, events, approvals and questions.
// Sharing covers selected events, approval details, and questions the elder sends with a domain and summary.
// Form values, credentials and full page URLs are kept out of these messages.

import { BACKEND_URL } from "../config";
import { deviceHeaders } from "./device";
import type { ApprovalReply, ApprovalStatus, BackgroundRequest, FamilyEvent, FamilyHelper, FamilyInbox, FamilyInvite, FamilyQuestion, FamilyState, SafetySettings } from "../types";
import { getJson, postForJson } from "./api";
import { redactFamilyText } from "./sanitize";
import { cachedSafety, DEFAULT_SAFETY, SAFETY_KEY } from "./safetySettings";
import { getHistory } from "./history";

// Each backend gets its own family.
const STORAGE_KEY = BACKEND_URL === "http://localhost:8787" ? "nudiFamilyConnect" : `nudiFamilyConnect:${BACKEND_URL}`;
const DEFAULT_STATE: FamilyState = {
  familyId: null,
  elderToken: null,
  elderName: "Ajji",
  sharingOn: true,
  helpers: [],
  status: "none",
  familyName: null,
};

type ServerState = { family_id: string; elder_name: string; sharing_on: boolean; helpers: FamilyHelper[] };

/** This browser's saved family state (or the empty default). */
async function load(): Promise<FamilyState> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return { ...DEFAULT_STATE, ...(stored[STORAGE_KEY] as Partial<FamilyState> | undefined) };
}

/** Saves the family state, and drops cached safety settings that belong to another family. */
async function save(state: FamilyState): Promise<FamilyState> {
  const cache = await cachedSafety();
  if (cache && (state.status !== "paired" || cache.familyId !== state.familyId)) {
    await chrome.storage.local.remove(SAFETY_KEY);
  }
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  return state;
}

/** Fill in the fields the rest of Nudi reads: who is connected, and what to call them. */
function withServer(state: FamilyState, server: ServerState): Promise<FamilyState> {
  const connected = server.helpers.filter((helper) => helper.status === "connected");
  return save({
    ...state,
    familyId: server.family_id,
    sharingOn: server.sharing_on,
    helpers: server.helpers,
    status: connected.length ? "paired" : "none",
    familyName: connected.length === 1 ? connected[0].name : null, // several: messages say "your family"
  });
}

// The last "What Nudi stopped" list sent, per family, so the same list is not sent again.
const HISTORY_SENT_KEY = "nudiHistorySent";

/** Share the "What Nudi stopped" list with the family (sharing must be on). Only domains, amounts and reasons. */
async function syncHistory(state: FamilyState): Promise<void> {
  if (!canShare(state)) return;
  const items = (await getHistory()).map((item) => ({
    ...item, reasons: item.reasons.map(redactFamilyText),
  }));
  const fingerprint = `${state.familyId}:${JSON.stringify(items)}`;
  const sent = await chrome.storage.local.get(HISTORY_SENT_KEY);
  if (sent[HISTORY_SENT_KEY] === fingerprint) return;
  await postForJson("/family/history", { items }, state.elderToken!);
  await chrome.storage.local.set({ [HISTORY_SENT_KEY]: fingerprint });
}

/** Ask the backend who is connected or waiting. */
async function refresh(state: FamilyState): Promise<FamilyState> {
  if (!state.elderToken) return state;
  try {
    const fresh = await withServer(state, await getJson<ServerState>("/family/state", state.elderToken, AbortSignal.timeout(2500)));
    // A family member who joined later also sees the history from before.
    syncHistory(fresh).catch(() => {});
    return fresh;
  } catch (error) {
    // 401: this family no longer exists on the backend, so start fresh next time.
    if (String(error).includes("401")) return save({ ...DEFAULT_STATE, elderName: state.elderName });
    return state; // backend offline: keep what we know
  }
}

/** True only when a helper is connected and sharing is on. Nothing is sent to family otherwise. */
function canShare(state: FamilyState): boolean {
  return state.status === "paired" && state.sharingOn && state.elderToken !== null;
}

/** Copy ONLY the allowed fields of an event, nothing else. */
function eventBody(event: FamilyEvent): Record<string, unknown> {
  const body: Record<string, unknown> = { kind: event.kind };
  if ("level" in event) body.level = event.level;
  if ("amount" in event) body.amount = event.amount;
  if ("amount_saved" in event) body.amount_saved = event.amount_saved;
  if ("site" in event) body.site = event.site;
  return body;
}

/** A call made with the elder's token that returns the new family state (allow or remove a helper). */
async function elderCall(state: FamilyState, method: string, path: string, body?: unknown): Promise<FamilyState> {
  const response = await fetch(`${BACKEND_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${state.elderToken}`, ...(await deviceHeaders()) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Backend error ${response.status}`);
  return withServer(state, (await response.json()) as ServerState);
}

let safetyQueue: Promise<unknown> = Promise.resolve();

/**
 * Reads the family safety settings (blocked sites, spending limit), or accepts/declines a suggestion.
 * Uses a 3-second cache so every page does not ask the backend.
 */
async function safetyRequest(request: Extract<BackgroundRequest, { type: "family:safety" | "family:safety-answer" }>) {
  const state = await load();
  if (state.status !== "paired" || !state.familyId || !state.elderToken) return DEFAULT_SAFETY;
  const cache = await cachedSafety();
  const current = cache?.familyId === state.familyId ? cache : undefined;
  let settings: SafetySettings;
  if (request.type === "family:safety-answer") {
    settings = await postForJson<SafetySettings>(
      request.accept ? "/family/safety/accept" : "/family/safety/decline",
      { kind: request.kind, id: request.id },
      state.elderToken,
    );
  } else {
    if (!request.fresh && current && Date.now() - current.checkedAt < 3000) return current.settings;
    try {
      settings = await getJson<SafetySettings>("/family/safety", state.elderToken, AbortSignal.timeout(2500));
    } catch (error) {
      if (error instanceof Error && ["Backend error 401", "Backend error 409"].includes(error.message)) {
        await refresh(state);
        return DEFAULT_SAFETY;
      }
      return current?.settings ?? DEFAULT_SAFETY;
    }
  }
  const latest = await load();
  if (latest.status !== "paired" || latest.elderToken !== state.elderToken) return DEFAULT_SAFETY;
  await chrome.storage.local.set({ [SAFETY_KEY]: { familyId: state.familyId, checkedAt: Date.now(), settings } });
  return settings;
}

/** Entry point for every "family:*" message: invites, helpers, events, approvals, questions and safety. */
export async function handleFamily(request: BackgroundRequest): Promise<unknown> {
  if (request.type === "family:safety" || request.type === "family:safety-answer") {
    const result = safetyQueue.then(() => safetyRequest(request));
    safetyQueue = result.catch(() => {});
    return result;
  }
  let state = await load();

  switch (request.type) {
    case "family:state":
      return refresh(state);

    case "family:invite": {
      // The family is created the first time she taps Add family.
      if (!state.elderToken) {
        const started = await postForJson<{ family_id: string; elder_token: string }>(
          "/family/start",
          { elder_name: request.elderName },
        );
        state = await save({ ...DEFAULT_STATE, elderName: request.elderName, familyId: started.family_id, elderToken: started.elder_token });
      }
      const reply = await postForJson<{ invite_url: string; qr_image: string; expires_in_seconds: number }>(
        "/family/invite", {}, state.elderToken!,
      );
      return { inviteUrl: reply.invite_url, qrImage: reply.qr_image, expiresAt: Date.now() + reply.expires_in_seconds * 1000 } satisfies FamilyInvite;
    }

    case "family:answer":
      return elderCall(state, "POST", `/family/helpers/${encodeURIComponent(request.helperId)}/answer`, { allow: request.allow });

    case "family:remove":
      return elderCall(state, "DELETE", `/family/helpers/${encodeURIComponent(request.helperId)}`);

    case "family:sharing": {
      await postForJson("/family/sharing", { on: request.on }, state.elderToken ?? "");
      return save({ ...state, sharingOn: request.on });
    }

    case "family:history":
      await syncHistory(state).catch(() => {});
      return true;

    case "family:event":
      if (!canShare(state)) return { stored: false };
      return postForJson("/events", eventBody(request.event), state.elderToken!).catch(() => ({ stored: false }));

    case "family:ask-approval": {
      if (!canShare(state)) throw new Error("Family is not connected");
      return postForJson<{ approval_id: string }>(
        "/approvals",
        // The backend writes the reasons itself from the site and its age.
        { kind: request.kind, site: request.site, amount: request.amount, age_days: request.ageDays },
        state.elderToken!,
      );
    }

    case "family:questions":
      return state.status === "paired" && state.elderToken
        ? getJson<FamilyInbox>("/family/questions", state.elderToken)
        : { questions: [], calls: [] };

    case "family:send-question":
      if (!canShare(state)) throw new Error("Family sharing is not on.");
      return postForJson<FamilyQuestion>("/family/questions", {
        id: request.id,
        question: redactFamilyText(request.question),
        site: request.site,
        summary: redactFamilyText(request.summary),
        language: request.language,
      }, state.elderToken!);

    case "family:approval-status": {
      const reply = await getJson<{ status: ApprovalStatus; decided_by: string | null; quick?: ApprovalReply["quick"] }>(
        `/approvals/${request.approvalId}`, state.elderToken ?? "",
      );
      return { status: reply.status, decidedBy: reply.decided_by, quick: reply.quick } satisfies ApprovalReply;
    }
  }
  return null;
}
