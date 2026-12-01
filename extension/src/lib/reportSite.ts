// Open reporting options and share only the website name with the paired family.

import { t } from "./i18n";
import { askBackground } from "./messages";
import { el, iconButton } from "./ui";

export function reportButton(container: HTMLElement, site: string): HTMLElement {
  const button = el("button", "btn secondary", t("safety.report"));
  button.onclick = () => showReport(container, site, () => {
    if (button.isConnected) button.focus();
  });
  return button;
}

export function showReport(container: HTMLElement, site: string, onClose: () => void): void {
  const dialog = document.createElement("dialog");
  dialog.className = "dialog report-dialog";
  const title = el("h2", "", t("safety.report"));
  const call = document.createElement("a");
  call.className = "btn primary";
  call.textContent = t("safety.call");
  call.href = "tel:1930";
  const portal = document.createElement("a");
  portal.className = "btn secondary";
  portal.textContent = t("safety.portal");
  portal.href = "https://cybercrime.gov.in/";
  portal.target = "_blank";
  portal.rel = "noopener noreferrer";
  const close = iconButton("close-x", "close", "", t("common.close"));
  const feedback = el("p", "muted");
  feedback.setAttribute("role", "status");
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
    dialog.remove();
    onClose();
  };
  dialog.setAttribute("aria-label", title.textContent ?? "");
  const links = el("div", "dialog-buttons");
  links.append(call, portal);
  dialog.append(title, close, el("p", "", t("safety.reportHelp")), links, feedback);
  container.append(dialog);
  dialog.showModal();
  void askBackground<{ stored: boolean }>({
    type: "family:event", event: { kind: "site_reported", site },
  }).then(({ stored }) => {
    if (stored) feedback.textContent = t("safety.familyTold");
  }).catch(() => {});
}
