// "Ask a question": ready-made question buttons plus a question box.
// The question, the (already cleaned) page and her earlier questions on this
// website go to the backend. The answer is shown, read aloud, and the button
// it talks about is highlighted on the page straight away, and Nudi offers to
// open it for her (openOffer.ts). When several links fit, Nudi asks back with
// buttons instead (clarifyBox.ts).

import type { AskResponse, Clarify, ClarifyChoice, PageElement, PageSnapshot, SpeechLanguage } from "../types";
import { buildClarify } from "./clarifyBox";
import { decidedByTag } from "./decidedBy";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { buildOpenOffer, canOpen, offerText } from "./openOffer";
import { redactText } from "./sanitize";
import { addPanelClose } from "./panelBoxes";
import { getSettings } from "./settings";
import { forgetSite, historyOf, loadSite, rememberQuestion, type SiteMemory } from "./siteMemory";
import { el } from "./ui";
import { speak } from "./voice";

const SUGGESTIONS = ["ask.cost", "ask.due", "ask.safe"] as const;

export interface AskBox {
  element: HTMLElement;
  ask: (question: string) => Promise<void>;
  /** How many buttons Nudi's open question back has (0 if none). */
  choiceCount: () => number;
  /** Pick choice number `index` of Nudi's open question back ("option two"). False if there is none. */
  pickChoice: (index: number) => boolean;
  /** She said "yes" to "Shall I open it for you?". False if nothing is on offer. */
  acceptOpen: () => boolean;
}

/** Highlights a button or link on the page (the side panel sends it to the page). */
export type PointAt = (element: PageElement) => void;

