// Reads the current page into a small, safe summary (PageSnapshot).
// Each button, link and safe form field gets a "data-nudi-id" attribute so we
// can find and click it again later from the Action View.

import type { PageElement, PageSnapshot } from "../types";
import { BACKEND_URL } from "../config";
import { isPrivateField, redactText } from "./sanitize";
import { SKIP_IN_TEXT, nearbyText, sectionOf } from "./pageContext";
import { closedMenusAround } from "./menus";

const MAX_ELEMENTS = 150;
const MAX_ASK_MATCHES = 40;
const MAX_LABEL_LENGTH = 200;
const MAX_TEXT_LENGTH = 15000; // long pages (e.g. a "Contact us" at the bottom); the AI sees only the parts it needs
const STOP_WORDS = new Set(["the", "and", "for", "where", "this", "page", "can", "find"]);
// Common words typed in Kannada or Hindi, matched to the page's English labels when offline.
const LOCAL_WORDS: [RegExp, string][] = [
  [/ಕಂಪನಿ|कंपनी|कम्पनी/gu, "company"],
  [/ಪಾಲಿಸಿ|ನೀತಿ|पॉलिसी|नीति/gu, "policy"],
];

const controlIds = new WeakMap<HTMLElement, string>();
let nextControlId = 0;

/** True if the user can actually see the element. */
export function isVisible(element: HTMLElement): boolean {
  const box = element.getBoundingClientRect();
  return box.width > 0 && box.height > 0 && getComputedStyle(element).visibility !== "hidden";
}

/** The words a person reads on a button or link. Also used by the payment guard. */
export function visibleLabel(element: HTMLElement): string {
  const text =
    element.innerText ||
    (element as HTMLInputElement).value ||
    element.getAttribute("aria-label") ||
    element.getAttribute("title") ||
    // Icon-only buttons: the picture's description, or the icon's title.
    element.querySelector("img[alt]")?.getAttribute("alt") ||
    element.querySelector("svg title")?.textContent ||
    (element as HTMLInputElement).alt ||
    "";
  return text.replace(/\s+/g, " ").trim();
}

/** Hint text for a form field (NEVER the value the user typed). */
function fieldHint(element: HTMLElement): string {
  const field = element as HTMLInputElement;
  // The <label> tags joined to this field, and any element it names with aria-labelledby.
  const labels = Array.from(field.labels ?? []).map((label) => label.innerText).join(" ");
  const labelledBy = (element.getAttribute("aria-labelledby") ?? "")
    .split(/\s+/)
    .map((id) => (id ? document.getElementById(id)?.innerText ?? "" : ""))
    .join(" ");
  // Many sites show the name as plain text next to the box (no <label>).
  // innerText never includes what was typed into a box, so this stays private.
  const nearby = element.parentElement?.innerText ?? "";
  const byType = FIELD_TYPE_NAMES[element.getAttribute("autocomplete") ?? ""] ?? FIELD_TYPE_NAMES[field.type] ?? "";

  const candidates = [
    element.getAttribute("aria-label"),
    labelledBy,
    labels,
    element.getAttribute("placeholder"),
    nearby.length <= 40 ? nearby : "",
    byType,
    element.getAttribute("name"),
  ];
  return (candidates.map((text) => (text ?? "").replace(/\s+/g, " ").trim()).find((text) => text) ?? "").slice(0, 200);
}

// Plain names for common kinds of boxes, from their "autocomplete" or "type".
const FIELD_TYPE_NAMES: Record<string, string> = {
  tel: "Phone number",
  "tel-national": "Phone number",
  email: "Email",
  username: "Username",
  name: "Name",
  "postal-code": "PIN code",
  "address-line1": "Address",
  search: "Search",
};

/** True for things you type into or choose from (not submit buttons). */
export function isFormField(element: HTMLElement): boolean {
  if (element.tagName === "SELECT" || element.tagName === "TEXTAREA") return true;
  if (element.tagName !== "INPUT") return false;
  return !["submit", "button", "image", "reset"].includes((element as HTMLInputElement).type);
}

/** Which kind of element this is for the backend: link, select, input or button. */
function kindOf(element: HTMLElement): PageElement["kind"] {
  if (element.tagName === "A") return "link";
  if (element.tagName === "SELECT") return "select";
  if (isFormField(element)) return "input";
  return "button";
}

/**
 * The visible page text, WITHOUT anything the user typed and without adverts.
 * We copy the page and delete those parts from the copy before reading it.
 */
function safePageText(): string {
  const copy = document.body.cloneNode(true) as HTMLElement;
  copy.querySelectorAll(SKIP_IN_TEXT).forEach((node) => node.remove());
  const text = (copy.textContent || "").replace(/\s+/g, " ");
  return redactText(text).slice(0, MAX_TEXT_LENGTH);
}

interface Found {
  node: HTMLElement;
  kind: PageElement["kind"];
  label: string;
  hidden: boolean; // inside a closed folding menu
}

