// "I think this website is fine": the way to undo a Nudi warning that is wrong.
//
//   Family Link on      the request goes to the family member, who taps
//                       "Yes, it is fine" or "No, keep warning" on their phone.
//   No Family Link      on a "Be careful" website, the person can mark it fine
//                       themself. A scam-level website needs a family member,
//                       because a caller can talk someone into tapping a button.
//
// Only the website name is sent to the family (the backend writes the reasons).

import type { ApprovalReply, FamilyState } from "../types";
import { getPendingSiteRequest, setPendingSiteRequest, trustSite } from "./history";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { getSettings } from "./settings";
import { el } from "./ui";
import { speak } from "./voice";

const POLL_EVERY_MS = 3000;
const resolving = new Set<string>();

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
  let pollTurn = 0;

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
      if (!box.isConnected) return;
      speak(t("site.asked", { person: familyName }), getSettings().language);
      waitFor(approval_id, familyName);
    } catch {
      box.replaceChildren(el("p", "", t("site.unreachable")));
    }
  }

  function waitFor(requestId: string, familyName: string): void {
    if (!box.isConnected) return;
    const waiting = el("div", "waiting small");
    waiting.setAttribute("role", "status");
    waiting.append(el("div", "spinner"), el("span", "", t("site.wait", { person: familyName })));
    box.replaceChildren(waiting);

    window.clearTimeout(polling);
    const turn = ++pollTurn;
    const isCurrent = () => box.isConnected && turn === pollTurn;
    const schedule = () => { polling = window.setTimeout(poll, POLL_EVERY_MS); };

    async function poll(): Promise<void> {
      if (!isCurrent()) return;
      const { status, decidedBy } = await askBackground<ApprovalReply>({ type: "family:approval-status", approvalId: requestId })
        .catch((): ApprovalReply => ({ status: "pending", decidedBy: null }));
      if (decidedBy) familyName = decidedBy; // say who answered first
      if (!isCurrent()) return;
      if (status === "pending" || resolving.has(requestId)) return schedule();

      // The verdict and history can both show the same request.
      resolving.add(requestId);
      let handled = false;
      try {
        const pending = await getPendingSiteRequest(site);
        if (!isCurrent() || (pending && pending !== requestId)) return;
        if (pending === requestId) {
          if (status === "approved") await trustSite(site, familyName);
          await setPendingSiteRequest(site, null);
          handled = true;
        }
      } catch {
        if (isCurrent()) schedule();
        return;
      } finally {
        resolving.delete(requestId);
      }

      if (!isCurrent()) return;
      if (status === "approved") {
        if (handled) speak(t("site.approved", { person: familyName }), getSettings().language);
        onTrusted();
      } else {
        box.replaceChildren(el("p", "site-check-no", t("site.keepWarning", { person: familyName })));
        if (handled) speak(t("site.rejected", { person: familyName }), getSettings().language);
      }
    }

    schedule();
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
