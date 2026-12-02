// Nudi's question back ("Which region?") with one big button per choice.
// Tapping a choice, saying "option two", or the close (X) / Escape ends it.

import type { Clarify, ClarifyChoice } from "../types";
import { t } from "./i18n";
import { el, iconButton } from "./ui";

/** Shows a clarifying question ("Which of these do you mean?") with one big button per choice. */
export function buildClarify(clarify: Clarify, onPick: (choice: ClarifyChoice) => void, onClose: () => void): HTMLElement {
  const box = el("div", "clarify");
  box.setAttribute("role", "group");
  box.setAttribute("aria-label", clarify.question);
  const close = iconButton("close-x", "close", "", t("common.close"));
  close.onclick = onClose;
  box.onkeydown = (event) => {
    if (event.key === "Escape") onClose();
  };

  const list = el("ol", "choices");
  clarify.choices.forEach((choice, index) => {
    const button = el("button", "choice-btn");
    button.append(el("span", "choice-num", String(index + 1)), el("span", "", choice.label));
    button.onclick = () => onPick(choice);
    const item = el("li", "choice");
    item.append(button);
    list.append(item);
  });

  box.append(close, el("p", "clarify-question", clarify.question), list);
  return box;
}
