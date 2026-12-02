// The payment guard (runs inside the web page). Nudi ALWAYS stops and asks
// before anything that spends money:
//   1. Choices in the side panel that look like payments ask first.
//   2. A page-wide click watcher catches the user clicking a "Pay"/"Buy"
//      button on the real page, and asks first there too.
//
// What the person sees depends on how risky the page is (Nudi's decision):
//   watch       "Check before you pay":  No, do not pay | Yes, pay | Ask Sushant
//   ask_family  "Ask Sushant first":     No, do not pay | Ask Sushant | (small) pay anyway
//   block       "Nudi stopped this":     OK, do not pay | Ask Sushant | (small) pay anyway
// A scam WEBSITE (trust level "danger") is always "block".
//
// "Pay anyway" is the person's own choice, but it is SLOW on purpose: Nudi
// reads the reasons, waits 15 seconds, then the button must be HELD for 3
// seconds. Phone scammers say "just click through the warning"; the pause
// gives the person time to think, and the family is told afterwards.

import type { ApprovalReply, Decision, FamilyState, TrustResult } from "../types";
import { addHistory, hasApprovedPayment, rememberApprovedPayment, type HistoryItem } from "./history";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { visibleLabel } from "./pageReader";
import { reportButton } from "./reportSite";
import { blockedSite, getSafetySettings, refreshSafety, safetySite } from "./safetyNet";
import { createOverlayHost, el, iconButton, iconSpan } from "./ui";
import { speak } from "./voice";

// Same lists as backend/app/risk_rules.py. English words are matched as whole
// words, so "pay" does not match "display".
const PAYMENT_PATTERN =
  /\b(?:pay|payment|buy|checkout|check out|place order|purchase|subscribe|donate|transfer|send money|confirm order)\b/i;

/** True if a button label sounds like it spends money ("Pay", "Buy", "Checkout"...). */
export function looksLikePayment(label: string): boolean {
  return PAYMENT_PATTERN.test(label);
}

/** Find a money amount such as "₹1,339" or "Rs. 500" in a button label. */
export function findAmount(label: string): string | null {
  const match = label.match(/(?:₹|rs\.?|inr)\s?\d[\d,]*(?:\.\d+)?/i);
  return match ? match[0] : null;
}

/** "₹1,339" -> 1339 (for the family's "money saved" total). */
export function amountToNumber(amount: string | null): number | null {
  if (!amount) return null;
  const digits = amount.replace(/[^\d.]/g, "");
  return digits ? Number(digits) : null;
}

// The trust result and Nudi's decision for this page, sent by the side panel (null = not checked).
let pageTrust: TrustResult | null = null;
let pageDecision: Decision | null = null;
/** Remembers the website check and Nudi's decision for this page, used by the payment question. */
export function setPageTrust(trust: TrustResult | null, decision: Decision | null = null): void {
  pageTrust = trust;
  pageDecision = decision;
}

type Mode = "watch" | "ask_family" | "block";

/** The strictest of: the website trust check and the page decision. */
function paymentMode(): Mode {
  if (pageTrust?.level === "danger" || pageDecision?.action === "block") return "block";
  if (pageDecision?.action === "ask_family") return "ask_family";
  return "watch";
}

/** Every reason Nudi has, in plain words: website reasons first, then the page decision. */
function riskReasons(): string[] {
  const site =
    pageTrust?.level === "safe"
      ? []
      : (pageTrust?.reasons ?? []).filter((r) => r.code !== "LOCAL").map((r) => r.message_simple);
  const page = pageDecision?.action === "watch" ? [] : (pageDecision?.reasons ?? []);
  return [...new Set([...site, ...page])];
}

const WAIT_SECONDS = 15; // "pay anyway": time to think before the button works
const HOLD_MS = 3000; // ...and then it must be held down this long

// Three quick questions to make the user pause and think before paying.
const CHECKLIST = ["pay.checkSite", "pay.checkWho", "pay.checkPhone"] as const;

const POLL_EVERY_MS = 2000;

// Only one payment question at a time (a page might fire several clicks).
let dialogOpen = false;

