// Where a button or link sits on the page, so two links with the same words
// ("Bangalore Region" under two different headings) can be told apart.
//   sectionOf()  the heading or menu title above it, e.g. "e-Status › Amendment Requests Status"
//   nearbyText() a little of the visible text around it
// Both go through the privacy filter, and never include what was typed.

import { toggleFor } from "./menus";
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
  "#nudi-root", "#nudi-confirm", "#nudi-spotlight", "#nudi-safety-cover", "#nudi-site-report",
  ".ad", ".ads", ".advert", "[class*='advert']", "[class*='sponsor']", "[id^='ad-']", "[id*='google_ads']",
  "ins.adsbygoogle", "iframe", "[aria-label*='advert' i]",
].join(", ");

const HEADINGS = "h1, h2, h3, h4, h5, h6, [role=heading]";
// A legend or caption names only its own form or table, so it counts only as
// a direct sibling, never from inside an earlier table.
const BLOCK_TITLES = `${HEADINGS}, legend, caption`;

/** Text of a node without typed values, code or adverts, on one line. */
export function safeText(node: Element): string {
  const copy = node.cloneNode(true) as Element;
  copy.querySelectorAll(SKIP_IN_TEXT).forEach((child) => child.remove());
  return (copy.textContent || "").replace(/\s+/g, " ").trim();
}

/** The nearest title just before this node: a heading, or the title of its menu. */
function titleBefore(node: Element): { text: string; isMenu: boolean } | null {
  const toggle = toggleFor(node);
  for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
    if (!sibling.checkVisibility() && node.checkVisibility()) continue; // e.g. a heading in a hidden tab
    const isMenu = sibling === toggle || sibling.matches("summary");
    const title = isMenu || sibling.matches(BLOCK_TITLES) ? sibling : Array.from(sibling.querySelectorAll(HEADINGS)).pop();
    const text = title ? safeText(title) : "";
    if (text && text.length <= MAX_TITLE_LENGTH) return { text, isMenu };
  }
  return null;
}

/**
 * The heading or menu title above an element, e.g. "Contact us", or for a link
 * in folding menus, "e-Status › Amendment Requests Status". We walk up from the
 * element; menus sit inside each other, so for a menu title we go up once more.
 */
export function sectionOf(element: HTMLElement, label: string): string {
  const titles: string[] = [];
  for (let node: Element | null = element; node && node !== document.body; node = node.parentElement) {
    const title = titleBefore(node);
    if (!title || title.text === label || titles.includes(title.text)) continue;
    if (titles.length > 0 && !title.isMenu) break; // above a menu, only an outer menu counts
    titles.unshift(title.text);
    if (!title.isMenu || titles.length === 2) break;
  }
  return redactText(titles.join(" › ")).slice(0, MAX_SECTION_LENGTH);
}

/** A little text around an element: the nearest block above it that says more than its label. */
export function nearbyText(element: HTMLElement, label: string): string {
  if (element.parentElement?.closest(SKIP_IN_TEXT)) return ""; // inside a typing area or an advert
  let text = "";
  let node = element.parentElement;
  for (let level = 0; node && node !== document.body && level < 4; level++) {
    text = safeText(node);
    if (text.length >= label.length + 20) break;
    node = node.parentElement;
  }
  // Redact FIRST, then cut, so the result always fits the backend's limit.
  text = redactText(text);
  if (text === label) return "";
  if (text.length <= MAX_NEARBY_LENGTH) return text;
  return around(text, label);
}

/** About 300 characters of text around the label, in whole words ("" if the label isn't in it). */
function around(text: string, label: string): string {
  const at = text.toLowerCase().indexOf(label.toLowerCase()); // lower case: pages may show it in capitals
  if (at < 0) return ""; // e.g. an icon button named only by aria-label
  const start = Math.max(0, Math.min(at - 100, text.length - MAX_NEARBY_LENGTH));
  let part = text.slice(start, start + MAX_NEARBY_LENGTH);
  if (start > 0) part = part.replace(/^\S*\s/, ""); // drop a word cut in half
  if (start + MAX_NEARBY_LENGTH < text.length) part = part.replace(/\s\S*$/, "");
  return part.trim();
}
