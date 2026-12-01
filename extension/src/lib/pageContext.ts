// Where a button or link sits on the page, so two links with the same words
// ("Bangalore Region" under two different headings) can be told apart.
//   sectionOf()  the heading or menu title above it, e.g. "e-Status › Amendment Requests Status"
//   nearbyText() a little of the visible text around it
// Both are run through the privacy filter, and never include what was typed.

import { redactText } from "./sanitize";

export const MAX_SECTION_LENGTH = 200;
export const MAX_NEARBY_LENGTH = 300;
const MAX_TITLE_LENGTH = 100; // longer than this is a paragraph, not a title
const MAX_SECTION_LEVELS = 2; // "Menu › Submenu" is enough to tell links apart
const MAX_NEARBY_LEVELS = 4; // how far up we look for a block with some text

// Things we never read text from:
//   - anything the user can type into (privacy)
//   - code and Nudi's own parts
//   - adverts: an ad saying "You won a prize!" does not make the BILL page a scam
export const SKIP_IN_TEXT = [
  "input", "textarea", "select", "[contenteditable]", "script", "style", "noscript",
  "#nudi-root", "#nudi-confirm", "#nudi-spotlight",
  ".ad", ".ads", ".advert", "[class*='advert']", "[class*='sponsor']", "[id^='ad-']", "[id*='google_ads']",
  "ins.adsbygoogle", "iframe", "[aria-label*='advert' i]",
].join(", ");

// Real headings.
const HEADINGS = "h1, h2, h3, h4, h5, h6, [role=heading]";
// Things that act as a title for what comes after them: headings, form and
// table titles, and the toggle of a folding menu (common on government sites).
const TITLES = [
  HEADINGS, "legend", "caption", "summary", "dt",
  "[aria-expanded]", "[data-toggle=collapse]", "[data-bs-toggle=collapse]",
].join(", ");

/** Text of a node without typed values, code or adverts, on one line. */
export function safeText(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll(SKIP_IN_TEXT).forEach((child) => child.remove());
  return (copy.textContent || "").replace(/\s+/g, " ").trim();
}

// The toggle of a folding menu. Menus nest, so for these we also look one level up.
const MENU_TOGGLES = "summary, [aria-expanded], [data-toggle=collapse], [data-bs-toggle=collapse]";

interface Title {
  text: string;
  isMenu: boolean;
}

/** The title of a node, if it is (or holds) a short title. */
function titleOf(node: Element): Title | null {
  const title = node.matches(TITLES) ? node : Array.from(node.querySelectorAll(HEADINGS)).pop();
  if (!title) return null;
  const text = safeText(title);
  return text && text.length <= MAX_TITLE_LENGTH ? { text, isMenu: title.matches(MENU_TOGGLES) } : null;
}

/** The nearest title just before this node, among its earlier siblings. */
function titleBefore(node: Element): Title | null {
  for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
    const title = titleOf(sibling);
    if (title) return title;
  }
  return null;
}

/** Titles that name a whole block: <fieldset><legend>, <table><caption>, aria-labelledby. */
function ownTitle(node: Element): Title | null {
  const named = node.getAttribute("aria-labelledby");
  if (named) {
    const text = named.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    const clean = text.replace(/\s+/g, " ").trim().slice(0, MAX_TITLE_LENGTH);
    return clean ? { text: clean, isMenu: false } : null;
  }
  const child = node.querySelector(":scope > legend, :scope > caption, :scope > summary");
  return child ? titleOf(child) : null;
}

/** The last real heading before this element anywhere on the page (or ""). */
function headingBefore(element: Element, headings: Element[]): string {
  let found = "";
  for (const heading of headings) {
    if (heading.contains(element)) continue;
    // Stop at the first heading that comes after the element.
    if (element.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING) break;
    const title = titleOf(heading);
    if (title) found = title.text;
  }
  return found;
}

/**
 * The heading or menu title above an element, for example "Contact us", or for
 * a link inside a folding menu, "e-Status › Amendment Requests Status".
 * "" if there is none.
 * `headings` is document.querySelectorAll(HEADINGS), read once per page.
 */
export function sectionOf(element: HTMLElement, label: string, headings: Element[]): string {
  const titles: string[] = [];
  // Walk up from the element; at each level, look for a title just before it.
  // Stop at the first real heading: headings side by side (footer columns) are
  // not inside each other. Menus are, so for a menu title we keep going once.
  for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
    const title = (node === element ? null : ownTitle(node)) ?? titleBefore(node);
    if (!title || title.text === label || titles.includes(title.text)) continue;
    titles.unshift(title.text);
    if (!title.isMenu || titles.length >= MAX_SECTION_LEVELS) break;
  }
  // No title close by: use the last heading earlier on the page.
  if (titles.length === 0) {
    const text = headingBefore(element, headings);
    if (text && text !== label) titles.push(text);
  }
  return redactText(titles.join(" › ")).slice(0, MAX_SECTION_LENGTH);
}

/** Read the page's real headings once (sectionOf needs them, in page order). */
export function pageHeadings(): Element[] {
  return Array.from(document.querySelectorAll(HEADINGS));
}

/**
 * A little of the visible text around an element: the smallest block above it
 * that says more than the element's own words. Centred on the element if long.
 */
export function nearbyText(element: HTMLElement, label: string): string {
  let text = "";
  let node: Element | null = element.parentElement;
  for (let level = 0; node && node !== document.body && level < MAX_NEARBY_LEVELS; level++) {
    text = safeText(node);
    if (text.length >= label.length + 20) break; // says something more than the label
    node = node.parentElement;
  }
  // Redact FIRST, then cut, so the result always fits the backend's limit.
  text = redactText(text);
  if (text === label) return "";
  if (text.length <= MAX_NEARBY_LENGTH) return text;
  const at = Math.max(0, text.indexOf(label));
  const start = Math.floor(Math.max(0, Math.min(at - (MAX_NEARBY_LENGTH - label.length) / 2, text.length - MAX_NEARBY_LENGTH)));
  let part = text.slice(start, start + MAX_NEARBY_LENGTH);
  // Whole words only: drop a word cut in half at either end.
  if (start > 0) part = part.replace(/^\S*\s/, "");
  if (start + MAX_NEARBY_LENGTH < text.length) part = part.replace(/\s\S*$/, "");
  return part.trim();
}