/** Ask the user (and maybe their family) before paying. Resolves true only on a real "Yes". */
export async function confirmPayment(actionLabel: string): Promise<boolean> {
  if (dialogOpen) return false;
  dialogOpen = true;

  const paymentSite = safetySite();
  const site = pageTrust?.domain ?? paymentSite;
  const [family, safety, paidBefore] = await Promise.all([
    askBackground<FamilyState>({ type: "family:state" }).catch(() => null),
    refreshSafety(),
    hasApprovedPayment(paymentSite).catch(() => false),
  ]);
  if (blockedSite()) {
    dialogOpen = false;
    return false;
  }
  const familyReady = family?.status === "paired" && family.sharingOn;
  let familyName = family?.familyName ?? t("family.yours"); // becomes the person who answered
  const amount = findAmount(actionLabel);
  const numericAmount = amountToNumber(amount);
  const limit = safety.spending_limit;
  const overLimit = limit?.status === "active" && numericAmount !== null && numericAmount > limit.amount;
  const limitReason = overLimit ? t("safety.overLimit", { amount: "₹" + limit.amount.toLocaleString("en-IN") }) : "";
  const firstPayment = safety.first_time_check && !paidBefore;
  if (overLimit) {
    void askBackground({
      type: "family:event", event: { kind: "limit_reached", site, amount: numericAmount },
    }).catch(() => {});
  }

  const { host, app } = createOverlayHost("nudi-confirm");
  const dialog = el("div", "dialog");
  dialog.setAttribute("role", "alertdialog");
  dialog.setAttribute("aria-modal", "true");
  // A close (X) button sits outside the screens below, so every screen has one.
  // Closing means "do not pay", the same as the No button and Escape.
  const close = iconButton("close-x", "close", "", t("pay.close"));
  const frame = el("div", "dialog-frame");
  frame.append(dialog, close);
  const backdrop = el("div", "backdrop");
  backdrop.append(frame);
  app.append(backdrop);

  return new Promise<boolean>((resolve) => {
    let polling: number | undefined;
    const timers: number[] = []; // countdown and hold timers, stopped when the dialog closes
    const pageMode = paymentMode();
    const mode = overLimit && pageMode !== "block" ? "ask_family" : pageMode;
    const reasons = riskReasons();
    if (overLimit) reasons.unshift(limitReason);
    const risk: HistoryItem["risk"] = mode === "block" ? "danger" : "caution";
    let familySaidNo = false;
    let familyApproved = false;
    let closed = false;

    /** how: "normal" (Yes or No), or "anyway" (paid after the slow override). */
    const finish = (paid: boolean, how: "normal" | "anyway" = "normal") => {
      if (closed) return;
      closed = true;
      const currentLimit = getSafetySettings().spending_limit;
      const needsApproval = currentLimit?.status === "active" && numericAmount !== null && numericAmount > currentLimit.amount;
      paid = paid && !blockedSite() && (!needsApproval || familyApproved);
      dialogOpen = false;
      window.clearInterval(polling);
      timers.forEach((t) => window.clearInterval(t));
      document.removeEventListener("keydown", onKey, true);
      host.remove();
      const kind = how === "anyway" ? "payment_overridden" : paid ? "payment_confirmed" : "payment_blocked";
      askBackground({ type: "family:event", event: { kind, amount: amountToNumber(amount) } }).catch(() => {});
      // "What Nudi stopped" (kept on this computer): only risky pages, not every normal "No".
      const what: HistoryItem["what"] | null =
        how === "anyway" ? "paid_anyway" : familySaidNo ? "family_no" : !paid && mode !== "watch" ? "stopped" : null;
      if (what) addHistory({ site, what, risk, amount, reasons }).catch(() => {});
      if (paid) void rememberApprovedPayment(paymentSite).catch(() => {}).finally(() => resolve(!blockedSite()));
      else resolve(false);
    };

    // Escape means "No". stopPropagation so Escape does not ALSO close other Nudi parts.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      finish(false);
    };
    document.addEventListener("keydown", onKey, true);
    close.onclick = () => finish(false);

    // ----- the screens inside the dialog -----

    const amountBox = () => {
      const box = el("div", "amount");
      box.append(el("div", "amount-label", t("pay.aboutTo")), el("div", "amount-value", amount ?? t("pay.anAmount")));
      return box;
    };

    const privacyLine = () => {
      const note = el("div", "privacy-line");
      note.append(iconSpan("shield", 18), el("span", "", t("pay.privacy")));
      return note;
    };

    const askFamilyButton = (primary: boolean) => {
      const button = el("button", primary ? "btn primary" : "btn secondary", t("pay.askFirst", { person: familyName }));
      button.onclick = askFamily;
      return button;
    };

    const firstPaymentNote = () => {
      const note = el("li", "");
      note.append(iconSpan("alert", 20), el("span", "", t("safety.firstPayment")));
      return note;
    };

    /** Normal check: No (big, default) / Yes / Ask family. */
    function showCheck(approvedByFamily = false): void {
      const title = el("h2", "", t("pay.checkTitle"));
      const lead = approvedByFamily
        ? t("pay.familyOk", { person: familyName })
        : t("pay.pressed", { label: actionLabel });
      const list = el("ul", "checklist");
      for (const item of CHECKLIST) {
        const li = el("li", "");
        li.append(iconSpan("check", 20), el("span", "", t(item)));
        list.append(li);
      }
      if (firstPayment) list.prepend(firstPaymentNote());
      const no = el("button", "btn primary", t("pay.no"));
      const yes = el("button", "btn secondary", amount ? t("pay.yesAmount", { amount }) : t("pay.yes"));
      // isTrusted is only true for a real tap or key press by the person,
      // never for a fake click made by the website's own code.
      yes.onclick = (event) => {
        if (event.isTrusted) finish(true);
      };
      no.onclick = () => finish(false);
      const buttons = el("div", "dialog-buttons");
      buttons.append(no, yes);
      if (familyReady && !approvedByFamily) buttons.append(askFamilyButton(false));

      dialog.className = "dialog";
      dialog.replaceChildren(title, el("p", "muted", lead), amountBox(), el("p", "", t("pay.onlyIf")), list, buttons, privacyLine());
      no.focus(); // the safe choice is the default
      speak(t(approvedByFamily ? "pay.sayFamilyOk" : "pay.sayCheck", { person: familyName, amount: amount ?? "" }));
    }

    const reasonList = () => {
      const list = el("ul", "checklist danger-list");
      if (firstPayment) list.append(firstPaymentNote());
      for (const reason of reasons) {
        const li = el("li", "");
        li.append(iconSpan("alert", 20), el("span", "", reason));
        list.append(li);
      }
      return list;
    };

    /** The small "pay anyway" link: the person's own choice, but it leads to the slow screen. */
    const payAnywayLink = () => {
      const link = el("button", "link-btn pay-anyway", t("pay.anyway"));
      link.onclick = (event) => {
        if (event.isTrusted) showOverride();
      };
      return link;
    };

    /** Scam site (or a clear scam page): payment is blocked. Family can unlock it, or the slow "pay anyway". */
    function showBlocked(): void {
      const title = el("h2", "", t("pay.stoppedTitle"));
      const close = el("button", "btn primary", t("pay.okNo"));
      close.onclick = () => finish(false);
      const buttons = el("div", "dialog-buttons");
      buttons.append(close);
      const what = t(pageTrust?.level === "danger" ? "pay.scamSite" : "pay.scamPage");
      const lead = t(familyReady ? "pay.blockedFamily" : "pay.blocked", { what, person: familyName });
      if (familyReady) buttons.append(askFamilyButton(false));
      if (!overLimit) buttons.append(payAnywayLink());
      buttons.append(reportButton(app, site));

      dialog.className = "dialog blocked";
      dialog.replaceChildren(title, el("p", "", lead), amountBox(), reasonList(), buttons, privacyLine());
      close.focus();
      const canAsk = familyReady ? ` ${t("pay.sayCanAsk", { person: familyName })}` : "";
      speak(`${t("pay.sayBlocked", { what })}${canAsk}`);
    }

    /** Risky page: Nudi suggests asking family first. Paying alone is still possible, slowly. */
    function showAskFirst(): void {
      const title = el("h2", "", familyReady ? t("pay.askFirst", { person: familyName }) : t("pay.stopTitle"));
      const no = el("button", "btn primary", t("pay.no"));
      no.onclick = () => finish(false);
      const buttons = el("div", "dialog-buttons");
      buttons.append(no);
      if (familyReady) buttons.append(askFamilyButton(false));
      if (!overLimit) buttons.append(payAnywayLink());
      buttons.append(reportButton(app, site));
      const lead = overLimit && !familyReady ? t("safety.familyRequired")
        : t(familyReady ? "pay.worryFamily" : "pay.worry", { person: familyName });

      dialog.className = "dialog";
      dialog.replaceChildren(title, el("p", "", lead), amountBox(), reasonList(), buttons, privacyLine());
      no.focus();
      speak(`${lead} ${reasons[0] ?? ""}`);
    }

    /**
     * "Pay anyway": the person may pay, but only after hearing the reasons again,
     * waiting 15 seconds, and then holding the button down for 3 seconds.
     */
    function showOverride(): void {
      const title = el("h2", "", t("pay.sureTitle"));
      const lead = el("p", "", t("pay.unsafeBecause"));
      const phone = el("p", "override-phone", t("pay.phone"));
      const no = el("button", "btn primary", t("pay.no"));
      no.onclick = () => finish(false);
      const hold = holdButton(() => finish(true, "anyway"));
      const buttons = el("div", "dialog-buttons");
      buttons.append(no, hold.button, reportButton(app, site));

      dialog.className = "dialog blocked";
      dialog.replaceChildren(title, lead, reasonList(), phone, amountBox(), buttons);
      no.focus();
      speak([t("pay.sureTitle"), ...reasons, t("pay.sayPhone")].join(" "));

      // Count down, then let the person hold the button.
      let left = WAIT_SECONDS;
      hold.wait(left);
      const countdown = window.setInterval(() => {
        left -= 1;
        hold.wait(left);
        if (left <= 0) window.clearInterval(countdown);
      }, 1000);
      timers.push(countdown);
    }

    /** A button that only works after the countdown, and only while held down for HOLD_MS. */
    function holdButton(onDone: () => void): { button: HTMLButtonElement; wait: (seconds: number) => void } {
      const button = el("button", "btn secondary hold-btn") as HTMLButtonElement;
      const fill = el("span", "hold-fill");
      const label = el("span", "hold-label");
      button.append(fill, label);
      let ready = false;
      let ticker: number | undefined;
      const readyText = amount ? t("pay.holdAmount", { amount }) : t("pay.hold");

      const reset = () => {
        window.clearInterval(ticker);
        ticker = undefined;
        fill.style.width = "0%";
        if (ready) label.textContent = readyText;
      };
      // isTrusted: only a real press by the person counts, never the website's own code.
      const start = (event: Event) => {
        if (!ready || !event.isTrusted || ticker !== undefined) return;
        const started = Date.now();
        label.textContent = t("pay.keepHolding");
        ticker = window.setInterval(() => {
          const done = Math.min(1, (Date.now() - started) / HOLD_MS);
          fill.style.width = `${done * 100}%`;
          if (done >= 1) {
            reset();
            onDone();
          }
        }, 50);
        timers.push(ticker);
      };
      button.addEventListener("pointerdown", start);
      button.addEventListener("pointerup", reset);
      button.addEventListener("pointerleave", reset);
      button.addEventListener("pointercancel", reset);
      button.addEventListener("keydown", (event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          start(event);
        }
      });
      button.addEventListener("keyup", reset);
      button.addEventListener("click", (event) => event.preventDefault()); // a quick tap does nothing

      const wait = (seconds: number) => {
        ready = seconds <= 0;
        button.disabled = !ready;
        label.textContent = ready ? readyText : t("pay.wait", { count: seconds });
      };
      return { button, wait };
    }

    /** Waiting for the family member to answer on their phone. */
    async function askFamily(): Promise<void> {
      dialog.className = "dialog";
      const waiting = el("div", "waiting");
      waiting.setAttribute("role", "status");
      waiting.append(el("div", "spinner"), el("h2", "", t("pay.waiting", { person: familyName })));
      const cancel = el("button", "btn secondary", t("pay.stopWaiting"));
      cancel.onclick = () => finish(false);
      dialog.replaceChildren(
        waiting,
        el("p", "muted", t("pay.sent", { person: familyName })),
        cancel,
      );
      speak(t("pay.sayWaiting", { person: familyName }));

      try {
        const { approval_id } = await askBackground<{ approval_id: string }>({
          type: "family:ask-approval",
          kind: "payment",
          site,
          amount,
          ageDays: pageTrust?.domain_age_days ?? null,
        });
        if (closed) return;
        polling = window.setInterval(async () => {
          const reply = await askBackground<ApprovalReply>({ type: "family:approval-status", approvalId: approval_id })
            .catch((): ApprovalReply => ({ status: "pending", decidedBy: null }));
          if (closed || polling === undefined) return;
          if (reply.decidedBy) familyName = reply.decidedBy;
          if (reply.status === "approved") {
            window.clearInterval(polling);
            polling = undefined;
            familyApproved = true;
            showCheck(true);
          } else if (reply.status === "blocked") {
            window.clearInterval(polling);
            polling = undefined;
            showFamilySaidNo(reply.quick === "wait_call");
          }
        }, POLL_EVERY_MS);
      } catch {
        if (closed) return;
        dialog.replaceChildren(el("h2", "", t("pay.unreachable")), el("p", "", t("pay.unreachableHelp")), cancel);
        speak(`${t("pay.unreachable")}. ${t("pay.unreachableHelp")}`);
      }
    }

    function showFamilySaidNo(willCall: boolean): void {
      familySaidNo = true;
      const ok = el("button", "btn primary", t("pay.ok"));
      ok.onclick = () => finish(false);
      dialog.className = "dialog blocked";
      const help = t(willCall ? "pay.waitForCall" : "pay.saidNoHelp", { person: familyName });
      dialog.replaceChildren(
        el("h2", "", t("pay.saidNo", { person: familyName })),
        el("p", "", help),
        ok,
      );
      ok.focus();
      speak(willCall ? help : t("pay.saySaidNo", { person: familyName }));
    }

    if (mode === "block") showBlocked();
    else if (mode === "ask_family") showAskFirst();
    else showCheck();
  });
}

