// "Explain this with Nudi" (right-click on selected words): the answer card.
//
// The card sits at the TOP of the side panel, so it is seen at once. It does
// not depend on the page being read first: the explanation starts straight
// away, even while the panel says "Reading this page…", and the card stays
// when the panel redraws. It goes away with "Close" or when you switch tabs.

import type { ExplainResponse } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { addPanelClose, focusPanelControls } from "./panelBoxes";
import { redactText } from "./sanitize";
import { getSettings } from "./settings";
import { el } from "./ui";
import { speak } from "./voice";

interface State {
  quote: string;
  answer: string | null;
  loading: boolean;
}

let state: State | null = null;
let slot: HTMLElement | null = null; // the card's place in the panel that is showing now
let run = 0; // a newer request replaces an older one

/** Redraws the "Explain this" card from the current state (empty, loading or answered). */
function draw(): void {
  if (!slot) return;
  if (!state) {
    slot.replaceChildren();
    return;
  }
  const card = el("section", "explain-card");
  card.setAttribute("aria-label", t("explain.title"));
  const answer = el("div", "explain-answer", state.loading ? t("explain.wait") : (state.answer ?? t("explain.unavailable")));
  answer.setAttribute("role", "status");
  card.append(el("div", "answer-who", t("explain.question")), el("blockquote", "answer-quote", state.quote));
  addPanelClose(card, () => {
    clearExplain();
    focusPanelControls();
  });
  if (state.loading) {
    const waiting = el("div", "waiting small");
    waiting.append(el("div", "spinner"), answer);
    card.append(waiting);
  } else {
    card.append(el("div", "answer-who", t("common.says")), answer);
  }
  const restoreClose = slot.contains(document.activeElement);
  slot.replaceChildren(card);
  if (restoreClose) card.querySelector<HTMLButtonElement>(".panel-close")?.focus();
}

/** A fresh place for the card. Call this each time the panel is drawn. */
export function explainSlot(): HTMLElement {
  slot = el("div", "explain-slot");
  draw();
  return slot;
}

/** Hides the "Explain this" card and ignores any answer still on its way. */
export function clearExplain(): void {
  run++;
  state = null;
  draw();
}

/** Explains text the person selected: hides private numbers, asks the backend, shows and reads the answer. */
export async function startExplain(text: string, pageTitle: string): Promise<void> {
  const clean = redactText(text.trim()).slice(0, 500);
  if (!clean) return;
  const myRun = ++run;
  state = { quote: clean.length > 160 ? `${clean.slice(0, 160)}…` : clean, answer: null, loading: true };
  draw();
  slot?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "start" });

  const result = await askBackground<ExplainResponse>({ type: "explain", text: clean, pageTitle, language: getSettings().language }).catch(() => null);
  if (myRun !== run) return; // closed, or a newer request came in
  state = { ...state!, answer: result?.explanation ?? null, loading: false };
  draw();
  if (result) speak(result.explanation);
  else speak(t("explain.unavailable"), getSettings().language);
}
