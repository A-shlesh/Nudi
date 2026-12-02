// Join from a QR / WhatsApp invite, wait for Allow, then show requests and send decisions and replies.

import { deviceHeaders } from "./device.js";
import { language, locale, setLanguage, t } from "./i18n.js";
import { dashboardNotifications } from "./notifications.js";
import { setupSafetyPanel } from "./safety.js";

const notifications = dashboardNotifications(document.getElementById("push-button"), document.getElementById("push-feedback"), api);

const POLL_MS = 3000;
const SESSION_KEY = "nudiFamilyDashboard";
const LANGUAGE_KEY = "nudiFamilyDashboardLanguage";
const $ = (id) => document.getElementById(id);

/** Makes an element with a class and plain text (text, never HTML, so nothing from the server can run). */
function element(tag, className = "", text = "") {
  const node = document.createElement(tag);
  node.className = className;
  node.textContent = text;
  return node;
}

/** Saves a value in this phone's storage (null removes it). Private browsing: kept in memory only. */
function save(key, value) {
  try {
    if (value) localStorage.setItem(key, JSON.stringify(value));
    else localStorage.removeItem(key);
  } catch { /* Keep the current session in memory. */ }
}

/** Reads a saved value, or null. */
function load(key) {
  try { return JSON.parse(localStorage.getItem(key)); } catch { return null; }
}

let session = load(SESSION_KEY);
const safetyPanel = setupSafetyPanel(api, () => session);
let pendingInvite = null; // the <family_id>.<secret> from a #join= link, until they tap Join
let feed = null;
let refreshing = false;
let lastFeed = "";
let lastPhone = "";
let digestKey = "";
let activeScreen = "";
const complete = new Set();
const cards = new Map();
const announced = new Set();

/** Shows one screen (start, join, waiting or feed) and hides the others. */
function show(screen, moveFocus = false) {
  if (activeScreen === screen) return;
  const hadFocus = !!document.activeElement?.closest("main");
  activeScreen = screen;
  if (screen !== "feed-screen") document.title = t("brand");
  for (const id of ["start-screen", "join-screen", "wait-screen", "feed-screen"]) $(id).hidden = id !== screen;
  if (moveFocus || hadFocus) {
    const heading = $(screen).querySelector("h1");
    heading.tabIndex = -1;
    heading.focus();
  }
}

/** Forgets this phone's session (removed by the elder, or signed out) and shows the start screen. */
function disconnect(message) {
  session = null;
  void notifications.prepare(null);
  safetyPanel.reset();
  feed = null;
  lastFeed = "";
  lastPhone = "";
  digestKey = "";
  cards.clear();
  complete.clear();
  announced.clear();
  $("requests").replaceChildren();
  for (const id of ["action-feedback", "phone-feedback", "digest-text"]) $(id).textContent = "";
  $("phone").value = "";
  $("start-error").textContent = message ? t(message) : "";
  save(SESSION_KEY, null);
  show("start-screen", true);
}

/** Calls the backend with this helper's token. Throws with the server's message on an error. */
async function api(path, body, current = session, method = body === undefined ? "GET" : "POST") {
  const headers = { "Content-Type": "application/json", ...deviceHeaders() };
  if (current?.token) headers.Authorization = "Bearer " + current.token;
  const options = { headers, method, body: JSON.stringify(body) };
  const result = await fetch(path, options);
  if (result.status === 401 && current && current === session) disconnect("disconnected");
  return result;
}

/** A translated button. */
function button(label, className, type = "button") {
  const item = element("button", "btn " + className, t(label));
  item.type = type;
  return item;
}

/** An amount in rupees in the chosen language's number style. */
function currency(amount) {
  return new Intl.NumberFormat(locale, { style: "currency", currency: "INR", maximumFractionDigits: 2, minimumFractionDigits: 0 })
    .format(amount ?? 0);
}

