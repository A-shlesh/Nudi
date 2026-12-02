// The Nudi side panel: sits NEXT TO the website (Chrome's own side panel),
// so it never covers the page, and it follows you from page to page.
//
// For the page in the current tab it shows, top to bottom:
//   1. Safety verdict (website trust + page warnings; details folded under "Why?")
//   2. "What would you like to do?": big numbered choices + "Show me where it is"
//   3. "Remove it for me" cards, if Nudi found a sneaky extra
//   4. "Ask a question", "What Nudi stopped" and "Family": folded, tap to open
//   5. Controls: Read aloud, Talk and Settings (text size, voice on/off, language)
//
// The panel never touches the page itself; it sends small messages to the
// content script (content.ts), which does the work inside the page.
//
// Going back to a page within 10 minutes shows Nudi's answer at once from a
// small cache (pageCache.ts). "Read this page again" always reads it fresh.

import { createAskBox, type AskBox } from "./lib/askBox";
import { buildControls } from "./lib/controls";
import { applyTextSize } from "./lib/settingsBox";
import { clearExplain, explainSlot, startExplain } from "./lib/explainCard";
import { buildFamilyHelp } from "./lib/familyHelp";
import { buildFamilySection } from "./lib/familyPanel";
import { addHistory, applyTrusted, getTrusted } from "./lib/history";
import { buildHistorySection } from "./lib/historyPanel";
import { t } from "./lib/i18n";
import { askBackground } from "./lib/messages";
import { carryGoal, rememberSummary } from "./lib/siteMemory";
import { basicModeAnswer } from "./lib/offline";
import { cachePage, getCachedPage, pageKey } from "./lib/pageCache";
import { buildFix, buildFold, buildHeader, buildVerdict, buildVoiceQuestion } from "./lib/panelParts";
import { focusPanelControls, preparePanelBoxes } from "./lib/panelBoxes";
import { buildChoices, MAX_VISIBLE_CHOICES } from "./lib/panelChoices";
import { redactFamilyText } from "./lib/sanitize";
import { getSettings, loadSettings, saveSettings } from "./lib/settings";
import { buildSiteCheck } from "./lib/siteCheck";
import { STYLES } from "./lib/styles";
import { el } from "./lib/ui";
import { speak, speakAlways, stopSpeaking } from "./lib/voice";
import { parseCommand } from "./lib/voiceCommands";
import type { Action, FamilyState, PageElement, PageReadResult, PageSnapshot, SimplifyResponse, TabRequest, TrustResult } from "./types";

// ---------- Set up the page ----------

const style = document.createElement("style");
style.textContent = STYLES;
document.head.append(style);

const app = el("div", "app");
document.body.append(app);
const familyHelp = buildFamilyHelp(() => {
  const family = app.querySelector<HTMLDetailsElement>(".family");
  if (family) {
    family.open = true;
    family.querySelector("summary")?.focus();
  }
});
app.append(familyHelp.dialog);

/** Replaces what the side panel shows with a new panel. */
function showPanel(panel: HTMLElement): void {
  const hadFocus = familyHelp.entrance.contains(document.activeElement);
  panel.querySelector(".header")?.after(familyHelp.entrance);
  const previous = app.querySelector(".panel");
  if (previous) previous.replaceWith(panel);
  else app.prepend(panel);
  if (hadFocus) familyHelp.entrance.querySelector("button")?.focus();
  familyHelp.render();
}

chrome.storage.local.onChanged.addListener((changes) => {
  if (changes.nudiSettings) void loadSettings().then(() => familyHelp.render());
});

let currentTabId: number | null = null;
let familyName: string | null = null; // "Sushant", once paired
let lastSpokenUrl = "";
let lastTaskSite = ""; // send "task started" once per website, not on every page

const PROVIDER_NAMES: Record<string, string> = {
  ollama: "Ollama",
  gemini: "Gemini",
  groq: "Groq",
  bedrock: "AWS Bedrock",
};

// ---------- Talking to the page ----------

/** The site name that may be shared with family (host only, never the full address). */
function familyWebsite(url = ""): string | null {
  const host = URL.canParse(url) ? new URL(url).hostname : "";
  return host === "localhost" || host.includes(".") ? host : null;
}

