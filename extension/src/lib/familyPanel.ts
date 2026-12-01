// The "Family" section of the side panel.
//   not connected -> "Connect family" button
//   waiting       -> shows the 6-digit code to give to the family member
//   request       -> "Sushant wants to connect. Allow?"  [Allow] [Don't allow]
//   paired        -> "Sharing with family: ON", a pause switch, and exactly what is shared
// The elder must tap Allow: nothing is shared before that.

import type { FamilyState } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { buildFold } from "./panelParts";
import { getSettings } from "./settings";
import { el } from "./ui";
import { speak } from "./voice";

const CHECK_EVERY_MS = 3000;

// What Family Link shares, word for word. Shown to the elder before and after pairing.
const SHARED = [
  "family.sharedTask", "family.sharedScam", "family.sharedExtra", "family.sharedHelp", "family.sharedResult",
] as const;

function sharedList(): HTMLElement {
  const details = el("details", "shared-details");
  details.append(el("summary", "", t("family.sharedTitle")));
  const list = el("ul", "");
  SHARED.forEach((item) => list.append(el("li", "", t(item))));
  details.append(list, el("p", "never-shared", t("family.private")));
  return details;
}

/** Build the section. onChange is called when pairing state changes (to redraw the header badge). */
export function buildFamilySection(onChange: (state: FamilyState) => void): HTMLElement {
  // A folded section titled "Family"; the right side shows the status at a glance.
  const { fold, body } = buildFold(t("common.family"), false);
  fold.classList.add("family");
  const statusTag = el("span", "fold-extra");
  fold.querySelector("summary")!.append(statusTag);
  let timer: number | undefined;
  let lastStatus = "";

  async function call(request: Parameters<typeof askBackground>[0]): Promise<void> {
    try {
      const state = await askBackground<FamilyState>(request);
      draw(state);
    } catch {
      body.replaceChildren(el("p", "muted", t("family.unreachable")));
    }
  }

  function draw(state: FamilyState): void {
    window.clearTimeout(timer);
    if (!fold.isConnected) return;
    statusTag.textContent = t(state.status === "paired" ? (state.sharingOn ? "family.on" : "family.paused")
      : state.status === "none" ? "family.disconnected" : "family.connecting");
    // Open by itself when the elder must act (show the code, or Allow / Don't allow).
    if (state.status === "waiting" || state.status === "request") fold.open = true;

    if (state.status === "none") {
      const nameLabel = el("label", "ask-label", t("family.name"));
      const nameInput = el("input", "ask-input") as HTMLInputElement;
      nameInput.id = "nudi-elder-name";
      nameInput.value = state.elderName;
      nameLabel.setAttribute("for", nameInput.id);
      const connect = el("button", "btn secondary", t("family.connect"));
      connect.onclick = () => call({ type: "family:start", elderName: nameInput.value.trim() || "Ajji" });
      body.replaceChildren(
        el("p", "", t("family.connectHelp")),
        nameLabel,
        nameInput,
        connect,
        sharedList(),
      );
    } else if (state.status === "waiting") {
      const code = el("div", "pair-code", (state.pairCode ?? "").split("").join(" "));
      code.setAttribute("aria-label", t("family.code", { code: state.pairCode ?? "" }));
      const cancel = el("button", "link-btn", t("common.cancel"));
      cancel.onclick = () => call({ type: "family:disconnect" });
      body.replaceChildren(
        el("p", "", t("family.codeHelp")),
        code,
        el("p", "muted", t("family.codeTime")),
        cancel,
      );
    } else if (state.status === "request") {
      const person = state.familyName ?? t("family.someone");
      const allow = el("button", "btn primary", t("family.allow"));
      const deny = el("button", "btn secondary", t("family.deny"));
      allow.onclick = () => call({ type: "family:answer", allow: true });
      deny.onclick = () => call({ type: "family:answer", allow: false });
      const buttons = el("div", "controls-row");
      buttons.append(allow, deny);
      body.replaceChildren(el("p", "request-text", t("family.request", { person })), sharedList(), buttons);
      if (lastStatus !== "request") speak(t("family.requestVoice", { person }), getSettings().language);
    } else {
      const toggle = el("button", "toggle");
      toggle.append(el("span", "track"), el("span", "", t("family.share")));
      toggle.setAttribute("aria-pressed", String(state.sharingOn));
      toggle.onclick = () => call({ type: "family:sharing", on: !state.sharingOn });
      const disconnect = el("button", "link-btn", t("family.disconnect"));
      disconnect.onclick = () => call({ type: "family:disconnect" });
      const status = t(state.sharingOn ? "family.connectedHelp" : "family.pausedHelp", {
        person: state.familyName ?? t("family.yours"),
      });
      body.replaceChildren(el("p", "", status), toggle, sharedList(), disconnect);
    }

    lastStatus = state.status;
    onChange(state);
    // While waiting for the family member, check every few seconds.
    if (state.status === "waiting" || state.status === "request") {
      timer = window.setTimeout(() => call({ type: "family:state" }), CHECK_EVERY_MS);
    }
  }

  call({ type: "family:state" });
  return fold;
}