/** A <time> element with a readable date and time. */
function timeNode(seconds) {
  const date = new Date(seconds * 1000);
  const formatted = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" }).format(date);
  const node = element("time", "", formatted);
  node.dateTime = date.toISOString();
  return node;
}

/** Sends a reply or decision from a card: disables the card while sending, then shows the result. */
async function submitRequest(card, request, path, body, success) {
  const controls = [...card.querySelectorAll("button, textarea")];
  controls.forEach((control) => { control.disabled = true; });
  const feedback = $("action-feedback");
  feedback.classList.remove("error");
  feedback.textContent = t("checking");
  const current = session;
  try {
    const response = await api(path, body, current);
    if (current !== session) return;
    if (!response.ok) {
      feedback.classList.add("error");
      feedback.textContent = t(response.status === 409 || response.status === 404 ? "alreadyAnswered" : "updateError");
      void refresh();
      return;
    }
    complete.add(request.id);
    feedback.textContent = t(success);
    $("needs-title").focus();
    drawRequests();
    void refresh();
  } catch {
    if (current !== session) return;
    feedback.classList.add("error");
    feedback.textContent = t("updateError");
  } finally {
    controls.forEach((control) => { control.disabled = false; });
  }
}

/** A card for one question from the elder: quick replies and a box to type an answer. */
function questionCard(item, draft) {
  const card = element("article", "card request stack");
  card.append(element("h3", "", t("questionFrom", { name: feed.elder_name })));
  const question = element("p", "question", item.question);
  question.lang = item.language;
  card.append(question);
  if (item.site) card.append(element("p", "detail", item.site));
  if (item.summary) card.append(element("p", "detail", item.summary));

  const path = "/family/questions/" + encodeURIComponent(item.id) + "/reply";
  const reply = (body) => submitRequest(card, item, path, body, "replySent");
  const opts = element("div", "buttons");
  // One-tap replies that fit any question; anything else goes in the reply box below.
  const call = button("waitCall", "secondary");
  const yes = button("yesFine", "secondary");
  const no = button("noDont", "danger");
  call.onclick = () => reply({ quick: "wait_call" });
  yes.onclick = () => reply({ quick: "yes_fine" });
  no.onclick = () => reply({ quick: "no_dont" });
  opts.append(call, yes, no);

  const form = element("form", "reply-form stack");
  const label = element("label", "", t("reply"));
  const textarea = element("textarea");
  textarea.id = "reply-" + item.id;
  textarea.rows = 2;
  textarea.required = true;
  textarea.maxLength = 500;
  textarea.value = draft ?? "";
  label.htmlFor = textarea.id;
  form.append(label, textarea, button("sendReply", "primary", "submit"));
  form.onsubmit = (event) => {
    event.preventDefault();
    if (textarea.value.trim()) void reply({ text: textarea.value.trim() });
    else textarea.focus();
  };
  if (feed.sharing_on) card.append(opts, form);
  return card;
}

/** A card for one payment or website check: the reasons, a voice note, and Approve / Block. */
function approvalCard(item) {
  const card = element("article", "card request approval stack");
  const siteCheck = item.kind === "site";
  card.append(element("h3", "", t(siteCheck ? "siteRequest" : "paymentRequest", { name: feed.elder_name })));
  if (!siteCheck) card.append(element("p", "amount", item.amount || t("pendingAmount")));
  card.append(element("p", "detail", item.site));
  if (siteCheck) card.append(element("p", "detail", t("websiteAdvice")));
  if (item.reasons.length) {
    card.append(element("p", "detail", t("reasons")));
    const list = element("ul", "detail");
    item.reasons.forEach((reason, index) => {
      const localized = t(item.reason_codes?.[index]) || t("reasonUnknown");
      list.append(element("li", "", language === "en" ? reason : localized));
    });
    card.append(list);
  }

  const path = "/approvals/" + encodeURIComponent(item.id) + "/decision";
  const decide = (decision, quick) => submitRequest(card, item, path, { decision, quick }, "decisionSaved");
  const approve = button(siteCheck ? "trust" : "approve", "secondary");
  const block = button(siteCheck ? "keepWarning" : "block", "danger");
  approve.onclick = () => decide("approved");
  block.onclick = () => decide("blocked");
  const actions = element("div", "buttons");
  actions.append(approve, block);
  if (!siteCheck) {
    const stopAndCall = button("stopAndCall", "secondary");
    stopAndCall.onclick = () => decide("blocked", "wait_call");
    actions.append(stopAndCall);
  }
  card.append(actions);
  return card;
}

