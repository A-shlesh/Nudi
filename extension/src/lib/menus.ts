// Folding menus: lists that open when you click their title (common on
// government sites, e.g. Ahara's "e-Status ▸ Amendment Requests Status").
// Links inside a closed menu are hidden, but Nudi should still know about them,
// and "Show me" should open the menu before pointing at the link.

// A closed folding menu: Bootstrap's "collapse" (open = "show", or "in" in
// older Bootstrap), or a <details> box that is not open.
const CLOSED_MENU = ".collapse:not(.show):not(.in), details:not([open])";

/** True if the element is hidden only because a menu around it is closed. */
export function isInClosedMenu(element: Element): boolean {
  return element.closest(CLOSED_MENU) !== null;
}

/** The title you click to open this menu (the link or button that points at it). */
function toggleFor(menu: Element): HTMLElement | null {
  if (menu.id) {
    const id = CSS.escape(menu.id);
    const toggle = document.querySelector<HTMLElement>(
      `[href="#${id}"], [data-target="#${id}"], [data-bs-target="#${id}"], [aria-controls="${id}"]`,
    );
    if (toggle) return toggle;
  }
  return menu.previousElementSibling as HTMLElement | null;
}

/**
 * Open every closed menu around the element, outermost first, like a person
 * would. Returns true if anything was opened (the page needs a moment to unfold).
 */
export function openMenusAround(element: Element): boolean {
  const menus: Element[] = [];
  for (let menu = element.closest(CLOSED_MENU); menu; menu = menu.parentElement?.closest(CLOSED_MENU) ?? null) {
    menus.unshift(menu); // outermost first
  }
  for (const menu of menus) {
    if (menu instanceof HTMLDetailsElement) menu.open = true;
    else toggleFor(menu)?.click();
  }
  return menus.length > 0;
}
