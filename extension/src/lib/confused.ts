// Recaps the user's goal, current page and one safe next step.

import type { Action, PageSnapshot } from "../types";
import { t } from "./i18n";
import { redactText } from "./sanitize";
import { loadSite, type SiteMemory } from "./siteMemory";
import { el } from "./ui";
import { speak, speakAlways, stopSpeaking } from "./voice";

interface Options {
  page: PageSnapshot;
  actions: Action[];
  risky: boolean;
  goBack: () => Promise<void>;
  askFamily: () => void;
}

function lines(options: Options, memory: SiteMemory): string[] {
  const goal = redactText(memory.goal).trim();
  const page = redactText(options.page.title ?? "").trim();
  const previous = memory.questions.at(-1);
  const action = options.actions.find((item) => item.element_id === previous?.elementId && !item.is_payment);
  const target = options.page.elements.find((element) => element.id === action?.element_id);
  const label = target && previous?.answer.includes(target.label) ? redactText(target.label).trim() : "";
  const next = options.risky ? t("confused.stop")
    : label ? t("confused.next", { label })
    : t("confused.askNext");
  return [
    goal ? t("confused.goal", { goal }) : t("confused.noGoal"),
    page ? t("confused.page", { page }) : t("confused.noPage"),
    next,
  ];
}

export function buildConfused(options: Options): HTMLElement {
  const section = el("section", "confused");
  const trigger = el("button", "btn secondary confused-trigger", t("confused.title"));
  const dialog = el("dialog", "confused-dialog") as HTMLDialogElement;
  dialog.setAttribute("aria-label", t("confused.title"));
  const title = el("h2", "", t("confused.title"));
  const close = el("button", "close-x", "×");
  close.setAttribute("aria-label", t("common.close"));
  close.autofocus = true;
  const recap = el("div", "confused-recap");
  recap.setAttribute("role", "status");
  const hear = el("button", "btn primary", t("confused.hear")) as HTMLButtonElement;
  const back = el("button", "btn secondary", t("confused.back")) as HTMLButtonElement;
  const family = el("button", "btn secondary", t("confused.family"));
  const status = el("p", "muted");
  status.setAttribute("role", "status");
  let take = 0;
  let narration = "";

  trigger.onclick = async () => {
    const opened = ++take;
    status.textContent = "";
    recap.replaceChildren(el("p", "", t("common.wait")));
    hear.disabled = true;
    dialog.showModal();
    const memory = await loadSite(options.page.url);
    if (!dialog.open || !dialog.isConnected || opened !== take) return;
    const recapLines = lines(options, memory);
    recap.replaceChildren(...recapLines.map((line) => el("p", "", line)));
    narration = recapLines.join(" ");
    hear.disabled = false;
    void speak(narration);
  };
  function dismiss(): void {
    dialog.close();
    stopSpeaking();
    trigger.focus();
  }

  close.onclick = dismiss;
  dialog.oncancel = (event) => {
    event.preventDefault();
    dismiss();
  };
  hear.onclick = () => speakAlways(narration);
  back.onclick = async () => {
    back.disabled = true;
    try {
      await options.goBack();
      if (dialog.open) dismiss();
    } catch {
      status.textContent = t("confused.noBack");
    } finally {
      back.disabled = false;
    }
  };
  family.onclick = () => {
    dismiss();
    options.askFamily();
  };

  const buttons = el("div", "confused-actions");
  buttons.append(hear, back, family);
  dialog.append(title, close, recap, buttons, status);
  section.append(trigger, dialog);
  return section;
}
