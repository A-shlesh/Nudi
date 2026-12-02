// Apply accepted family blocks on the page, including when the backend is offline.

import type { SafetySettings } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { readDemoDomain } from "./pageReader";
import { reportButton } from "./reportSite";
import { cachedSafety, DEFAULT_SAFETY, SAFETY_KEY, type SafetyCache } from "./safetySettings";
import { createOverlayHost, el } from "./ui";

let settings = DEFAULT_SAFETY;
let cover: HTMLElement | undefined;
let shownSite: string | null = null;

/** The family safety settings this page currently uses. */
export function getSafetySettings(): SafetySettings {
  return settings;
}

/** This page's site name (or the pretend site on a demo page). */
export function safetySite(): string {
  return (readDemoDomain().domain ?? location.hostname).toLowerCase().replace(/\.$/, "");
}

/** The active family block that covers this site, if any (subdomains count too). */
export function blockedSite() {
  const site = safetySite();
  return settings.blocked_sites.find((block) =>
    block.status === "active" && (site === block.site || site.endsWith("." + block.site)),
  );
}

/** Covers the page with a "blocked by your family" screen when it is blocked, or removes the cover. */
function displayBlock() {
  const block = blockedSite();
  if (!block) {
    cover?.remove();
    cover = undefined;
    shownSite = null;
    return;
  }
  if (cover?.isConnected && shownSite === block.site) return;
  if (!document.documentElement) return;
  const { host, app } = createOverlayHost("nudi-safety-cover");
  cover = host;
  shownSite = block.site;
  const dialog = document.createElement("dialog");
  dialog.className = "dialog blocked safety-cover";
  dialog.setAttribute("aria-label", t("safety.blockTitle"));
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  const back = el("button", "btn primary", t("safety.back"));
  back.onclick = (event) => {
    if (!event.isTrusted) return;
    if (history.length > 1) history.back();
    else location.replace("about:blank");
  };
  const buttons = el("div", "dialog-buttons");
  buttons.append(back, reportButton(app, safetySite()));
  dialog.append(
    el("h2", "", t("safety.blockTitle")),
    el("p", "", t("safety.blockReason", { person: block.added_by, site: block.site })),
    buttons,
  );
  app.append(dialog);
  dialog.showModal();
  back.focus();
  void askBackground({ type: "family:event", event: { kind: "blocked_site_opened", site: safetySite() } }).catch(() => {});
}

/** Fetches the latest family safety settings and updates the block cover. */
export async function refreshSafety(fresh = false): Promise<SafetySettings> {
  settings = await askBackground<SafetySettings>({ type: "family:safety", fresh }).catch(() => settings);
  displayBlock();
  return settings;
}

/** Runs on every page: applies cached settings at once, then checks for fresh ones. */
export function installSafetyNet(): void {
  void cachedSafety().then((cached) => {
    settings = cached?.settings ?? DEFAULT_SAFETY;
    displayBlock();
    return refreshSafety();
  }).catch(() => {});
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", displayBlock, { once: true });
  chrome.storage.local.onChanged.addListener((changes) => {
    if (!(SAFETY_KEY in changes)) return;
    settings = (changes[SAFETY_KEY].newValue as SafetyCache | undefined)?.settings ?? DEFAULT_SAFETY;
    displayBlock();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void refreshSafety(true);
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) void refreshSafety(true);
  });
  // Keep a page open on screen up to date when a family member removes a block.
  window.setInterval(() => {
    if (!document.hidden) void refreshSafety();
  }, 60_000);

  for (const type of ["click", "submit"]) {
    window.addEventListener(type, (event) => {
      const target = event.target;
      if (!blockedSite() || target === cover || target === document.getElementById("nudi-site-report")) return;
      // Nudi's report and navigation controls live in the closed shadow root.
      event.preventDefault();
      event.stopImmediatePropagation();
      displayBlock();
    }, true);
  }
}