export function createAskBox(
  page: PageSnapshot,
  pointAt: PointAt,
  openOnPage: PointAt,
  searchPage: (question: string, previousQuestion: string) => Promise<PageSnapshot>,
): AskBox {
  const wrapper = el("div", "");
  const chips = el("div", "chips");

  const form = el("form", "") as HTMLFormElement;
  const label = el("label", "ask-label", t("ask.label"));
  const row = el("div", "ask-form");
  const input = el("input", "ask-input") as HTMLInputElement;
  input.placeholder = t("ask.placeholder");
  input.id = "nudi-question";
  label.setAttribute("for", input.id);
  const send = el("button", "btn primary", t("ask.send")) as HTMLButtonElement;
  send.type = "submit";
  row.append(input, send);
  form.append(label, row);

  // role="status" makes screen readers announce the answer when it appears.
  const answer = el("div", "answer");
  answer.setAttribute("role", "status");
  answer.hidden = true;
  let openQuestion: Clarify | null = null;
  let askedElements = page.elements;
  let askTurn = 0;

  // What she asked earlier on this website, newest first, with a way to forget it.
  const earlier = el("div", "site-memory");
  let memory: SiteMemory | null = null;
  loadSite(page.url).then(showMemory);

  function showMemory(next: SiteMemory): void {
    memory = next;
    earlier.replaceChildren();
    if (!next.goal && next.questions.length === 0) return;
    earlier.append(el("div", "answer-who", t("ask.site")));
    if (next.goal) earlier.append(el("p", "site-goal", t("ask.goal", { goal: next.goal })));
    const list = el("ul", "site-questions");
    for (const item of [...next.questions].reverse()) {
      const entry = el("li", "");
      entry.append(el("strong", "", item.question), el("span", "", ` ${item.answer}`));
      list.append(entry);
    }
    const forget = el("button", "link-btn", t("ask.forget"));
    forget.onclick = async () => {
      await forgetSite(page.url);
      showMemory(await loadSite(page.url));
      speak(t("ask.forgot"), getSettings().language);
    };
    if (next.questions.length > 0) earlier.append(list);
    earlier.append(forget);
  }

  function showAnswer(
    text: string, language: SpeechLanguage = getSettings().language, result?: AskResponse, target?: PageElement,
  ): void {
    answer.hidden = false;
    const content = el("div", "", text);
    content.lang = language;
    answer.replaceChildren(el("div", "answer-who", t("common.says")), content);
    if (result?.source) answer.append(sourceLink(result.source));
    if (result?.decided_by) answer.append(decidedByTag(result.decided_by));
    if (target && canOpen(target)) answer.append(buildOpenOffer(target, () => openOnPage(target)));
    answer.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest" });
  }

  function showClarify(clarify: Clarify, result: AskResponse): void {
    openQuestion = clarify;
    answer.hidden = false;
    answer.replaceChildren(el("div", "answer-who", t("common.says")), buildClarify(clarify, pick, closeClarify));
    if (result.decided_by) answer.append(decidedByTag(result.decided_by));
    answer.querySelector<HTMLButtonElement>(".choice-btn")?.focus();
    answer.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function closeClarify(): void {
    openQuestion = null;
    answer.hidden = true;
    input.focus();
  }

  /** Preview the chosen link on the page, then ask with its label; the backend uses the history to go on. */
  function pick(choice: ClarifyChoice): void {
    openQuestion = null;
    const target = askedElements.find((e) => e.id === choice.element_id);
    if (target) pointAt(target);
    ask(choice.label);
  }

  function pickChoice(index: number): boolean {
    const choice = openQuestion?.choices[index];
    if (choice) pick(choice);
    return Boolean(choice);
  }

  async function ask(question: string): Promise<void> {
    const clean = redactText(question.trim()).slice(0, 300);
    if (!clean) return;
    const turn = ++askTurn;
    const language = getSettings().language;
    input.value = clean;
    openQuestion = null;
    showAnswer(t("common.wait"), language);
    try {
      const history = memory ? historyOf(memory) : [];
      let englishQuestion = "";
      if (/[\p{Script=Kannada}\p{Script=Devanagari}]/u.test(clean)) {
        const translation = await askBackground<{ text: string }>({ type: "search-question", question: clean }).catch(() => null);
        englishQuestion = translation?.text ?? "";
      }
      if (turn !== askTurn || !wrapper.isConnected) return;
      const matchedPage = await searchPage(`${clean} ${englishQuestion}`, history[history.length - 1]?.question ?? "")
        .catch(() => page);
      const currentPage = matchedPage ?? page;
      if (turn !== askTurn || !wrapper.isConnected) return;
      if (currentPage.url !== page.url) return showAnswer(t("ask.unavailable"));
      const result = await askBackground<AskResponse>({
        type: "ask", question: clean, englishQuestion, page: currentPage, language, history,
      });
      if (turn !== askTurn) return;
      const target = currentPage.elements.find((e) => e.id === result.element_id);
      if (wrapper.isConnected) {
        askedElements = currentPage.elements;
        const offer = !result.clarify && target && canOpen(target);
        if (result.clarify) showClarify(result.clarify, result);
        else showAnswer(result.answer, language, result, target);
        // The answer also reads out the choices or the offer; not if she switched language meanwhile.
        if (getSettings().language === language) speak(offer ? `${result.answer} ${offerText(target)}` : result.answer, language);
        if (target) pointAt(target);
      }
      showMemory(await rememberQuestion(page.url, { question: clean, answer: result.answer, elementId: target?.id ?? null, language }));
    } catch {
      if (turn === askTurn) showAnswer(t("ask.unavailable"));
    }
  }

  for (const key of SUGGESTIONS) {
    const suggestion = t(key);
    const chip = el("button", "chip", suggestion);
    chip.onclick = () => ask(suggestion);
    chips.append(chip);
  }
  form.onsubmit = (event) => {
    event.preventDefault(); // do not reload the page
    ask(input.value);
  };

  const tip = el("p", "ask-tip", t("ask.tip"));
  wrapper.append(chips, form, answer, earlier, tip);
  function acceptOpen(): boolean {
    const yes = answer.querySelector<HTMLButtonElement>(".open-offer .btn.primary");
    yes?.click();
    return Boolean(yes);
  }

  return { element: wrapper, ask, pickChoice, acceptOpen, choiceCount: () => openQuestion?.choices.length ?? 0 };
}

/** "Show source": the words on the page the answer came from, hidden until tapped. */
function sourceLink(source: string): HTMLElement {
  const box = el("div", "");
  const toggle = el("button", "link-btn", t("ask.showSource"));
  const quote = el("blockquote", "answer-quote", source);
  quote.hidden = true;
  toggle.setAttribute("aria-expanded", "false");
  function setOpen(open: boolean): void {
    quote.hidden = !open;
    toggle.textContent = t(open ? "ask.hideSource" : "ask.showSource");
    toggle.setAttribute("aria-expanded", String(open));
  }
  toggle.onclick = () => setOpen(quote.hidden);
  addPanelClose(quote, () => {
    setOpen(false);
    toggle.focus();
  });
  box.append(toggle, quote);
  return box;
}
