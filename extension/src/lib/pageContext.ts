// Where a button or link sits on the page, so two links with the same words
// ("Bangalore Region" under two different headings) can be told apart.
//   sectionOf()  the heading or menu title above it, e.g. "e-Status › Amendment Requests Status"
//   nearbyText() a little of the visible text around it
// Both go through the privacy filter, and never include what was typed.

import { redactText } from "./sanitize";

const MAX_SECTION_LENGTH = 200;
const MAX_NEARBY_LENGTH = 300;
const MAX_TITLE_LENGTH = 100; // longer than this is a paragraph, not a title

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

const HEADINGS = "h1, h2, h3, h4, h5, h6, [role=heading], legend, caption";
// The title you click to open a folding menu (common on government sites).
const MENU_TITLES = "summary, [aria-expanded], [data-toggle=collapse], [data-bs-toggle=collapse]";

/** Text of a node without typed values, code or adverts, on one line. */
export function safeText(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll(SKIP_IN_TEXT).forEach((child) => child.remove());
  return (copy.textContent || "").replace(/\s+/g, " ").trim();
}

/** The nearest heading or menu title among the earlier siblings of this node. */
function titleBefore(node: Element): { text: string; isMenu: boolean } | null {
  for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
    const isMenu = sibling.matches(MENU_TITLES);
    // The sibling itself, or the last heading inside it.
    const title = isMenu || sibling.matches(HEADINGS) ? sibling : Array.from(sibling.querySelectorAll(HEADINGS)).pop();
    const text = title ? safeText(title) : "";
    if (text && text.length <= MAX_TITLE_LENGTH) return { text, isMenu };
  }
  return null;
}

/**
 * The heading or menu title above an element, for example "Contact us", or for
 * a link inside folding menus, "e-Status › Amendment Requests Status".
 * We walk up from the element, looking for a title just before it at each level.
 * Menus sit inside each other, so for a menu title we go up one more level.
 */
export function sectionOf(element: HTMLElement, label: string): string {
  const titles: string[] = [];
  for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
    const title = titleBefore(node);
    if (!title || title.text === label || titles.includes(title.text)) continue;
    titles.unshift(title.text);
    if (!title.isMenu || titles.length === 2) break;
  }
  return redactText(titles.join(" › ")).slice(0, MAX_SECTION_LENGTH);
}

/**
 * A little of the visible text around an element: the text of the nearest
 * block above it that says more than the element's own words.
 */
export function nearbyText(element: HTMLElement, label: string): string {
  let text = "";
  let node = element.parentElement;
  for (let level = 0; node && node !== document.body && level < 4; level++) {
    text = safeText(node);
    if (text.length >= label.length + 20) break; // says something more than the label
    node = node.parentElement;
  }
  // Redact FIRST, then cut, so the result always fits the backend's limit.
  text = redactText(text);
  if (text === label) return "";
  if (text.length <= MAX_NEARBY_LENGTH) return text;
  // Too long: keep the part around the element, in whole words.
  const start = Math.max(0, Math.min(text.indexOf(label) - 100, text.length - MAX_NEARBY_LENGTH));
  let part = text.slice(start, start + MAX_NEARBY_LENGTH);
  if (start > 0) part = part.replace(/^\S*\s/, ""); // drop a word cut in half at the start
  if (start + MAX_NEARBY_LENGTH < text.length) part = part.replace(/\s\S*$/, ""); // ...and at the end
  return part.trim();
}
