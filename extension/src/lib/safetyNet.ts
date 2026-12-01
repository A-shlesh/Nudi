// Keep accepted family settings available offline and cover blocked pages.

import { askBackground } from "./messages";
import { t } from "./i18n";
import { createOverlayHost, el } from "./ui";

import type { FamilySafety } from "../types";
import { cachedSafety, SAFETY_KEY } from "./safetyState";

export function blockedSite(settings: FamilySafety, hostname = location.hostname): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  return settings.blocked_sites.some(({ site, status }) =>
    status === "active" && (host === site || host.endsWith("." + site)));
}

export function installSafetyCover(ready: Promise<unknown>): void {
  let cover: HTMLElement | undefined;
  let blockedBody: HTMLElement | null = null;
  let ownInert = false;
  let turn = 0;
  const draw = async () => {
    const current = ++turn;
    const settings = await cachedSafety();
    await ready;
    if (current !== turn) return;
    if (!blockedSite(settings)) {
      cover?.remove();
      cover = undefined;
      if (ownInert && blockedBody) blockedBody.inert = false;
      blockedBody = null;
      ownInert = false;
      return;
    }
    if (cover?.isConnected) return;
    const { host, app } = createOverlayHost("nudi-blocked-site");
    cover = host;
    blockedBody = document.body;
    ownInert = !!blockedBody && !blockedBody.inert;
    if (ownInert && blockedBody) blockedBody.inert = true;
    const backdrop = el("div", "backdrop");
    const dialog = el("div", "dialog blocked safety-cover");
    dialog.setAttribute("role", "alertdialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-label", t("safety.familyBlockTitle"));
    const back = el("button", "btn primary", t("safety.familyBlockBack"));
    back.onclick = () => history.back();
    dialog.append(el("h2", "", t("safety.familyBlockTitle")), el("p", "", t("safety.familyBlockHelp")), back);
    backdrop.append(dialog);
    app.append(backdrop);
    back.focus();
  };
  chrome.storage.local.onChanged.addListener((changes) => {
    if (changes[SAFETY_KEY]) void draw();
  });
  void draw();
  const refresh = () => void askBackground({ type: "family:safety" }).catch(() => {});
  window.addEventListener("focus", refresh);
  refresh();
}
