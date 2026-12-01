// Builds the side panel header, verdict, choices and notices.

import type { Action, Decision, PageWarning, TrustResult } from "../types";
import { decidedByTag } from "./decidedBy";
import { t } from "./i18n";
import { addPanelClose, focusPanelControls } from "./panelBoxes";
import { el, iconButton, iconSpan, logoSpan } from "./ui";

// ---------- Header ----------

/** sharing: null = no family connected, true = sharing ON, false = paused. */
export function buildHeader(sharing: boolean | null): HTMLElement {
  const header = el("header", "header");
  const wordmark = el("div", "wordmark");
  wordmark.append(el("div", "wordmark-name", t("header.name")), el("div", "wordmark-sub", t("header.subtitle")));
  header.append(logoSpan(40), wordmark);
  if (sharing !== null) {
    const badge = el("div", sharing ? "share-badge on" : "share-badge", t(sharing ? "header.sharing" : "header.paused"));
    header.append(badge);
  }
  return header;
}

// ---------- Verdict: is this website and page safe? ----------

type Level = "safe" | "careful" | "risky";

/** The worst of: the website trust check, the warnings found on the page, and Nudi's decision. */
function overallLevel(trust: TrustResult | null, warnings: PageWarning[], decision: Decision | null): Level {
  if (trust?.level === "danger" || decision?.action === "block" || warnings.some((w) => w.level === "danger")) return "risky";
  if (trust?.level === "caution" || decision?.action === "ask_family" || warnings.some((w) => w.level === "caution")) {
    return "careful";
  }
  return "safe";
}

/** What happens if the person pays here, in one plain line: every decision is explained. */
function paymentLine(trust: TrustResult | null, decision: Decision | null, familyName: string | null): string | null {
  if (trust?.level === "danger" || decision?.action === "block") return t("safety.stopsPayment");
  if (decision?.action === "ask_family") {
    return t("safety.checkFirst", { person: familyName ?? t("safety.trustedPerson") });
  }
  return null;
}

/** extra: shown at the bottom of the verdict (for example "I think this website is fine"). */
export function buildVerdict(
  trust: TrustResult | null,
  warnings: PageWarning[],
  decision: Decision | null = null,
  familyName: string | null = null,
  extra: HTMLElement | null = null,
): HTMLElement {
  const level = overallLevel(trust, warnings, decision);
  const scamSite = trust?.level === "danger";

  // One short line under the title. The details are folded under "Why?".
  const [title, text] =
    level === "risky"
      ? scamSite
        ? [t("safety.scam"), t("safety.scamHelp")]
        : [t("safety.risky"), t("safety.riskyHelp")]
      : level === "careful"
        ? [t("safety.careful"), t("safety.carefulHelp")]
        : [t("safety.safe"), t("safety.safeHelp")];

  const verdict = el("section", `verdict ${level}`);
  verdict.setAttribute("aria-label", t("safety.check"));
  const heading = el("div", "verdict-title");
  heading.setAttribute("tabindex", "-1"); // so we can move keyboard focus here
  heading.append(iconSpan(level === "safe" ? "shield" : "alert", 26), el("span", "", title));
  verdict.append(heading, el("p", "", text));
  const pay = paymentLine(trust, decision, familyName);
  if (pay) {
    const line = el("p", "verdict-pay", pay);
    if (decision) line.append(" ", decidedByTag(decision.source));
    verdict.append(line);
  }

  // Website trust: the domain and a score bar.
  if (trust) {
    const meter = el("div", "meter");
    meter.setAttribute("role", "meter");
    meter.setAttribute("aria-label", t("safety.score"));
    meter.setAttribute("aria-valuemin", "0");
    meter.setAttribute("aria-valuemax", "100");
    meter.setAttribute("aria-valuenow", String(trust.trust_score));
    const fill = el("div", `meter-fill ${trust.level}`);
    fill.style.width = `${Math.max(4, trust.trust_score)}%`;
    meter.append(fill);
    verdict.append(meter, el("div", "meter-label", t("safety.scoreValue", { domain: trust.domain, score: trust.trust_score })));
  }

  // "Why?": the website reasons and the page warnings, together, folded.
  const reasons: PageWarning[] = [
    ...(trust?.reasons ?? [])
      .filter((r) => r.code !== "LOCAL")
      .map((r): PageWarning => ({
        level: trust!.level === "safe" ? "info" : trust!.level,
        message: r.message_simple,
        source: r.code === "FAMILY_FINE" ? "family" : "rules", // a family member said the website is fine
      })),
    ...[...warnings].sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]),
    // An AI decision's own reasons, when they say something the warnings do not.
    ...(decision?.source === "ai" ? decision.reasons : [])
      .filter((r) => !warnings.some((w) => w.message === r))
      .map((r): PageWarning => ({ level: decision!.action === "block" ? "danger" : "caution", message: r, source: "ai" })),
  ];
  if (reasons.length > 0) {
    const why = buildFold(t("safety.why", { count: reasons.length }), false);
    reasons.forEach((r) => why.body.append(buildWarning(r)));
    verdict.append(why.fold);
  }
  if (extra) verdict.append(extra);
  return verdict;
}

