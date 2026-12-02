// The "Family" section of the side panel: Family Connect.
// She taps Add family, a family member scans the QR code (or opens the WhatsApp link),
// and she taps Allow. Any number of people can join; Remove cuts off only that person.
// The sharing notice lists events, approvals and the questions the elder explicitly sends.

import type { FamilyHelper, FamilyInvite, FamilyState } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { buildFold } from "./panelParts";
import { buildSafetySuggestions, clearSafetyAnnouncements } from "./safetySuggestions";
import { getSettings } from "./settings";
import { el } from "./ui";
import { speak } from "./voice";

const CHECK_EVERY_MS = 3000;
const SHARED = [
  "family.sharedTask", "family.sharedScam", "family.sharedExtra", "family.sharedHelp", "family.sharedResult",
  "family.sharedQuestion",
  "safety.shared",
] as const;

/** The "What family can see" list, so the elder knows exactly what is shared. */
function sharedList(): HTMLElement {
  const details = el("details", "shared-details");
  details.append(el("summary", "", t("family.sharedTitle")));
  const list = el("ul", "");
  SHARED.forEach((item) => list.append(el("li", "", t(item))));
  details.append(list, el("p", "never-shared", t("family.private")));
  return details;
}

/** A button that opens WhatsApp with the invite link already typed in. */
function whatsappLink(invite: FamilyInvite, elderName: string): HTMLAnchorElement {
  const link = el("a", "btn secondary whatsapp", t("family.whatsapp")) as HTMLAnchorElement;
  const text = t("family.whatsappText", { name: elderName, link: invite.inviteUrl });
  link.href = "https://wa.me/?text=" + encodeURIComponent(text);
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

/** The Family section of the side panel: invite (QR or WhatsApp), allow or remove helpers, pause sharing. */
export function buildFamilySection(onChange: (state: FamilyState) => void): HTMLElement {
  // A folded section titled "Family"; the right side shows the status at a glance.
  const { fold, body } = buildFold(t("common.family"), false);
  fold.classList.add("family");
  const statusTag = el("span", "fold-extra");
  fold.querySelector("summary")!.append(statusTag);
  let state: FamilyState | undefined;
  let invite: FamilyInvite | null = null;
  let timer: number | undefined;
  let safety: HTMLElement | undefined;
  const announced = new Set<string>(); // helpers whose "wants to help you" was already spoken

  async function call<T>(request: Parameters<typeof askBackground>[0], apply: (reply: T) => void): Promise<void> {
    if (!fold.isConnected) return;
    try {
      const reply = await askBackground<T>(request);
      if (!fold.isConnected) return;
      apply(reply);
      draw();
    } catch {
      body.replaceChildren(el("p", "muted", t("family.unreachable")));
      schedule();
    }
  }
  const refresh = () => call<FamilyState>({ type: "family:state" }, (next) => { state = next; });
  const update = (request: Parameters<typeof askBackground>[0]) => call<FamilyState>(request, (next) => { state = next; });

  function schedule(): void {
    window.clearTimeout(timer);
    const waiting = invite || state?.helpers.some((helper) => helper.status === "request");
    if (waiting) timer = window.setTimeout(refresh, CHECK_EVERY_MS);
  }

  function requestBox(helper: FamilyHelper): HTMLElement {
    const box = el("div", "family-request");
    const allow = el("button", "btn primary", t("family.allow"));
    const deny = el("button", "link-btn", t("family.deny"));
    allow.onclick = () => update({ type: "family:answer", helperId: helper.id, allow: true });
    deny.onclick = () => update({ type: "family:answer", helperId: helper.id, allow: false });
    box.append(el("p", "request-text", t("family.request", { person: helper.name })), allow, deny);
    if (!announced.has(helper.id)) {
      announced.add(helper.id);
      speak(t("family.requestVoice", { person: helper.name }), getSettings().language);
    }
    return box;
  }

  function inviteBox(current: FamilyInvite, elderName: string): HTMLElement {
    const box = el("div", "family-invite");
    const qr = el("img", "family-qr") as HTMLImageElement;
    qr.src = current.qrImage;
    qr.alt = t("family.qrAlt");
    const cancel = el("button", "link-btn", t("common.cancel"));
    cancel.onclick = () => { invite = null; draw(); };
    box.append(el("p", "", t("family.inviteHelp")), qr, whatsappLink(current, elderName), el("p", "muted", t("family.inviteTime")), cancel);
    return box;
  }

  function personRow(helper: FamilyHelper): HTMLElement {
    const row = el("li", "family-person");
    const remove = el("button", "link-btn", t("family.remove"));
    remove.onclick = () => {
      if (window.confirm(t("family.removeConfirm", { person: helper.name }))) {
        update({ type: "family:remove", helperId: helper.id });
      }
    };
    row.append(el("strong", "", helper.name), el("span", "muted", t("family.connected")), remove);
    return row;
  }

  function draw(): void {
    window.clearTimeout(timer);
    if (!fold.isConnected || !state) return;
    if (invite && invite.expiresAt < Date.now()) invite = null;
    const connected = state.helpers.filter((helper) => helper.status === "connected");
    const waiting = state.helpers.find((helper) => helper.status === "request");
    if (waiting) invite = null; // the invite was used: now she only has to Allow

    statusTag.textContent = t(connected.length ? (state.sharingOn ? "family.on" : "family.paused")
      : invite || waiting ? "family.connecting" : "family.disconnected");
    if (invite || waiting) fold.open = true; // open by itself when she must act

    const parts: HTMLElement[] = [];
    if (waiting) parts.push(requestBox(waiting));
    if (connected.length) {
      const people = el("ul", "family-people");
      connected.forEach((helper) => people.append(personRow(helper)));
      parts.push(people);
    } else if (!waiting) {
      parts.push(el("p", "", t("family.connectHelp")));
    }

    if (invite) {
      parts.push(inviteBox(invite, state.elderName));
    } else if (!waiting) {
      const add = el("button", connected.length ? "btn secondary" : "btn primary", t(connected.length ? "family.addMore" : "family.add"));
      let nameInput: HTMLInputElement | null = null;
      if (!state.elderToken) {
        // Asked only once, before the very first invite.
        const nameLabel = el("label", "ask-label", t("family.name"));
        nameInput = el("input", "ask-input") as HTMLInputElement;
        nameInput.id = "nudi-elder-name";
        nameInput.value = t("family.elder");
        nameLabel.setAttribute("for", nameInput.id);
        parts.push(nameLabel, nameInput);
      }
      add.onclick = () => {
        const elderName = nameInput?.value.trim() || state?.elderName || t("family.elder");
        call<FamilyInvite>({ type: "family:invite", elderName }, (next) => { invite = next; })
          .then(() => (invite ? refresh() : undefined));
      };
      parts.push(add);
    }

    if (connected.length) {
      safety ??= buildSafetySuggestions(() => { fold.open = true; });
      parts.push(safety);
      const toggle = el("button", "toggle");
      toggle.append(el("span", "track"), el("span", "", t("family.share")));
      toggle.setAttribute("aria-pressed", String(state.sharingOn));
      toggle.onclick = () => update({ type: "family:sharing", on: !state!.sharingOn });
      parts.push(toggle);
      if (!state.sharingOn) parts.push(el("p", "muted", t("family.pausedHelp")));
    } else {
      safety = undefined;
      clearSafetyAnnouncements();
    }
    parts.push(sharedList());
    body.replaceChildren(...parts);

    onChange(state);
    schedule();
  }

  queueMicrotask(refresh);
  return fold;
}