/** Draws everything waiting for an answer, newest first, keeping half-typed replies. */
function drawRequests() {
  const list = $("requests");
  const approvals = (feed.pending ?? []).map((item) => ({ item, isApproval: true }));
  const questions = (feed.questions ?? []).filter((item) => !item.reply).map((item) => ({ item, isApproval: false }));
  const pending = [...approvals, ...questions].filter(({ item }) => !complete.has(item.id));
  pending.sort((a, b) => b.item.at - a.item.at);
  const open = new Set(pending.map(({ item }) => item.id));
  for (const [id, entry] of cards) {
    if (open.has(id)) continue;
    if (entry.node.contains(document.activeElement)) $("needs-title").focus();
    entry.node.remove();
    cards.delete(id);
    announced.delete(id);
  }
  pending.forEach(({ item, isApproval }, index) => {
    const old = cards.get(item.id);
    const key = JSON.stringify([language, feed.elder_name, isApproval || feed.sharing_on, item]);
    let node = old?.node;
    if (old?.key !== key) {
      node = isApproval ? approvalCard(item) : questionCard(item, old?.node.querySelector("textarea")?.value);
      old?.node.replaceWith(node);
      cards.set(item.id, { key, node });
    }
    if (list.children[index] !== node) list.insertBefore(node, list.children[index] ?? null);
    if (!announced.has(item.id)) {
      announced.add(item.id);
      navigator.vibrate?.([200, 100, 200]);
    }
  });
  const count = t("requestCount", { count: pending.length.toLocaleString(locale) });
  if ($("request-count").textContent !== count) $("request-count").textContent = count;
  $("no-requests").hidden = pending.length > 0;
  document.title = pending.length ? t("pendingTitle", { count: pending.length.toLocaleString(locale) }) : t("brand");
}

/** Draws the weekly numbers and the list of stopped payments and removed extras. */
function drawHistory() {
  const summary = feed.summary;
  $("sum-blocked").textContent = summary.scams_blocked.toLocaleString(locale);
  $("sum-saved").textContent = currency(summary.money_saved);
  const history = [];
  for (const event of feed.events) {
    if (event.kind === "payment_blocked" || event.icon === "blocked") {
      history.push({ at: event.at, text: event.amount
        ? t("paymentStoppedAmount", { amount: currency(event.amount) }) : t("paymentStopped") });
    }
    if (event.kind === "addon_removed" || event.icon === "saved") {
      history.push({ at: event.at, text: t("extraRemoved", { amount: currency(event.amount_saved) }) });
    }
    const safetyLabel = {
      blocked_site_opened: "safetyBlocked",
      site_reported: "safetyReported",
      limit_reached: "safetyReached",
      safety_accepted: "safetyAccepted",
    }[event.kind];
    if (safetyLabel) history.push({
      at: event.at, text: t(safetyLabel, { site: event.site, amount: currency(event.amount) }),
    });
  }
  for (const item of feed.decisions ?? []) {
    const key = (item.kind === "site" ? "site" : "payment") + (item.status === "approved" ? "Approved" : "Blocked");
    history.push({ at: item.decided_at, text: t(key, { site: item.site, name: item.decided_by || t("someone") }) });
  }
  history.sort((a, b) => b.at - a.at);
  $("events").replaceChildren(...history.slice(0, 8).map(({ at, text }) => {
    const row = element("li", "event");
    row.append(element("span", "", text), timeNode(at));
    return row;
  }));
  $("empty").hidden = history.length > 0;
}

