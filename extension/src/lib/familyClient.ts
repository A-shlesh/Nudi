// Family Connect in the background worker: invites, helpers, events, approvals and questions.
// Sharing covers selected events, approval details, and questions the elder sends with a domain and summary.
// Form values, credentials and full page URLs are kept out of these messages.

import { BACKEND_URL } from "../config";
import type { ApprovalReply, ApprovalStatus, BackgroundRequest, FamilyEvent, FamilyHelper, FamilyInbox, FamilyInvite, FamilyQuestion, FamilySafety, FamilyState, SafetyChoice } from "../types";
import { getJson, postForJson } from "./api";
import { SAFETY_KEY, EMPTY_SAFETY, cachedSafety } from "./safetyState";
import { redactFamilyText } from "./sanitize";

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

async function load(): Promise<FamilyState> {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  return { ...DEFAULT_STATE, ...(stored[STORAGE_KEY] as Partial<FamilyState> | undefined) };
}

async function save(state: FamilyState): Promise<FamilyState> {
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

/** Ask the backend who is connected or waiting. */
async function refresh(state: FamilyState): Promise<FamilyState> {
  if (!state.elderToken) return state;
  try {
    return await withServer(state, await getJson<ServerState>("/family/state", state.elderToken));
  } catch (error) {
    // 401: this family no longer exists on the backend, so start fresh next time.
    if (String(error).includes("401")) return save({ ...DEFAULT_STATE, elderName: state.elderName });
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
  return body;
}

async function elderCall(state: FamilyState, method: string, path: string, body?: unknown): Promise<FamilyState> {
  const response = await fetch(`${BACKEND_URL}${path}`, {
    method,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${state.elderToken}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Backend error ${response.status}`);
  return withServer(state, (await response.json()) as ServerState);
}

let safetyQueue: Promise<unknown> = Promise.resolve();
let pendingSafetyRead: Promise<FamilySafety> | undefined;

function syncSafety(choice?: SafetyChoice, accept?: boolean): Promise<FamilySafety> {
  if (!choice && pendingSafetyRead) return pendingSafetyRead;
  const task = safetyQueue.then(async () => {
    const { elderToken } = await load();
    let result = EMPTY_SAFETY;
    if (elderToken) {
      try {
        const operation = choice ? (accept ? "/accept" : "/decline") : "";
        const response = await fetch(`${BACKEND_URL}/family/safety${operation}`, {
          method: choice ? "POST" : "GET",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${elderToken}` },
          body: choice ? JSON.stringify(choice) : undefined,
          signal: AbortSignal.timeout(4000),
        });
        if (!response.ok) throw new Error("Safety settings unavailable");
        result = await response.json() as FamilySafety;
      } catch (error) {
        if (choice) throw error;
        return cachedSafety();
      }
    }
    await chrome.storage.local.set({ [SAFETY_KEY]: result });
    return result;
  });
  safetyQueue = task.catch(() => {});
  if (!choice) {
        const read = task.finally(() => { if (pendingSafetyRead === read) pendingSafetyRead = undefined; });
    pendingSafetyRead = read;
    return read;
  }
  pendingSafetyRead = undefined;
  return task;
}

export async function handleFamily(request: BackgroundRequest): Promise<unknown> {
  let state = await load();

  switch (request.type) {
    case "family:safety":
      return syncSafety();

    case "family:safety-choice":
      return syncSafety(request.choice, request.accept);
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
      const reply = await getJson<{ status: ApprovalStatus; decided_by: string | null }>(
        `/approvals/${request.approvalId}`, state.elderToken ?? "",
      );
      return { status: reply.status, decidedBy: reply.decided_by } satisfies ApprovalReply;
    }
  }
  return null;
}
