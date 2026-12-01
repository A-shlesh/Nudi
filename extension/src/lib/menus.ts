// Folding menus: lists that open when you click their title, like Ahara's
// "e-Status ▸ Amendment Requests Status". Links inside a closed menu are hidden,
// but Nudi should still know about them.

const MENUS = ".collapse, details";

/** True if this menu is closed right now (really hidden, not just named "collapse"). */
function isClosed(menu: Element): boolean {
  if (menu instanceof HTMLDetailsElement) return !menu.open;
  return getComputedStyle(menu).display === "none";
}

/** The closed menus around an element, outermost first. */
export function closedMenusAround(element: Element): Element[] {
  const menus: Element[] = [];
  for (let menu = element.parentElement?.closest(MENUS); menu; menu = menu.parentElement?.closest(MENUS)) {
    if (isClosed(menu)) menus.unshift(menu);
  }
  return menus;
}

/** The title you click to open this block, or null if there is no clear one. */
export function toggleFor(block: Element): HTMLElement | null {
  if (block instanceof HTMLDetailsElement) return block.querySelector(":scope > summary");
  if (!block.id) return null;
  const id = CSS.escape(block.id);
  const toggle = document.querySelector(
    `[data-toggle=collapse][href="#${id}"], [data-toggle=collapse][data-target="#${id}"], ` +
      `[data-bs-toggle=collapse][href="#${id}"], [data-bs-toggle=collapse][data-bs-target="#${id}"], ` +
      `[aria-expanded][aria-controls~="${id}"]`,
  );
  return toggle instanceof HTMLElement ? toggle : null; // SVG icons have no .click()
}
