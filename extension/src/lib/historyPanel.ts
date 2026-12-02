// "What Nudi stopped": the side panel section that lists what Nudi blocked or
// warned about, WHY, and how risky it was, with a way to undo a mistake.
// Everything here comes from this computer only (see history.ts).

import { clearHistory, getHistory, getTrusted, untrustSite, type HistoryItem } from "./history";
import { t } from "./i18n";
import { buildFold } from "./panelParts";
import { buildSiteCheck } from "./siteCheck";
import { getSettings } from "./settings";
import { el } from "./ui";

const WHAT_TEXT = {
  scam_site: "history.scam", stopped: "history.stopped", family_no: "history.familyNo", paid_anyway: "history.paid",
} as const satisfies Record<HistoryItem["what"], Parameters<typeof t>[0]>;

/** "just now", "5 minutes ago", "2 hours ago" or a date, in the chosen language. */
function when(at: number): string {
  const minutes = Math.round((Date.now() - at) / 60000);
  if (minutes < 1) return t("history.now");
  if (minutes < 60) return t("history.minutes", { count: minutes });
  if (minutes < 24 * 60) return t("history.hours", { count: Math.round(minutes / 60) });
  return new Date(at).toLocaleDateString(getSettings().language);
}

/** onChange: something was trusted or un-trusted, so the page verdict should be redrawn. */
export function buildHistorySection(onChange: () => void): HTMLElement {
  const { fold, body } = buildFold(t("history.title"), false);
  fold.classList.add("history");

  async function draw(): Promise<void> {
    const [items, trusted] = await Promise.all([getHistory(), getTrusted()]);
    const summary = fold.querySelector("summary");
    if (summary) summary.firstChild!.textContent = t("history.count", { count: items.length });
    body.replaceChildren();

    if (items.length === 0) body.append(el("p", "muted", t("history.empty")));

    const list = el("ul", "history-list");
    const offered = new Set<string>(); // one "this website is fine" per website
    for (const item of items) {
      const row = el("li", `history-item ${item.risk}`);
      const top = el("div", "history-top");
      top.append(
        el("span", `risk-badge ${item.risk}`, t(item.risk === "danger" ? "history.high" : "history.some")),
        el("span", "history-when", when(item.at)),
      );
      row.append(top, el("div", "history-what", t(WHAT_TEXT[item.what])));
      row.append(el("div", "history-site", item.amount ? `${item.site} · ${item.amount}` : item.site));
      if (item.reasons.length) {
        const reasons = el("ul", "history-reasons");
        item.reasons.forEach((reason) => reasons.append(el("li", "", reason)));
        row.append(reasons);
      }
      // Undo a mistake: the newest entry for each website gets the button.
      if (trusted[item.site]) {
        const mark = trusted[item.site];
        row.append(el("p", "history-fine", t("history.trustedBy", { person: mark.by === "you" ? t("history.you") : mark.by })));
      } else if (!offered.has(item.site) && item.what !== "paid_anyway") {
        offered.add(item.site);
        row.append(buildSiteCheck(item.site, item.risk, null, () => { draw(); onChange(); }));
      }
      list.append(row);
    }
    body.append(list);

    // Websites marked as fine, with a way to take it back.
    const sites = Object.entries(trusted);
    if (sites.length) {
      body.append(el("h3", "history-heading", t("history.trusted")));
      const marked = el("ul", "history-list");
      for (const [site, mark] of sites) {
        const row = el("li", "history-item trusted");
        const stop = el("button", "link-btn", t("history.warnAgain"));
        stop.onclick = async () => {
          await untrustSite(site);
          draw();
          onChange();
        };
        const person = mark.by === "you" ? t("history.you") : mark.by;
        row.append(el("div", "history-site", site), el("div", "muted", t("history.trustedAt", { person, date: when(mark.at) })), stop);
        marked.append(row);
      }
      body.append(marked);
    }

    if (items.length) {
      const clear = el("button", "link-btn", t("history.clear"));
      clear.onclick = async () => {
        await clearHistory();
        draw();
      };
      body.append(clear);
    }
    body.append(el("p", "ai-note", t("history.private")));
  }

  draw();
  return fold;
}