// Buttons and forms the person just said Yes to. Kept in this script's own memory, NOT as an
// attribute on the page: the website can see and set page attributes, so a scam page could
// mark its own Pay button as "approved" and skip the question. It cannot reach this set.
const approved = new WeakSet<Element>();

/** Click an element that the user has already approved, without asking again. */
export function clickApproved(element: HTMLElement): void {
  approved.add(element);
  try {
    element.click(); // the click (and any form send it starts) happens right here, before delete
  } finally {
    approved.delete(element);
  }
}

/** The words on a submit button, or its icon's description if it has no words. */
function submitLabel(button: HTMLElement | null): string {
  return button ? visibleLabel(button) : "";
}

/**
 * True for a link that just opens a web page, such as a search result titled
 * "Quick Payment". Opening a page spends nothing. Links that open a payment
 * app (upi://) or run code (#, javascript:) are still checked.
 */
function opensWebPage(element: HTMLElement): boolean {
  if (!(element instanceof HTMLAnchorElement) || !element.getAttribute("href")?.trim()) return false;
  const url = new URL(element.href, location.href);
  const samePage = url.origin === location.origin && url.pathname === location.pathname && url.search === location.search;
  return (url.protocol === "https:" || url.protocol === "http:") && !samePage;
}

/** Watch every click and every form sent on the page, and stop payments until the user says yes. */
export function installPageGuard(): void {
  // Forms sent with the Enter key never "click" the Pay button, so watch the send itself.
  document.addEventListener(
    "submit",
    (event) => {
      const form = event.target as HTMLFormElement;
      const submitter =
        (event as SubmitEvent).submitter ??
        form.querySelector<HTMLElement>("button:not([type=button]):not([type=reset]), input[type=submit], input[type=image]");
      // Already approved (the person said Yes to this very button or form).
      if (approved.has(form) || (submitter && approved.has(submitter))) return;

      const label = submitLabel(submitter);
      if (!looksLikePayment(label)) return;

      event.preventDefault();
      event.stopImmediatePropagation();
      confirmPayment(label).then((yes) => {
        if (!yes) return;
        approved.add(form);
        try {
          // Send it again, the way the page meant to, now that the person agreed.
          if (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) form.requestSubmit(submitter);
          else form.requestSubmit();
        } finally {
          approved.delete(form);
        }
      });
    },
    true,
  );

  document.addEventListener(
    "click",
    (event) => {
      const target = (event.target as HTMLElement).closest<HTMLElement>(
        "button, a, input[type=submit], input[type=button], input[type=image], [role=button]",
      );
      if (!target || approved.has(target)) return;
      if (opensWebPage(target)) return; // only moves to another page; its Pay button is checked there

      const label = visibleLabel(target);
      if (!looksLikePayment(label)) return;

      // Stop the click right now, then ask.
      event.preventDefault();
      event.stopImmediatePropagation();
      confirmPayment(label).then((yes) => {
        if (yes) clickApproved(target);
      });
    },
    true, // "capture" = we see the click before the page's own code does
  );
}
