// Manage family safety suggestions from the helper dashboard.

import { locale, t } from "./i18n.js";

export function dashboardSafety(section, api) {
  const find = (id) => section.querySelector("#" + id);
  const status = find("safety-feedback");
  const list = find("safety-blocks");
  const domain = find("safety-domain");
  const amount = find("safety-amount");
  let session;
  let state;
  let busy = false;
  let revision = 0;

  const format = (value) => new Intl.NumberFormat(locale, { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value);
  const empty = () => ({ blocked_sites: [], spending_limit: null });

  function draw() {
    if (!state) return;
    const limit = state.spending_limit;
    find("safety-limit-current").textContent = limit
      ? t(limit.status === "active" ? "limitOn" : "limitWaiting", { amount: format(limit.amount) })
      : t("limitNone");
    find("safety-limit-active").textContent = limit?.status === "suggested" && state.active_limit !== null
      ? t("limitOn", { amount: format(state.active_limit) }) : "";
    find("safety-remove-limit").hidden = !limit;
    const rows = state.blocked_sites.map((block) => {
      const row = document.createElement("li");
      const label = document.createElement("span");
      label.textContent = t(block.status === "active" ? "blockOn" : "blockWaiting", { site: block.site });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "btn secondary";
      remove.textContent = t("removeBlock");
      remove.setAttribute("aria-label", t("removeBlockName", { site: block.site }));
      remove.onclick = async () => {
        if (await change("/block/" + encodeURIComponent(block.site), undefined, "DELETE")) domain.focus();
      };
      row.append(label, remove);
      return row;
    });
    list.replaceChildren(...rows);
  }

  async function change(path, body, method = "POST") {
    const current = session;
    if (!current || busy) return false;
    const action = ++revision;
    busy = true;
    section.querySelector("fieldset").disabled = true;
    status.textContent = t("checking");
    try {
      const response = await api("/family/safety" + path, body, current, method);
      if (session !== current || action !== revision) return false;
      if (!response.ok) {
        status.textContent = t(response.status === 422 ? "safetyInvalid" : "updateError");
        return false;
      }
      const result = await response.json();
      if (session !== current || action !== revision) return false;
      state = result;
      draw();
      status.textContent = t("safetySaved");
      return true;
    } catch {
      if (session === current) status.textContent = t("updateError");
      return false;
    } finally {
      busy = false;
      section.querySelector("fieldset").disabled = !session;
    }
  }

  async function refresh(current) {
    if (current !== session) {
      session = current;
      state = current ? empty() : null;
      revision += 1;
      if (!current) section.open = false;
    }
    if (!current || !section.open || busy) return;
    const turn = ++revision;
    try {
      const response = await api("/family/safety", undefined, current);
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (turn === revision && current === session && JSON.stringify(state) !== JSON.stringify(result)) {
        state = result;
        draw();
      }
    } catch {
      if (turn === revision) status.textContent = t("updateError");
    }
  }

  section.ontoggle = () => void refresh(session);
  find("safety-block-form").onsubmit = async (event) => {
    event.preventDefault();
    if (await change("/block", { site: domain.value.trim() })) domain.value = "";
  };
  find("safety-limit-form").onsubmit = async (event) => {
    event.preventDefault();
    if (!amount.reportValidity()) return;
    if (await change("/limit", { amount: amount.valueAsNumber })) amount.value = "";
  };
  find("safety-remove-limit").onclick = async () => {
    if (await change("/limit", { amount: null })) amount.focus();
  };
  return { refresh, draw };
}
