// After an answer highlights a button or link, Nudi offers to open it for her:
// "Shall I open “Bangalore Region” for you?"  Yes, open it | No, thanks
// Yes runs it exactly like tapping one of Nudi's choices (payments still ask first).

import type { PageElement } from "../types";
import { t } from "./i18n";
import { el } from "./ui";

/** Only buttons and links can be opened; text boxes are just highlighted. */
export function canOpen(target: PageElement): boolean {
  return target.kind === "button" || target.kind === "link";
}

/** The sentence offering to open the button the answer points at. */
export function offerText(target: PageElement): string {
  return t("ask.openOffer", { label: target.label });
}

/** "Shall I open it?" with Yes and No buttons. */
export function buildOpenOffer(target: PageElement, open: () => void): HTMLElement {
  const box = el("div", "open-offer");
  const yes = el("button", "btn primary", t("ask.openYes"));
  const no = el("button", "btn secondary", t("ask.openNo"));
  yes.onclick = () => {
    box.remove();
    open();
  };
  no.onclick = () => box.remove();
  const buttons = el("div", "controls-row");
  buttons.append(yes, no);
  box.append(el("p", "open-offer-question", offerText(target)), buttons);
  return box;
}