/** Sends a message to Nudi's script in the current tab. */
async function sendToPage<T>(message: TabRequest): Promise<T> {
  if (currentTabId === null) throw new Error("No tab");
  return chrome.tabs.sendMessage(currentTabId, message) as Promise<T>;
}

/** Ask the page to read itself. If Nudi's page script is missing (page opened before install), add it once. */
async function readCurrentPage(): Promise<PageReadResult> {
  try {
    return await sendToPage<PageReadResult>({ type: "nudi:read" });
  } catch {
    await chrome.scripting.executeScript({ target: { tabId: currentTabId! }, files: ["content.js"] });
    return sendToPage<PageReadResult>({ type: "nudi:read" });
  }
}

// A page that is still loading cannot answer yet: try again every second for a few seconds
// before saying "Nudi cannot help". Chrome's own pages (new tab, settings) never work, so no retry there.
const READ_TRIES = 6;
const READ_RETRY_MS = 1000;
const BROWSER_PAGE = /^(chrome|chrome-extension|edge|about|devtools|view-source|chrome-search):/;

/** Read the page, retrying while it loads. null if it cannot be read (or the user moved on). */
async function readWithRetries(run: number, url: string | undefined): Promise<PageReadResult | null> {
  const tries = url && BROWSER_PAGE.test(url) ? 1 : READ_TRIES;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      return await readCurrentPage();
    } catch {
      if (attempt === tries || run !== analyzing) return null;
      await new Promise((done) => setTimeout(done, READ_RETRY_MS));
      if (run !== analyzing) return null;
    }
  }
  return null;
}

/** "Yes, open it" after an answer: run it like one of Nudi's choices (payments still ask first). */
function openOnPage(element: PageElement): void {
  sendToPage({ type: "nudi:run", action: { element_id: element.id, label: element.label, is_payment: false } });
}

/** Show me: send the page's own label and section, so the page can check it is still the same element. */
function showOnPage(element: PageElement | undefined, action?: Action): void {
  if (element) sendToPage({ type: "nudi:show-me", elementId: element.id, label: element.label, section: element.section });
  else if (action) sendToPage({ type: "nudi:show-me", elementId: action.element_id, label: action.label });
}

// ---------- Screens ----------

/** A simple full-panel message, e.g. "Reading the page..." or an error. */
function showMessage(title: string, message: string, loading = false): void {
  document.documentElement.lang = getSettings().language;
  applyTextSize(app);
  const panel = el("div", "panel docked");
  const body = el("div", "body");
  const box = el("div", "loading");
  box.setAttribute("role", "status");
  const heading = el("div", "loading-title");
  heading.tabIndex = -1;
  if (loading) heading.append(el("div", "spinner"));
  heading.append(el("span", "", title));
  box.append(heading, el("p", "muted", message));
  if (loading) box.append(el("div", "skeleton"), el("div", "skeleton"), el("div", "skeleton"));
  body.append(explainSlot(), box, buildFamilySection(onFamilyChange));
  panel.append(buildHeader(), body);
  preparePanelBoxes(panel);
  showPanel(panel);
}

/** What Nudi says when a page opens: short. The verdict, then the choices. */
function spokenText(result: SimplifyResponse, trust: TrustResult | null): string {
  const parts: string[] = [];
  if (trust?.level === "danger") parts.push(t("safety.announceScam"));
  else if (result.decision.action === "block") parts.push(t("safety.announceBlock"));
  else if (result.warnings.some((w) => w.level === "danger")) parts.push(t("safety.announceRisk"));
  else if (trust?.level === "caution" || result.decision.action === "ask_family" || result.warnings.length > 0) {
    parts.push(t("safety.announceCareful"));
  } else parts.push(t("safety.announceSafe"));
  if (result.actions.length > 0) {
    parts.push(t("choice.intro"));
    result.actions.slice(0, MAX_VISIBLE_CHOICES).forEach((a, i) => parts.push(t("choice.numbered", { number: i + 1, label: a.label })));
  }
  return parts.join(" ");
}

