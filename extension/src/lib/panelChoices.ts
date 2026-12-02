// Shows up to five page choices, with remaining choices in a fold.

import type { Action } from "../types";
import { t } from "./i18n";
import { buildChoice, buildFold } from "./panelParts";
import { el } from "./ui";

export const MAX_VISIBLE_CHOICES = 5;

/** The numbered list of big choices (the first few shown, the rest under "More"). */
export function buildChoices(
  actions: Action[], choose: (action: Action) => void, show: (action: Action) => void,
): HTMLElement[] {
  function listAt(start: number): HTMLOListElement {
    const list = document.createElement("ol");
    list.className = "choices";
    list.start = start + 1;
    actions.slice(start, start + MAX_VISIBLE_CHOICES).forEach((action, index) => {
      list.append(buildChoice(action, start + index, () => choose(action), () => show(action)));
    });
    return list;
  }

  const primary = listAt(0);
  if (actions.length <= MAX_VISIBLE_CHOICES) return [primary];

  const { fold, body } = buildFold(t("panel.moreChoices"), false);
  fold.classList.add("extra-choices");
  let start = MAX_VISIBLE_CHOICES;

  function draw(focus = false): void {
    const list = listAt(start);
    const buttons = el("div", "extra-choice-controls");
    if (start > MAX_VISIBLE_CHOICES) buttons.append(turnButton("panel.previousChoices", -MAX_VISIBLE_CHOICES));
    if (start + MAX_VISIBLE_CHOICES < actions.length) buttons.append(turnButton("panel.nextChoices", MAX_VISIBLE_CHOICES));
    body.replaceChildren(list, buttons);
    if (focus) list.querySelector("button")?.focus();
  }

  function turnButton(key: "panel.previousChoices" | "panel.nextChoices", step: number): HTMLElement {
    const button = el("button", "link-btn", t(key));
    button.onclick = () => {
      start += step;
      draw(true);
    };
    return button;
  }

  draw();
  return [primary, fold];
}