// "What Nudi stopped": Ajji's own list from her browser. One short line each; tap for the reasons.
// Red = Nudi stopped it or it was a scam website; amber = she went ahead after a warning.
const openStopped = new Set(); // keep tapped items open when the feed refreshes

/** One sentence for an entry of "What Nudi stopped". */
function stoppedLine(item) {
  const amount = item.amount ? " " + t("stoppedAmount", { amount: item.amount }) : "";
  const text = {
    scam_site: t("stoppedScam"),
    stopped: t("stoppedPayment") + amount,
    family_no: t("stoppedFamily") + amount,
    paid_anyway: t("stoppedPaid") + amount,
  }[item.what];
  return text + " · " + item.site;
}

/** Draws the "What Nudi stopped" list. */
function drawStopped() {
  const items = [...(feed.stopped ?? [])].sort((a, b) => b.at - a.at);
  $("stopped").replaceChildren(...items.map((item) => {
    const key = item.at + item.site;
    const row = element("li", "stopped-item " + (item.what === "paid_anyway" ? "caution" : "danger"));
    const details = element("details");
    details.open = openStopped.has(key);
    details.ontoggle = () => (details.open ? openStopped.add(key) : openStopped.delete(key));
    const summary = element("summary");
    summary.append(element("span", "", stoppedLine(item)), timeNode(Math.round(item.at / 1000)));
    const why = element("ul", "stopped-reasons");
    for (const reason of item.reasons.length ? item.reasons : [t("stoppedNoReason")]) why.append(element("li", "", reason));
    details.append(summary, element("p", "detail", t("stoppedWhy")), why);
    row.append(details);
    return row;
  }));
  $("stopped-empty").hidden = items.length > 0;
}

/** Loads the AI weekly note when its section is open (only again when something changed). */
async function drawDigest() {
  if (!feed || !$("digest").open) return;
  const summary = feed.summary;
  const key = JSON.stringify([language, session?.familyId, summary, feed.events[0]?.id]);
  if (key === digestKey) return;
  digestKey = key;
  const count = (n) => n.toLocaleString(locale);
  $("digest-text").textContent = t("digest", {
    tasks: count(summary.tasks_done), stopped: count(summary.scams_blocked), amount: currency(summary.money_saved),
  });
  if (language !== "en") return;
  const current = session;
  try {
    const result = await api("/family/" + current.familyId + "/digest", undefined, current);
    if (!result.ok) return;
    const { digest } = await result.json();
    if (session === current && digestKey === key) $("digest-text").textContent = digest;
  } catch { /* Keep the note built from the numbers. */ }
}

/** Draws the whole dashboard from the latest feed. */
function drawFeed() {
  const sharing = $("sharing");
  sharing.classList.toggle("paused", !feed.sharing_on);
  sharing.textContent = t(feed.sharing_on ? "sharing" : "paused", { name: feed.elder_name });
  $("helpers").textContent = t("helpers", { names: feed.helpers.join(", ") });
  if ($("phone").value === lastPhone && document.activeElement !== $("phone")) {
    $("phone").value = feed.call_number ?? "";
  }
  lastPhone = feed.call_number ?? "";
  drawRequests();
  drawHistory();
  drawStopped();
  void drawDigest();
}