/** After a redraw for a new language, keep the language picker open and focused. */
function reopenLanguagePicker(): void {
  const selector = app.querySelector<HTMLSelectElement>("#nudi-answer-language");
  const settings = selector?.closest<HTMLElement>(".settings-box");
  if (settings) settings.hidden = false;
  app.querySelector(".settings-btn")?.setAttribute("aria-expanded", "true");
  selector?.focus({ preventScroll: true });
}

/** basicMode = true when the helper server is off and the answer was made in the browser. */
function render(read: PageReadResult, result: SimplifyResponse, trust: TrustResult | null, basicMode = false): void {
  document.documentElement.lang = getSettings().language;
  document.title = t("header.name");
  familyHelp.setPage({
    site: familyWebsite(read.page.url),
    summary: redactFamilyText(result.summary).slice(0, 240),
  });
  applyTextSize(app);
  const panel = el("div", "panel docked");
  panel.append(buildHeader());

  // Only the verdict and the choices are open. Everything else is folded,
  // so the panel is not a wall of text.
  const body = el("div", "body");

  if (basicMode) {
    const banner = el("div", "basic-banner");
    banner.setAttribute("role", "status");
    banner.append(
      el("strong", "", t("panel.basic")),
      el("span", "", ` ${t("panel.basicHelp")}`),
    );
    body.append(banner);
  }

  // A right-click "Explain this" answer, if there is one, stays on top.
  body.append(explainSlot());

  // First time only: ask before Nudi ever speaks.
  if (getSettings().readAloud === null) {
    const question = buildVoiceQuestion(async (readAloud) => {
      await saveSettings({ readAloud });
      question.remove();
      focusPanelControls();
      app.querySelector(".controls .toggle")?.setAttribute("aria-pressed", String(readAloud));
      if (readAloud) speak(spokenText(result, trust), getSettings().language);
    });
    body.append(question);
  }

  // "I think this website is fine": the way to undo a wrong warning about the WEBSITE.
  const siteCheck =
    trust && trust.level !== "safe" && !trust.reasons.some((r) => r.code === "LOCAL")
      ? buildSiteCheck(trust.domain, trust.level, trust.domain_age_days, () => analyze({ quiet: true }))
      : null;
  body.append(buildVerdict(trust, result.warnings, result.decision, familyName, siteCheck));
  const report = el("button", "link-btn", t("safety.report"));
  report.onclick = () => void sendToPage({ type: "nudi:report" }).catch(() => {});
  body.append(report);
  if (result.mode === "bedrock") body.append(el("p", "summary", result.summary)); // the mock summary adds nothing

  // 1. Choices
  body.append(el("h2", "", t("panel.choices")));
  if (result.actions.length === 0) body.append(el("p", "muted", t("panel.noChoices")));
  else body.append(...buildChoices(
    result.actions,
    (action) => sendToPage({ type: "nudi:run", action }),
    (action) => showOnPage(read.page.elements.find((e) => e.id === action.element_id), action),
  ));
  // Say who chose these: the AI, or Nudi's own offline rules.
  const provider = PROVIDER_NAMES[result.mode];
  body.append(el("p", "ai-note", provider ? t("panel.choicesHelp", { provider }) : t("panel.choicesOffline")));
  // Some websites change without reloading (or were still loading): let the person ask again.
  const readAgain = el("button", "link-btn", t("panel.readAgain"));
  readAgain.onclick = () => analyze({ fresh: true });
  body.append(readAgain);

  // 2. Fixes: shown open, because they are something Nudi can DO for you.
  read.fixes.forEach((message, index) =>
    body.append(
      buildFix(
        message,
        () => sendToPage({ type: "nudi:fix", index }),
        () => {
          speak(t("fix.done"), getSettings().language);
          setTimeout(() => analyze({ quiet: true, fresh: true }), 2000); // the page changed: read it again
        },
      ),
    ),
  );

  // 3. Questions (folded)
  const askBox: AskBox = createAskBox(read.page, (element) => showOnPage(element), openOnPage,
    (question, previousQuestion) => sendToPage<PageSnapshot>({ type: "nudi:search", question, previousQuestion }));
  const askFold = buildFold(t("ask.heading"), false);
  askFold.body.append(askBox.element);
  body.append(askFold.fold);

  // 4. Family (folded; it opens by itself when someone asks to connect)
  body.append(buildFamilySection(onFamilyChange));

  const controls = buildControls({
    app,
    readText: () => spokenText(result, trust),
    // "What Nudi stopped" lives in Settings: it is mainly for the family (they see it on their dashboard).
    settingsExtra: buildHistorySection(() => analyze({ quiet: true })),
    onLanguageChange: async () => {
      render(read, basicMode ? basicModeAnswer(read.page) : result, trust, basicMode);
      reopenLanguagePicker();
      // The helper's own words (warnings, reasons, choices) come back in the new language.
      if (!basicMode) {
        await analyze({ quiet: true, fresh: true });
        reopenLanguagePicker();
      }
    },
    onHeard: (said) => {
      handleSpoken(said, result, trust, askBox, () => { askFold.fold.open = true; });
    },
  });

  panel.append(body, controls);
  preparePanelBoxes(panel);
  showPanel(panel);
}

