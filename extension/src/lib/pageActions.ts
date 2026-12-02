// What happens IN THE PAGE when the user taps a choice in the side panel.
//   - text box     -> point at it and put the cursor there
//   - payment      -> ask first (payment guard), then click
//   - anything else -> click it (a link in a closed menu is opened and shown first)

import type { Action } from "../types";
import { closedMenusAround, toggleFor } from "./menus";
import { sectionOf } from "./pageContext";
import { findElement, isFormField, isVisible, labelOf, readPage, visibleLabel } from "./pageReader";
import { clickApproved, confirmPayment, looksLikePayment } from "./paymentGuard";
import { closeSpotlight, spotlight } from "./spotlight";
import { t } from "./i18n";
import { speak } from "./voice";

const MENU_OPEN_MS = 500; // folding menus take about this long to open
const SHOW_BEFORE_CLICK_MS = 1500; // time to see where a hidden link was before it is clicked

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Does what a big choice says: clicks the button (payments always ask first) or focuses the box. */
export async function runAction(action: Action): Promise<void> {
  // Close the "this is the button" highlight first, so it does not stay on the next page.
  closeSpotlight();
  // Choice labels are reworded ("Type your name"), so trust the id; match by label only if it is gone.
  const target = findElement(action.element_id) ?? matchByLabel(action.label);
  if (!target) {
    speak(t("show.notFound", { label: action.label }));
    return;
  }

  if (isFormField(target)) {
    spotlight(target, t("show.typeHere", { label: action.label }));
    target.focus();
    speak(t("show.pleaseType", { label: action.label }));
    return;
  }

  // Payments: ALWAYS ask. We check the backend's flag, the new label, AND the
  // real button's own text (in case the AI renamed "Pay ₹5000" to "Finish").
  const isPayment = action.is_payment || looksLikePayment(action.label) || looksLikePayment(visibleLabel(target));
  if (isPayment) {
    const yes = await confirmPayment(visibleLabel(target) || action.label);
    if (!yes) {
      speak(t("pay.stoppedOk"));
      return;
    }
    speak(t("pay.goingAhead"));
    clickApproved(target);
    return;
  }

  // A link in a closed menu: open the menu and show it first, so she learns where it lives.
  if (!isVisible(target)) {
    if (!(await openMenusAround(target))) return tellWhere(target, action.label);
    spotlight(target, t("show.opening", { label: action.label }));
    await wait(SHOW_BEFORE_CLICK_MS);
    closeSpotlight();
  }

  // Not a payment: a plain click. The page-wide guard still checks it, as a backup.
  speak(t("show.okay", { label: action.label }));
  target.click();
}

/** "Show me": scrolls to the element, opens its menu if it is hidden, and highlights it. */
export async function showMe(elementId: string, label: string, section?: string): Promise<void> {
  const target = locate(elementId, label, section);
  if (!target) {
    speak(t("show.gone", { label }));
    return;
  }
  if (isVisible(target) || (await openMenusAround(target))) {
    spotlight(target, t("show.this", { label }));
    speak(t("show.here", { label }));
  } else {
    tellWhere(target, label);
  }
}

/**
 * For Show me, where the label comes from the page: the element with this id if it
 * still has the same label; otherwise read the page again and match by label.
 */
function locate(elementId: string, label: string, section?: string): HTMLElement | null {
  const target = findElement(elementId);
  if (target && labelOf(target) === label) return target;
  return matchByLabel(label, section);
}

/** Read the page again and find the element with this label (and section, when known). */
function matchByLabel(label: string, section?: string): HTMLElement | null {
  const match = readPage().elements.find((e) => e.label === label && (!section || e.section === section));
  return match ? findElement(match.id) : null;
}

/**
 * Open the closed menus around an element by clicking their titles, like a person
 * would, but only when every title is clear and none looks like a payment.
 * True if the element can be seen afterwards.
 */
async function openMenusAround(target: HTMLElement): Promise<boolean> {
  const toggles = closedMenusAround(target).map(toggleFor);
  if (toggles.length === 0) return isVisible(target);
  if (!toggles.every((toggle) => toggle && !looksLikePayment(visibleLabel(toggle)))) return false;
  toggles.forEach((toggle) => toggle?.click());
  await wait(MENU_OPEN_MS);
  return isVisible(target);
}

/** Say which menus to tap, when Nudi cannot open them itself. */
function tellWhere(target: HTMLElement, label: string): void {
  const where = sectionOf(target, label).split(" › ").join(t("show.then"));
  speak(where ? t("show.menu", { label, where }) : t("show.cannot", { label }));
}
