// Review family suggestions and show the rules already in force.

import type { SafetySettings } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { el } from "./ui";
import { speak } from "./voice";

let announced: string[] = [];

/** Forgets which suggestions were already read aloud. */
export function clearSafetyAnnouncements(): void {
  announced = [];
}

/** Shows family's suggested rules (block a site, a spending limit) with Accept and Decline. */
export function buildSafetySuggestions(openFamily: () => void): HTMLElement {
  const section = el("section", "safety-suggestions");
  const heading = el("h3", "", t("safety.settings"));
  const list = el("div", "stack");
  const status = el("p", "muted");
  status.setAttribute("role", "status");
  section.append(heading, list, status);
  let previous = "";
  let busy = false;

  function draw(settings: SafetySettings) {
    const signature = JSON.stringify(settings);
    if (signature === previous) return;
    previous = signature;
    list.replaceChildren();
    const { blocked_sites: blocks, suggested_limit: suggested, spending_limit: active } = settings;
    const suggestions = blocks.filter((block) => block.status === "suggested").map((block) => ({
      id: block.id, kind: "block" as const,
      text: t("safety.suggestBlock", { person: block.added_by, site: block.site }),
    }));
    const items: Array<{ id: string; kind: "block" | "limit"; text: string }> = [...suggestions];
    if (suggested) items.push({
      id: suggested.id, kind: "limit",
      text: t("safety.suggestLimit", { person: suggested.set_by, amount: money(suggested.amount) }),
    });
    const next = items.find((item) => !announced.includes(item.id));
    announced = items.map((item) => item.id);
    if (next) {
      openFamily();
      speak(next.text);
    }
    for (const item of items) {
      const card = el("div", "safety-suggestion");
      const buttons = el("div", "controls-row");
      const allow = el("button", "btn primary", t("safety.accept")) as HTMLButtonElement;
      const decline = el("button", "btn secondary", t("safety.decline")) as HTMLButtonElement;
      allow.onclick = () => void answer(item.kind, item.id, true);
      decline.onclick = () => void answer(item.kind, item.id, false);
      buttons.append(allow, decline);
      card.append(el("p", "", item.text), buttons);
      list.append(card);
    }
    const activeBlocks = blocks.filter((block) => block.status === "active");
    for (const block of activeBlocks) list.append(el("p", "", t("safety.activeBlock", { site: block.site })));
    if (active) list.append(el("p", "", t("safety.activeLimit", { amount: money(active.amount) })));
    section.hidden = !items.length && !activeBlocks.length && !active && !status.textContent;
  }

  async function answer(kind: "block" | "limit", id: string, accept: boolean) {
    if (busy) return;
    busy = true;
    list.querySelectorAll("button").forEach((button) => { button.disabled = true; });
    try {
      const settings = await askBackground<SafetySettings>({ type: "family:safety-answer", kind, id, accept });
      status.textContent = t(accept ? "safety.accepted" : "safety.declined");
      draw(settings);
      if (accept) void askBackground({ type: "family:event", event: { kind: "safety_accepted" } }).catch(() => {});
    } catch {
      status.textContent = t("safety.tryAgain");
    } finally {
      busy = false;
      list.querySelectorAll("button").forEach((button) => { button.disabled = false; });
      status.tabIndex = -1;
      status.focus();
    }
  }

  async function refresh() {
    if (!section.isConnected) return;
    if (!busy) {
      const settings = await askBackground<SafetySettings>({ type: "family:safety" }).catch(() => null);
      if (settings && section.isConnected && !busy) draw(settings);
    }
    if (section.isConnected) window.setTimeout(() => void refresh(), 3500);
  }

  section.hidden = true;
  queueMicrotask(() => void refresh());
  return section;
}

/** "₹1,00,000" in Indian number style. */
function money(amount: number): string {
  return "₹" + amount.toLocaleString("en-IN");
}
