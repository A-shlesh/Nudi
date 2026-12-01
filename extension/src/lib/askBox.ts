// "Ask a question": ready-made question buttons plus a question box.
// The question, the (already cleaned) page and her earlier questions on this
// website go to the backend. The answer is shown, read aloud, and the button
// it talks about is highlighted on the page straight away.

import type { AskResponse, PageElement, PageSnapshot, SpeechLanguage } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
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
}

/** Highlights a button or link on the page (the side panel sends it to the page). */
export type PointAt = (element: PageElement) => void;

export function createAskBox(page: PageSnapshot, pointAt: PointAt): AskBox {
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

  function showAnswer(text: string, language: SpeechLanguage = getSettings().language, source?: string | null): void {
    answer.hidden = false;
    const content = el("div", "", text);
    content.lang = language;
    answer.replaceChildren(el("div", "answer-who", t("common.says")), content);
    if (source) answer.append(sourceLink(source));
    answer.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth", block: "nearest" });
  }

  async function ask(question: string): Promise<void> {
    const clean = redactText(question.trim());
    if (!clean) return;
    const language = getSettings().language;
    input.value = clean;
    showAnswer(t("common.wait"), language);
    try {
      const history = memory ? historyOf(memory) : [];
      const result = await askBackground<AskResponse>({ type: "ask", question: clean, page, language, history });
      const target = page.elements.find((e) => e.id === result.element_id);
      if (wrapper.isConnected && getSettings().language === language) {
        showAnswer(result.answer, language, result.source);
        speak(result.answer, language);
        if (target) pointAt(target);
      }
      showMemory(await rememberQuestion(page.url, { question: clean, answer: result.answer, elementId: target?.id ?? null, language }));
    } catch {
      showAnswer(t("ask.unavailable"));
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
  return { element: wrapper, ask };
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
