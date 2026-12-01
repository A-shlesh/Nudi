// Adds accessible close controls to side-panel boxes.

import { t } from "./i18n";
import { iconButton } from "./ui";

export function addPanelClose(box: HTMLElement, dismiss: () => void): void {
  if (box.querySelector(":scope > .panel-close")) return;
  const close = iconButton("close-x panel-close", "close", "", t("common.close"));
  close.onclick = dismiss;
  box.classList.add("panel-box");
  box.append(close);
}

export function focusPanelControls(): void {
  document.querySelector<HTMLElement>(".controls .btn.primary, .panel .loading-title")?.focus();
}

function prepareFold(fold: HTMLDetailsElement): void {
  if (fold.matches(".fold, .speech-settings")) fold.setAttribute("name", "nudi-task");
  addPanelClose(fold, () => {
    fold.open = false;
    fold.querySelector<HTMLElement>(":scope > summary")?.focus();
  });
}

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