// ---------- Big choices ----------

export function buildChoice(
  action: Action,
  index: number,
  onChoose: () => void,
  onShowMe: () => void,
): HTMLElement {
  const item = el("li", "choice");
  item.style.animationDelay = `${(index % 5) * 30}ms`;

  const button = el("button", action.is_payment ? "choice-btn payment" : "choice-btn");
  const text = el("span", "", action.label);
  if (action.is_payment) {
    const note = el("span", "choice-note");
    note.append(iconSpan("lock", 16), el("span", "", t("choice.payment")));
    text.append(note);
  }
  button.append(el("span", "choice-num", String(index + 1)), text);
  button.onclick = onChoose;

  const showMe = iconButton("link-btn", "eye", t("choice.show"), t("choice.showLabel", { label: action.label }));
  showMe.onclick = onShowMe;

  item.append(button, showMe);
  return item;
}

// ---------- Warnings ----------

const LEVEL_ORDER = { danger: 0, caution: 1, info: 2 };

export function buildWarning(warning: PageWarning): HTMLElement {
  const notice = el("div", `notice ${warning.level}`);
  const text = el("div", "", warning.message);
  text.append(" ", decidedByTag(warning.source ?? "rules"));
  notice.append(iconSpan(warning.level === "info" ? "info" : "alert", 22), text);
  return notice;
}

// ---------- Folded sections ----------

/** A section that opens and closes when its title is tapped (keeps the panel short). */
export function buildFold(title: string, open: boolean, extra = ""): { fold: HTMLDetailsElement; body: HTMLElement } {
  const fold = el("details", "fold") as HTMLDetailsElement;
  fold.open = open;
  const summary = el("summary", "", title);
  if (extra) summary.append(el("span", "fold-extra", extra));
  const body = el("div", "fold-body");
  fold.append(summary, body);
  return { fold, body };
}

/** A "Remove it for me" card for a sneaky extra. apply() does the fix in the page. */
export function buildFix(message: string, apply: () => void, onFixed: () => void): HTMLElement {
  const notice = el("div", "notice fix");
  const dismiss = () => {
    notice.remove();
    focusPanelControls();
  };
  const content = el("div", "");
  content.append(el("div", "notice-title", t("fix.added")), el("div", "", message));
  const button = el("button", "btn primary", t("fix.remove"));
  button.onclick = () => {
    apply();
    notice.className = "notice done";
    notice.replaceChildren(
      iconSpan("checkCircle", 22),
      el("div", "", t("fix.done")),
    );
    addPanelClose(notice, dismiss);
    focusPanelControls();
    onFixed();
  };
  content.append(button);
  notice.append(iconSpan("info", 22), content);
  addPanelClose(notice, dismiss);
  return notice;
}

// ---------- First-time question: read aloud? ----------

/** Asked once. Nudi stays silent until the person answers. onAnswer(true) = read aloud. */
export function buildVoiceQuestion(onAnswer: (readAloud: boolean) => void): HTMLElement {
  const card = el("section", "voice-question");
  card.setAttribute("aria-label", t("settings.askVoice"));
  const heading = el("div", "voice-question-title");
  heading.append(iconSpan("speaker", 24), el("span", "", t("settings.offerVoice")));
  const yes = el("button", "btn primary", t("settings.yesRead"));
  const no = el("button", "btn secondary", t("settings.noThanks"));
  yes.onclick = () => onAnswer(true);
  no.onclick = () => onAnswer(false);
  const buttons = el("div", "controls-row");
  buttons.append(yes, no);
  card.append(heading, el("p", "muted", t("settings.changeVoice")), buttons);
  addPanelClose(card, () => onAnswer(false));
  return card;
}