/** One button, link or safe form field, or null if Nudi should leave it out. */
function readControl(node: HTMLElement): Found | null {
  if (node.isContentEditable) return null;
  // Hidden things are skipped (also <input type="hidden">), except links and
  // buttons inside a closed folding menu: "Show me" can open the menu.
  const hidden = !isVisible(node);
  if (hidden && !(node.matches("a, button") && closedMenusAround(node).length > 0)) return null;

  const kind = kindOf(node);
  // Private fields are skipped completely: not even their label leaves the browser.
  if ((kind === "input" || kind === "select") && isPrivateField(node)) return null;

  // For form fields we only send the hint text, never what the user typed.
  const rawLabel = kind === "input" || kind === "select" ? fieldHint(node) : visibleLabel(node);
  // Redact FIRST, then cut to length, so the label always fits the backend's limit.
  const label = redactText(rawLabel).slice(0, MAX_LABEL_LENGTH);
  return label ? { node, kind, label, hidden } : null;
}

/** The meaningful words in a question (Kannada/Hindi words also add their English page words). */
function searchWords(text: string): Set<string> {
  const expanded = LOCAL_WORDS.reduce((words, [pattern, english]) => words.replace(pattern, `$& ${english} `), text.toLowerCase());
  return new Set((expanded.match(/[\p{L}\p{M}\p{N}]+/gu) ?? [])
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))
    .map((word) => word.replace(/(?:policies|policy)$/u, "policy")));
}

/**
 * Reads the page safely: its buttons, links and safe form fields (never private ones),
 * plus the visible text with private numbers hidden. With a question, the text that matches it comes first.
 */
export function readPage(question = "", previousQuestion = ""): PageSnapshot {
  // Clear page-provided ids and restore our own stable ids for the controls we read.
  document.querySelectorAll("[data-nudi-id]").forEach((node) => node.removeAttribute("data-nudi-id"));

  const selector = "button, a[href], input, select, textarea, [role=button]";
  const found = Array.from(document.querySelectorAll<HTMLElement>(selector))
    .map(readControl)
    .filter((item): item is Found => item !== null);
  // Visible ones get the places first, then links in closed menus; page order is kept.
  const ordered = [...found.filter((item) => !item.hidden), ...found.filter((item) => item.hidden)];
  const words = searchWords(question);
  const earlierWords = searchWords(previousQuestion);
  const ranked = words.size ? ordered.map((item) => {
    const section = sectionOf(item.node, item.label);
    const nearby = nearbyText(item.node, item.label);
    const labelWords = searchWords(item.label);
    const sectionWords = searchWords(section);
    const nearbyWords = searchWords(nearby);
    const weight = (word: string) => Number(labelWords.has(word)) * 5
      + Number(sectionWords.has(word)) * 3 + Number(nearbyWords.has(word));
    const score = [...words].reduce((total, word) => total + weight(word), 0);
    const context = [...earlierWords].reduce((total, word) => total + weight(word), 0);
    return { item, score, context };
  }).sort((a, b) => b.score - a.score || b.context - a.context) : [];
  const matches = ranked.filter(({ score, context }) => score > 0 || context > 0);
  const selected = matches.length
    ? matches.slice(0, MAX_ASK_MATCHES).map(({ item }) => item)
    : ordered.slice(0, MAX_ELEMENTS);
  const kept = new Set(selected);

  for (const { node } of found) {
    const id = controlIds.get(node) ?? `n${nextControlId++}`;
    controlIds.set(node, id);
    node.dataset.nudiId = id;
  }
  const elements: PageElement[] = (matches.length ? selected : found.filter((item) => kept.has(item)))
    .map(({ node, kind, label }) => {
      // Where it sits and the words around it, so same-named links can be told apart.
      return { id: node.dataset.nudiId!, kind, label, section: sectionOf(node, label), nearby: nearbyText(node, label) };
    });

  return {
    // Only origin + path: query strings and #fragments can hold login tokens.
    url: location.origin + location.pathname,
    title: redactText(document.title),
    text: safePageText(),
    elements,
  };
}

/** True if the page asks for a password (a login form). */
export function pageHasLogin(): boolean {
  return document.querySelector("input[type=password]") !== null;
}

/**
 * Demo pages run on localhost, which cannot be looked up on the internet.
 * They pretend to be a real website with two tags:
 *   <meta name="nudi-demo-domain" content="bescom-bill-pay-offer.co">
 *   <meta name="nudi-demo-domain-age-days" content="9">
 * We ONLY read these on localhost or on the Nudi backend's own demo pages
 * (for the AWS demo). A real website could otherwise use them to pretend to
 * be a trusted bank. The backend checks this again.
 */
export function readDemoDomain(): { domain: string | null; ageDays: number | null } {
  const demoHosts = ["localhost", "127.0.0.1", "[::1]", new URL(BACKEND_URL).hostname];
  if (!demoHosts.includes(location.hostname)) return { domain: null, ageDays: null };
  const domain = document.querySelector<HTMLMetaElement>('meta[name="nudi-demo-domain"]')?.content || null;
  const age = document.querySelector<HTMLMetaElement>('meta[name="nudi-demo-domain-age-days"]')?.content;
  return { domain, ageDays: age ? Number(age) : null };
}

/** The label Nudi would give this element now, or "" if it would leave it out. */
export function labelOf(node: HTMLElement): string {
  return readControl(node)?.label ?? "";
}

/** Find an element again by the id we gave it in readPage(). */
export function findElement(nudiId: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(`[data-nudi-id="${CSS.escape(nudiId)}"]`);
}