/** Fetches the feed (every 3 seconds) and redraws only when something changed. */
async function refresh() {
  const current = session;
  if (!current || refreshing) return;
  refreshing = true;
  try {
    const response = await api("/family/" + current.familyId + "/feed", undefined, current);
    if (response.status === 403) {
      // Joined, but the elder has not tapped Allow yet.
      const waiting = await api("/family/me", undefined, current);
      if (!waiting.ok) throw new Error();
      const me = await waiting.json();
      if (current !== session) return;
      $("wait-title").textContent = t("waiting", { name: me.elder_name });
      show("wait-screen");
      return;
    }
    if (!response.ok) throw new Error();
    const result = await response.json();
    if (current !== session) return;
    feed = result;
    const signature = JSON.stringify(result);
    if (signature !== lastFeed) {
      lastFeed = signature;
      drawFeed();
    }
    if ($("action-feedback").textContent === t("updateError") && !$("action-feedback").classList.contains("error")) {
      $("action-feedback").textContent = "";
    }
    show("feed-screen");
    void notifications.prepare(current);
    void safetyPanel.refresh();
  } catch {
    if (current !== session) return;
    const status = activeScreen === "feed-screen" ? $("action-feedback") : $("wait-title");
    if (!status.textContent || activeScreen === "wait-screen") status.textContent = t("updateError");
  } finally {
    refreshing = false;
  }
}

$("join-form").onsubmit = async (event) => {
  event.preventDefault();
  const submit = event.submitter;
  if (submit) submit.disabled = true;
  $("join-error").textContent = "";
  try {
    const result = await api("/family/join", { invite: pendingInvite, name: $("name").value.trim() }, null);
    if (!result.ok) {
      $("join-error").textContent = t(result.status < 500 ? "badInvite" : "updateError");
      return;
    }
    const joined = await result.json();
    pendingInvite = null;
    session = { familyId: joined.family_id, token: joined.helper_token };
    save(SESSION_KEY, session);
    $("wait-title").textContent = t("waiting", { name: joined.elder_name });
    show("wait-screen", true);
    void refresh();
  } catch {
    $("join-error").textContent = t("updateError");
  } finally {
    if (submit) submit.disabled = false;
  }
};

$("phone-form").onsubmit = async (event) => {
  event.preventDefault();
  const field = $("phone");
  const feedback = $("phone-feedback");
  const number = field.value.trim().replace(/[\s()-]/g, "");
  if (number && !/^\+[1-9][0-9]{7,14}$/.test(number)) {
    feedback.textContent = t("phoneInvalid");
    field.focus();
    return;
  }
  const submit = event.submitter;
  if (submit) submit.disabled = true;
  feedback.textContent = t("checking");
  const current = session;
  try {
    const result = await api("/family/call-number", { number: number || null }, current);
    if (current !== session) return;
    if (!result.ok) throw new Error();
    lastPhone = number;
    field.value = number;
    feedback.textContent = t("phoneSaved");
    void refresh();
  } catch {
    if (current === session) feedback.textContent = t("updateError");
  } finally {
    if (submit) submit.disabled = false;
  }
};

$("language").value = load(LANGUAGE_KEY) || "en";
setLanguage($("language").value);
$("language").onchange = (event) => {
  setLanguage(event.target.value);
  notifications.draw();
  save(LANGUAGE_KEY, language);
  safetyPanel.languageChanged();
  if (feed) drawFeed();
  else if (session) void refresh();
};
$("digest").ontoggle = drawDigest;
$("unlink").onclick = () => {
  void notifications.disconnect(session).catch(() => {});
  disconnect();
};
$("cancel-join").onclick = () => disconnect();

// The invite (or, in demo mode, a ready helper token) arrives after the #, so it never
// reaches server logs. Read it once, then take it out of the address bar and history.
const link = new URLSearchParams(location.hash.slice(1));
if (link.has("join") || link.has("helper")) history.replaceState(null, "", location.pathname + location.search);
if (link.has("helper")) {
  const token = link.get("helper");
  session = { familyId: token.split(".")[0], token };
  save(SESSION_KEY, session);
} else if (link.has("join")) {
  pendingInvite = link.get("join");
  session = null; // a new invite replaces any old connection on this phone
  save(SESSION_KEY, null);
}

if (session) {
  $("wait-title").textContent = t("checking");
  show("wait-screen");
  void refresh();
} else if (pendingInvite) {
  show("join-screen", true);
} else {
  show("start-screen");
}
setInterval(refresh, POLL_MS);
