// Family Link pairing, events, approvals and questions in the background worker.
// Sharing covers selected events, approval details, and questions the elder sends with a domain and summary.
// Form values, credentials and full page URLs are kept out of these messages.

import { BACKEND_URL } from "../config";
import type { ApprovalStatus, BackgroundRequest, FamilyEvent, FamilyInbox, FamilyQuestion, FamilyState, SafetySettings } from "../types";
import { getJson, postForJson } from "./api";
import { redactFamilyText } from "./sanitize";
import { cachedSafety, DEFAULT_SAFETY, SAFETY_KEY } from "./safetySettings";

// Keep the existing local pairing and give each cloud backend its own pairing.
const STORAGE_KEY = BACKEND_URL === "http://localhost:8787" ? "nudiFamily" : `nudiFamily:${BACKEND_URL}`;
const DEFAULT_STATE: FamilyState = {
  familyId: null,
  elderToken: null,
  elderName: "Ajji",
  familyName: null,
  status: "none",
  sharingOn: true,
  pairCode: null,
};

async function load(): Promise<FamilyState> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return { ...DEFAULT_STATE, ...(stored[STORAGE_KEY] as Partial<FamilyState> | undefined) };
}

async function save(state: FamilyState): Promise<FamilyState> {
  const cache = await cachedSafety();
  if (cache && (state.status !== "paired" || cache.familyId !== state.familyId)) {
    await chrome.storage.local.remove(SAFETY_KEY);
  }
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
  return state;
}

/** Ask the backend whether someone has entered our code yet. */
async function refresh(state: FamilyState): Promise<FamilyState> {
  if (!state.elderToken || state.status === "none") return state;
  try {
    const reply = await getJson<{ status: string; family_name: string | null; sharing_on: boolean }>(
      "/family/pair/status",
      state.elderToken,
      AbortSignal.timeout(2500),
    );
    if (reply.status === "expired" || reply.status === "rejected" || reply.status === "unpaired") return save({ ...DEFAULT_STATE, elderName: state.elderName });
    return save({
      ...state,
      status: reply.status as FamilyState["status"],
      familyName: reply.family_name,
      sharingOn: reply.sharing_on,
      pairCode: reply.status === "paired" ? null : state.pairCode,
    });
  } catch {
    return state; // backend offline: keep what we know
  }
}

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

let safetyQueue: Promise<unknown> = Promise.resolve();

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
    if (current && Date.now() - current.checkedAt < 3000) return current.settings;
    try {
      settings = await getJson<SafetySettings>("/family/safety", state.elderToken, AbortSignal.timeout(2500));
    } catch {
      return current?.settings ?? DEFAULT_SAFETY;
    }
  }
  const latest = await load();
  if (latest.status !== "paired" || latest.elderToken !== state.elderToken) return DEFAULT_SAFETY;
  await chrome.storage.local.set({ [SAFETY_KEY]: { familyId: state.familyId, checkedAt: Date.now(), settings } });
  return settings;
}

export async function handleFamily(request: BackgroundRequest): Promise<unknown> {
  if (request.type === "family:safety" || request.type === "family:safety-answer") {
    const result = safetyQueue.then(() => safetyRequest(request));
    safetyQueue = result.catch(() => {});
    return result;
  }
  const state = await load();

  switch (request.type) {
    case "family:state":
      return refresh(state);

    case "family:start": {
      const reply = await postForJson<{ family_id: string; code: string; elder_token: string }>(
        "/family/pair/start",
        { elder_name: request.elderName },
      );
      return save({
        ...DEFAULT_STATE,
        elderName: request.elderName,
        familyId: reply.family_id,
        elderToken: reply.elder_token,
        pairCode: reply.code,
        status: "waiting",
      });
    }

    case "family:answer": {
      await postForJson("/family/pair/answer", { allow: request.allow }, state.elderToken ?? "");
      return refresh(state);
    }

    case "family:sharing": {
      await postForJson("/family/sharing", { on: request.on }, state.elderToken ?? "");
      return save({ ...state, sharingOn: request.on });
    }

    case "family:disconnect":
      // Tell the backend first, so the family member's access really ends.
      if (state.elderToken) await postForJson("/family/unpair", {}, state.elderToken).catch(() => {});
      return save({ ...DEFAULT_STATE, elderName: state.elderName });

    case "family:event":
      if (!canShare(state)) return { stored: false };
      return postForJson("/events", eventBody(request.event), state.elderToken!).catch(() => ({ stored: false }));

    case "family:ask-approval": {
      if (state.status !== "paired" || !state.sharingOn) throw new Error("Family is not connected");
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
        : { questions: [], call_number: null };

    case "family:send-question":
      if (!canShare(state)) throw new Error("Family Link is not on.");
      return postForJson<FamilyQuestion>("/family/questions", {
        id: request.id,
        question: redactFamilyText(request.question),
        site: request.site,
        summary: redactFamilyText(request.summary),
        language: request.language,
      }, state.elderToken!);

    case "family:approval-status": {
      const reply = await getJson<{ status: ApprovalStatus }>(`/approvals/${request.approvalId}`, state.elderToken ?? "");
      return reply.status;
    }
  }
  return null;
}