// ---------- "Explain this with Nudi" (right-click menu) ----------

/**
 * The background worker leaves the selected text in session storage. Show the
 * answer card at once, whether the panel was just opened (still reading the
 * page) or was already open.
 */
async function checkExplainRequest(): Promise<void> {
  const { nudiExplain } = await chrome.storage.session.get("nudiExplain");
  const request = nudiExplain as { text: string; title: string; at: number } | undefined;
  if (!request) return;
  await chrome.storage.session.remove("nudiExplain");
  if (Date.now() - request.at > 60_000) return; // old requests are ignored
  startExplain(request.text, request.title);
}

chrome.storage.session.onChanged.addListener((changes) => {
  if (changes.nudiExplain?.newValue) checkExplainRequest();
});

/** Act on spoken words such as "option two", "pay", "read again", or a question. */
function handleSpoken(said: string, result: SimplifyResponse, trust: TrustResult | null, askBox: AskBox, openAsk: () => void): void {
  // While Nudi's question back is open, "option two" means its second button.
  const command = parseCommand(said, askBox.choiceCount() || result.actions.length, getSettings().language);
  switch (command.type) {
    case "read":
      speakAlways(spokenText(result, trust));
      break;
    case "close":
      stopSpeaking();
      window.close();
      break;
    case "yes":
      askBox.acceptOpen();
      break;
    case "action":
      if (!askBox.pickChoice(command.index)) sendToPage({ type: "nudi:run", action: result.actions[command.index] });
      break;
    case "pay": {
      const payment = result.actions.find((a) => a.is_payment);
      if (payment) sendToPage({ type: "nudi:run", action: payment });
      else speak(t("panel.noPayment"), getSettings().language);
      break;
    }
    case "ask":
      openAsk();
      askBox.ask(command.text);
      break;
  }
}

/** Keeps the panel in step when family is connected, removed or renamed. */
function onFamilyChange(state: FamilyState): void {
  familyHelp.setState(state);
  familyName = state.status === "paired" ? state.familyName : null;
}

// ---------- Reading the page ----------

let analyzing = 0; // a newer analysis cancels an older one

/** Ask the backend about the page: the simple version, and how much to trust the website. */
async function askBackend(read: PageReadResult): Promise<{ result: SimplifyResponse; trust: TrustResult | null }> {
  const { language } = getSettings();
  const [result, trust] = await Promise.all([
    askBackground<SimplifyResponse>({ type: "simplify", page: read.page, language }),
    askBackground<TrustResult>({
      type: "trust",
      request: {
        url: read.page.url,
        has_payment: read.hasPayment,
        has_login: read.hasLogin,
        demo_domain: read.demoDomain,
        demo_age_days: read.demoAgeDays,
        language,
      },
    }).catch(() => null), // the trust check is a bonus: never block the panel on it
  ]);
  // An older backend (for example an AWS deploy not updated yet) sends no decision.
  result.decision ??= { action: "watch", reasons: [], source: "rules" };
  return { result, trust };
}

/**
 * quiet: do not show "Reading this page…" or speak again (after a fix or a change).
 * fresh: ask the backend again even if this page is in the cache.
 */
