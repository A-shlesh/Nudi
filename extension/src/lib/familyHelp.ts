// Ask family from any tab, and receive replies without leaving the side panel.

import type { FamilyInbox, FamilyQuestion, FamilyState } from "../types";
import { t } from "./i18n";
import { canListen, finishRecording, listenOnce, stopListening } from "./listen";
import { askBackground } from "./messages";
import { redactFamilyText } from "./sanitize";
import { getSettings } from "./settings";
import { el } from "./ui";
import { speakLocally, stopSpeaking } from "./voice";

const POLL_MS = 3000;
const IDLE_POLL_MS = 60_000;
const WAIT_MS = 3 * 60_000;
const SEEN_KEY = "nudiFamilyRepliesSeen";

export type FamilyPage = { site: string | null; summary: string };

export function buildFamilyHelp(openSettings: () => void) {
  const button = el("button", "btn primary family-help-button");
  const entrance = el("div", "family-help-bar");
  entrance.append(button);

  const dialog = document.createElement("dialog");
  dialog.className = "family-help";
  dialog.setAttribute("aria-labelledby", "nudi-family-help-title");
  button.setAttribute("aria-haspopup", "dialog");
  const heading = el("h2", "");
  heading.id = "nudi-family-help-title";
  const close = el("button", "close-x", "×");
  const connection = el("p", "muted");
  const settings = el("button", "link-btn");
  const form = document.createElement("form");
  const label = el("label", "ask-label") as HTMLLabelElement;
  label.htmlFor = "nudi-family-question";
  const input = document.createElement("textarea");
  input.id = label.htmlFor;
  input.className = "ask-input";
  input.rows = 3;
  input.maxLength = 500;
  // Shows exactly what goes to the family with her question (the website and a short summary).
  const details = el("p", "family-help-context");
  input.setAttribute("aria-describedby", "nudi-family-share-details");
  details.id = "nudi-family-share-details";
  const talk = el("button", "btn secondary") as HTMLButtonElement;
  talk.type = "button";
  const send = el("button", "btn primary") as HTMLButtonElement;
  send.type = "submit";
  const actions = el("div", "controls-row");
  actions.append(talk, send);
  form.append(label, input, details, actions);

  const calls = el("div", "family-help-calls");
  const feedback = el("p", "family-help-status");
  feedback.setAttribute("role", "status");
  const inbox = el("section", "family-help-inbox");
  const notice = el("p", "family-help-notice");
  const updates = el("span", "family-help-announcement");
  updates.setAttribute("role", "status");
  entrance.append(notice, updates);
  dialog.append(close, heading, connection, settings, form, calls, feedback, inbox);

  let state: FamilyState | undefined;
  let page: FamilyPage = { site: null, summary: "" };
  let draftPage = page;
  let questions: FamilyQuestion[] = [];
  let phones: FamilyInbox["calls"] = [];
  let listening = false;
  let sending = false;
  let polling = false;
  let pollTimer: number | undefined;
  let revision = 0;
  let unreadReply: FamilyQuestion | undefined;
  let showWaitNotice = false;
  let lastDraw = "";
  let lastWaitNotice = "";
  let retry: { body: string; id: string } | undefined;
  const seen = new Set<string>();
  try {
    const saved: string[] = JSON.parse(localStorage.getItem(SEEN_KEY) || "[]");
    saved.forEach((id) => seen.add(id));
  } catch {
    // Replies are still tracked for the lifetime of the panel.
  }

  function render() {
    renderInbox();
    const paired = state?.status === "paired";
    const sharing = paired && state?.sharingOn;
    button.textContent = unreadReply ? t("familyHelp.ask") + " · " + t("familyHelp.newReply") : t("familyHelp.ask");
    notice.textContent = unreadReply?.reply ?? (showWaitNotice ? t("familyHelp.waitSafely") : "");
    notice.lang = unreadReply?.language ?? getSettings().language;
    notice.hidden = !notice.textContent;
    heading.textContent = t("familyHelp.ask");
    close.setAttribute("aria-label", t("common.close"));
    connection.textContent = t(paired ? "familyHelp.resumeFirst" : "familyHelp.connectFirst");
    connection.hidden = !!sharing;
    settings.textContent = t("familyHelp.settings");
    settings.hidden = connection.hidden;
    form.hidden = !sharing;
    label.textContent = t("familyHelp.question");
    details.textContent = [draftPage.site && (t("familyHelp.website") + " · " + draftPage.site), draftPage.summary].filter(Boolean).join("\n");
    details.hidden = !details.textContent;
    talk.textContent = t(listening ? "familyHelp.listening" : "familyHelp.talk");
    talk.disabled = listening || sending;
    send.textContent = t(sending ? "familyHelp.sending" : "familyHelp.send");
    send.disabled = sending;
    input.readOnly = sending;
    // The person who answered most recently comes first.
    calls.replaceChildren(...(paired ? phones : []).map(({ name, number }) => {
      const link = el("a", "link-btn", t("familyHelp.callPerson", { person: name })) as HTMLAnchorElement;
      link.href = "tel:" + number;
      return link;
    }));
  }

  function readReply(question: FamilyQuestion): void {
    if (!question.reply) return;
    void speakLocally(question.reply, question.language).then((spoken) => {
      if (spoken === false) feedback.textContent = t("familyHelp.noVoice");
    });
  }

  /** Family said "No, don't do it" about the website she is on now: offer to close it. */
  function closeOffer(question: FamilyQuestion): HTMLElement | null {
    if (question.quick !== "no_dont" || !question.site || question.site !== page.site) return null;
    const box = el("div", "open-offer");
    const yes = el("button", "btn primary", t("familyHelp.closeYes"));
    yes.onclick = async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab?.id !== undefined) await chrome.tabs.remove(tab.id).catch(() => {});
    };
    box.append(el("p", "open-offer-question", t("familyHelp.closeOffer")), yes);
    return box;
  }

  function renderInbox() {
    const now = Date.now();
    const recent = [...questions].sort((a, b) => (b.replied_at ?? b.at) - (a.replied_at ?? a.at)).slice(0, 5);
    const late = (question: FamilyQuestion) => !question.reply && now - question.at * 1000 >= WAIT_MS;
    const key = JSON.stringify([t("familyHelp.recent"), recent, recent.map(late), page.site]);
    if (key === lastDraw) return;
    lastDraw = key;
    inbox.replaceChildren();
    inbox.hidden = recent.length === 0;
    if (!recent.length) return;
    inbox.append(el("h3", "", t("familyHelp.recent")));
    for (const question of recent) {
      const card = el("article", "family-help-message");
      const prompt = el("p", "", question.question);
      prompt.lang = question.language;
      card.append(prompt);
      if (!question.reply) {
        card.append(el("p", "muted", t(late(question) ? "familyHelp.waitSafely" : "familyHelp.waitingReply")));
      } else {
        const reply = el("p", "", question.reply);
        reply.lang = question.language;
        const hear = el("button", "link-btn", t("familyHelp.hear"));
        hear.onclick = () => readReply(question);
        const who = question.replied_by ? t("familyHelp.replyFrom", { person: question.replied_by }) : t("familyHelp.familyReply");
        card.append(el("strong", "", who), reply, hear);
        const offer = closeOffer(question);
        if (offer) card.append(offer);
      }
      inbox.append(card);
    }
    const overdue = recent.find(late);
    if (overdue && overdue.id !== lastWaitNotice) {
      lastWaitNotice = overdue.id;
      showWaitNotice = !dialog.open;
      updates.textContent = t("familyHelp.waitSafely");
      if (getSettings().readAloud) speakLocally(t("familyHelp.waitSafely"), getSettings().language);
    }
  }

  function schedulePoll() {
    window.clearTimeout(pollTimer);
    if (state?.status !== "paired") return;
    const active = dialog.open || questions.some((question) => !question.reply);
    pollTimer = window.setTimeout(() => void poll(), active ? POLL_MS : IDLE_POLL_MS);
  }

  async function poll() {
    if (polling || sending || state?.status !== "paired") return;
    window.clearTimeout(pollTimer);
    polling = true;
    const current = revision;
    try {
      const data = await askBackground<FamilyInbox>({ type: "family:questions" });
      if (current !== revision) return;
      phones = data.calls;
      questions = data.questions;
      const replies = questions.filter((item) => item.reply && !seen.has(item.id));
      if (replies.length) {
        replies.forEach((item) => seen.add(item.id));
        try { localStorage.setItem(SEEN_KEY, JSON.stringify([...seen].slice(-200))); } catch { /* panel only */ }
        const newest = replies.reduce((a, b) => (a.replied_at ?? a.at) > (b.replied_at ?? b.at) ? a : b);
        if (!dialog.open) unreadReply = newest;
        showWaitNotice = false;
        updates.textContent = t("familyHelp.newReply");
        if (getSettings().readAloud) readReply(newest);
      }
      if (feedback.textContent === t("familyHelp.inboxError")) feedback.textContent = "";
      render();
    } catch {
      if (dialog.open && current === revision && !feedback.textContent) feedback.textContent = t("familyHelp.inboxError");
      render();
    } finally {
      polling = false;
      if (current !== revision && !sending && state?.status === "paired") void poll();
      else schedulePoll();
    }
  }

  button.onclick = () => {
    if (!input.value.trim()) draftPage = page;
    unreadReply = undefined;
    showWaitNotice = false;
    render();
    dialog.showModal();
    if (!form.hidden) input.focus();
    void poll();
  };
  close.onclick = () => dialog.close();
  dialog.onclose = () => {
    if (listening) stopListening();
    listening = false;
    button.focus();
    schedulePoll();
  };
  settings.onclick = () => {
    dialog.close();
    window.setTimeout(openSettings, 0);
  };

  talk.onclick = () => {
    if (finishRecording()) return;
    if (!canListen()) {
      feedback.textContent = t("familyHelp.useKeyboard");
      input.focus();
      return;
    }
    stopSpeaking();
    listening = true;
    feedback.textContent = t("familyHelp.listening");
    render();
    try {
      listenOnce(
        (words) => {
          if (dialog.open) input.value = words.slice(0, input.maxLength);
        },
        () => {
          listening = false;
          if (feedback.textContent === t("familyHelp.listening")) feedback.textContent = "";
          render();
        },
        () => {
          feedback.textContent = t("familyHelp.micBlocked");
          void chrome.tabs.create({ url: chrome.runtime.getURL("mic-permission.html") });
        },
        getSettings().language + "-IN",
      );
    } catch {
      listening = false;
      feedback.textContent = t("familyHelp.useKeyboard");
      render();
    }
  };

  form.onsubmit = async (event) => {
    event.preventDefault();
    if (sending || !state?.sharingOn || state.status !== "paired") return;
    if (listening) stopListening();
    const question = redactFamilyText(input.value).slice(0, 500);
    if (!question.replaceAll("[hidden]", "").trim()) {
      feedback.textContent = t("familyHelp.empty");
      input.focus();
      return;
    }
    const body = {
      question,
      site: draftPage.site,
      summary: draftPage.summary,
      language: getSettings().language,
    };
    const signature = JSON.stringify(body);
    if (retry?.body !== signature) retry = { body: signature, id: Date.now() + "-" + crypto.randomUUID() };
    sending = true;
    const current = ++revision;
    feedback.textContent = t("familyHelp.sending");
    render();
    try {
      const item = await askBackground<FamilyQuestion>({ type: "family:send-question", id: retry.id, ...body });
      if (current !== revision) return;
      questions = [item, ...questions.filter((previous) => previous.id !== item.id)];
      retry = undefined;
      input.value = "";
      feedback.textContent = t("familyHelp.sent");
    } catch {
      if (current === revision) feedback.textContent = t("familyHelp.sendError");
    } finally {
      sending = false;
      render();
      schedulePoll();
    }
  };

  render();

  return {
    entrance,
    dialog,
    render,
    setPage: (value: FamilyPage) => {
      page = value;
      render(); // the "close this page" offer depends on which website is open
    },
    setState: (value: FamilyState) => {
      const changed = state?.familyId !== value.familyId || state?.status !== value.status;
      if (state?.familyId && state.familyId !== value.familyId) {
        input.value = "";
        draftPage = page;
        retry = undefined;
      }
      state = value;
      if (changed) {
        revision++;
        questions = [];
        phones = [];
        unreadReply = undefined;
        showWaitNotice = false;
        feedback.textContent = "";
        if (value.status === "paired") void poll();
        else schedulePoll();
      }
      render();
    },
  };
}
