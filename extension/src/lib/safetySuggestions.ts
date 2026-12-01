// Let Ajji approve or decline each stricter family suggestion.

import type { FamilySafety, SafetyChoice } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { cachedSafety, SAFETY_KEY } from "./safetyState";
import { el } from "./ui";

export function buildSafetySuggestions(): HTMLElement {
  const box = el("section", "safety-suggestions");
  box.hidden = true;
  box.setAttribute("aria-label", t("safety.familySuggestions"));
  let current = "";
  let busy = false;

  function card(text: string, choice: SafetyChoice): HTMLElement {
    const row = el("div", "notice safety-suggestion");
    const content = el("div", "");
    const status = el("p", "muted");
    status.setAttribute("role", "status");
    const actions = el("div", "controls-row");
    const allow = el("button", "btn primary", t("safety.familyAccept")) as HTMLButtonElement;
    const skip = el("button", "btn secondary", t("safety.familyDecline")) as HTMLButtonElement;
    async function decide(accept: boolean) {
      if (busy) return;
      busy = true;
      allow.disabled = skip.disabled = true;
      try {
        render(await askBackground<FamilySafety>({ type: "family:safety-choice", choice, accept }));
        (box.querySelector<HTMLElement>("button") ?? box.parentElement?.querySelector<HTMLElement>("button"))?.focus();
      } catch {
        status.textContent = t("safety.familyUpdateError");
        void askBackground({ type: "family:safety" }).catch(() => {});
      } finally {
        allow.disabled = skip.disabled = false;
        busy = false;
      }
    }
    allow.onclick = () => decide(true);
    skip.onclick = () => decide(false);
    actions.append(allow, skip);
    content.append(el("p", "", text), actions, status);
    row.append(content);
    return row;
  }

  function render(state: FamilySafety) {
    if (!box.isConnected) return;
    const blocked = state.blocked_sites.filter((item) => item.status === "suggested").slice(0, 1);
    const limit = state.spending_limit?.status === "suggested" ? state.spending_limit : null;
    const signature = JSON.stringify([blocked, limit]);
    if (signature === current) return;
    current = signature;
    const rows = blocked.map((block) => card(t("safety.familySuggestBlock", { site: block.site }),
      { kind: "block", site: block.site, revision: block.revision }));
    if (limit && rows.length === 0) rows.push(card(t("safety.familySuggestLimit", { amount: limit.amount }),
      { kind: "limit", revision: limit.revision }));
    box.replaceChildren(el("h2", "", t("safety.familySuggestions")), ...rows);
    box.hidden = rows.length === 0;
  }

  function changed(changes: Record<string, chrome.storage.StorageChange>) {
    if (!box.isConnected) {
      chrome.storage.local.onChanged.removeListener(changed);
      return;
    }
    if (changes[SAFETY_KEY]?.newValue) render(changes[SAFETY_KEY].newValue);
  }
  chrome.storage.local.onChanged.addListener(changed);
  void cachedSafety().then(render);
  const refresh = () => void askBackground<FamilySafety>({ type: "family:safety" }).then(render).catch(() => {});
  refresh();
  const timer = window.setInterval(() => {
    if (!box.isConnected) {
      window.clearInterval(timer);
      chrome.storage.local.onChanged.removeListener(changed);
    } else if (document.visibilityState === "visible") refresh();
  }, 5000);
  return box;
}