async function analyze({ quiet = false, fresh = false } = {}): Promise<void> {
  const myRun = ++analyzing;
  familyHelp.setPage({ site: null, summary: "" });
  await loadSettings();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (myRun !== analyzing) return;
  currentTabId = tab?.id ?? null;
  familyHelp.setPage({ site: familyWebsite(tab?.url), summary: "" });
  // Show "Reading…" only if it takes a moment, so a cached page does not flash.
  const loading = quiet
    ? undefined
    : window.setTimeout(() => {
        if (myRun === analyzing) showMessage(t("panel.reading"), t("panel.readingHelp"), true);
      }, 250);

  const read = await readWithRetries(myRun, tab?.url);
  if (!read) {
    window.clearTimeout(loading);
    if (myRun !== analyzing) return;
    showMessage(t("panel.unsupported"), t("panel.unsupportedHelp"));
    return;
  }

  try {
    const key = pageKey(read.page, getSettings().language);
    const cached = fresh ? null : await getCachedPage(key);
    const answer = cached ?? (await askBackend(read));
    const trusted = await getTrusted();
    window.clearTimeout(loading);
    if (myRun !== analyzing) return; // the user already moved to another page
    if (!cached) cachePage(key, answer.result, answer.trust);
    await rememberSummary(read.page.url, answer.result.summary);
    if (read.cameFrom) await carryGoal(read.cameFrom, read.page.url);

    // Work on copies, so the cached answer stays as the backend gave it.
    const result: SimplifyResponse = { ...answer.result, decision: { ...answer.result.decision } };
    const rawTrust = answer.trust;

    // A website someone marked as fine is shown as safe (with who said so).
    const trust = applyTrusted(rawTrust, trusted);
    // Marked fine also drops "ask family first" for this website. A clear scam
    // decision about the page ("block") still stands.
    if (trust !== rawTrust && result.decision.action === "ask_family") {
      const byFamily = trusted[trust!.domain]?.by !== "you";
      result.decision = { action: "watch", reasons: [], source: byFamily ? "family" : "rules" };
    }

    await sendToPage({ type: "nudi:set-trust", trust, decision: result.decision }).catch(() => {});
    if (myRun !== analyzing) return;
    render(read, result, trust);

    // Family Link events: only that a task started and the warning level. No page details.
    const site = trust?.domain ?? read.page.url;
    if (site !== lastTaskSite) {
      lastTaskSite = site;
      askBackground({ type: "family:event", event: { kind: "task_started" } }).catch(() => {});
    }
    const worst = trust?.level === "danger" || result.warnings.some((w) => w.level === "danger") ? "danger"
      : trust?.level === "caution" || result.warnings.some((w) => w.level === "caution") ? "caution" : null;
    if (worst) askBackground({ type: "family:event", event: { kind: "warning_shown", level: worst } }).catch(() => {});
    // "What Nudi stopped": a scam website is listed (once a day per website), with the reasons.
    if (trust?.level === "danger") {
      const reasons = trust.reasons.map((r) => r.message_simple);
      addHistory({ site: trust.domain, what: "scam_site", risk: "danger", amount: null, reasons }).catch(() => {});
    }

    // Speak once per page (not again after a fix refresh).
    if (!quiet && read.page.url !== lastSpokenUrl) {
      lastSpokenUrl = read.page.url;
      speak(spokenText(result, trust), getSettings().language);
    }
  } catch {
    // The helper server is off: still help, with the simple rules inside the browser.
    window.clearTimeout(loading);
    if (myRun !== analyzing) return;
    const result = basicModeAnswer(read.page);
    await sendToPage({ type: "nudi:set-trust", trust: null, decision: result.decision }).catch(() => {});
    if (myRun !== analyzing) return;
    render(read, result, null, true);
    if (!quiet && read.page.url !== lastSpokenUrl) {
      lastSpokenUrl = read.page.url;
      speak(spokenText(result, null), getSettings().language);
    }
  }
}

// Follow the user: re-read when they switch tabs or a page finishes loading.
// An explanation belongs to the page it was asked on, so it goes away too.
chrome.tabs.onActivated.addListener(() => {
  stopSpeaking();
  clearExplain();
  analyze();
});
chrome.tabs.onUpdated.addListener((tabId, info) => {
  if (tabId === currentTabId && info.status === "complete") {
    stopSpeaking();
    clearExplain();
    analyze();
  }
});

analyze();
checkExplainRequest(); // the panel may have been opened BY a right-click "Explain this"
