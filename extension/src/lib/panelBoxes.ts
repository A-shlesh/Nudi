// Adds accessible close controls to side-panel boxes.

import { t } from "./i18n";
import { iconButton } from "./ui";

/** Adds an X close button to a box in the side panel (once). */
export function addPanelClose(box: HTMLElement, dismiss: () => void): void {
  if (box.querySelector(":scope > .panel-close")) return;
  const close = iconButton("close-x panel-close", "close", "", t("common.close"));
  close.onclick = dismiss;
  box.classList.add("panel-box");
  box.append(close);
}

/** Puts keyboard focus back on the main control of the panel. */
export function focusPanelControls(): void {
  document.querySelector<HTMLElement>(".controls .btn.primary, .panel .loading-title")?.focus();
}

/** Makes a folded section close the others when opened, and gives it a close button. */
function prepareFold(fold: HTMLDetailsElement): void {
  if (fold.matches(".fold")) fold.setAttribute("name", "nudi-task");
  addPanelClose(fold, () => {
    fold.open = false;
    fold.querySelector<HTMLElement>(":scope > summary")?.focus();
  });
}

/** Sets up every folded section in the panel, and lets Escape close the open one. */
export function preparePanelBoxes(panel: HTMLElement): void {
  panel.querySelectorAll<HTMLDetailsElement>("details").forEach(prepareFold);
  panel.addEventListener("toggle", (event) => {
    if (event.target instanceof HTMLDetailsElement) prepareFold(event.target);
  }, true);
  panel.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || event.defaultPrevented || panel.querySelector("dialog[open]")) return;
    const own = (event.target as Element | null)?.closest("details[open], .panel-box:not(details)");
    const box = own ?? panel.querySelector("details[open], .explain-card, .voice-question");
    const close = box?.querySelector<HTMLButtonElement>(":scope > .panel-close");
    if (!close) return;
    event.preventDefault();
    close.click();
  });
}
