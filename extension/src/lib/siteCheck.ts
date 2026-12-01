// "I think this website is fine": the way to undo a Nudi warning that is wrong.
//
//   Family Link on      the request goes to the family member, who taps
//                       "Yes, it is fine" or "No, keep warning" on their phone.
//   No Family Link      on a "Be careful" website, the person can mark it fine
//                       themself. A scam-level website needs a family member,
//                       because a caller can talk someone into tapping a button.
//
// Only the website name is sent to the family (the backend writes the reasons).

import type { ApprovalStatus, FamilyState } from "../types";
import { getPendingSiteRequest, setPendingSiteRequest, trustSite } from "./history";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { getSettings } from "./settings";
import { el } from "./ui";
import { speak } from "./voice";

const POLL_EVERY_MS = 3000;

/**
 * site: the domain. level: how worried Nudi is. ageDays: helps the family decide.
 * onTrusted: called once the website is marked fine (to redraw the panel).
 */
export function buildSiteCheck(
  site: string,
  level: "caution" | "danger",
  ageDays: number | null,
  onTrusted: () => void,
): HTMLElement {
  const box = el("div", "site-check");
  let polling: number | undefined;

  const stopPolling = () => window.clearInterval(polling);

  function showStart(): void {
    const button = el("button", "link-btn", t("site.fine"));
    button.onclick = showConfirm;
    box.replaceChildren(button);
  }

  async function showConfirm(): Promise<void> {
    const family = await askBackground<FamilyState>({ type: "family:state" }).catch(() => null);
    const familyReady = family?.status === "paired" && family.sharingOn;
    const familyName = family?.familyName ?? t("family.yours");
    const cancel = el("button", "btn secondary", t("common.cancel"));
    cancel.onclick = showStart;
    const buttons = el("div", "controls-row");

    if (familyReady) {
      const ask = el("button", "btn primary", t("site.ask", { person: familyName }));
      ask.onclick = () => askFamily(familyName);
      buttons.append(ask, cancel);
      box.replaceChildren(el("p", "", t("site.askHelp", { person: familyName, site })), buttons);
    } else if (level === "caution") {
      const yes = el("button", "btn primary", t("site.trust"));
      yes.onclick = async () => {
        await trustSite(site, "you");
        speak(t("site.trusted"), getSettings().language);
        onTrusted();
      };
      buttons.append(yes, cancel);
      box.replaceChildren(el("p", "", t("site.trustHelp")), buttons);
    } else {
      box.replaceChildren(
        el("p", "", t("site.needsFamily")),
        cancel,
      );
    }
  }

  async function askFamily(familyName: string): Promise<void> {
    try {
      const { approval_id } = await askBackground<{ approval_id: string }>({
        type: "family:ask-approval",
        kind: "site",
        site,
        amount: null,
        ageDays,
      });
      await setPendingSiteRequest(site, approval_id);
      speak(t("site.asked", { person: familyName }), getSettings().language);
      waitFor(approval_id, familyName);
    } catch {
      box.replaceChildren(el("p", "", t("site.unreachable")));
    }
  }

  function waitFor(requestId: string, familyName: string): void {
    const waiting = el("div", "waiting small");
    waiting.setAttribute("role", "status");
    waiting.append(el("div", "spinner"), el("span", "", t("site.wait", { person: familyName })));
    box.replaceChildren(waiting);

    stopPolling();
    polling = window.setInterval(async () => {
      if (!box.isConnected) return stopPolling(); // the panel moved on to another page
      const status = await askBackground<ApprovalStatus>({ type: "family:approval-status", approvalId: requestId }).catch(
        () => "pending" as ApprovalStatus,
      );
      if (status === "pending") return;
      stopPolling();
      await setPendingSiteRequest(site, null);
      if (status === "approved") {
        await trustSite(site, familyName);
        speak(t("site.approved", { person: familyName }), getSettings().language);
        onTrusted();
      } else {
        box.replaceChildren(el("p", "site-check-no", t("site.keepWarning", { person: familyName })));
        speak(t("site.rejected", { person: familyName }), getSettings().language);
      }
    }, POLL_EVERY_MS);
  }

  // A request sent earlier may still be waiting (the panel was redrawn).
  showStart();
  Promise.all([getPendingSiteRequest(site), askBackground<FamilyState>({ type: "family:state" }).catch(() => null)]).then(
    ([pending, family]) => {
      if (pending && family?.status === "paired") waitFor(pending, family.familyName ?? t("family.yours"));
    },
  );
  return box;
}
