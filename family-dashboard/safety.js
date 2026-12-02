// Suggest safety settings and show which ones the elder has accepted.

import { locale, t } from "./i18n.js";

const $ = (id) => document.getElementById(id);
const path = "/family/safety";

/** The family safety settings: suggest blocking a website, or set a spending limit for the elder to accept. */
export function setupSafetyPanel(api, getSession) {
  const panel = $("safety-settings");
  const controls = $("safety-controls");
  const feedback = $("safety-feedback");
  const site = $("safety-site");
  const amount = $("safety-amount");
  let settings = null;
  let reading = false;
  let saving = false;
  let revision = 0;

  function draw(value) {
    settings = value;
    controls.hidden = !settings;
    const blocks = $("safety-blocks");
    const limits = $("safety-limits");
    blocks.replaceChildren();
    limits.replaceChildren();
    if (!settings) return;

    for (const block of settings.blocked_sites) {
      const item = document.createElement("li");
      item.className = "stack";
      const label = document.createElement("span");
      label.textContent = t(block.status === "active" ? "safetyOn" : "safetyWaiting", { setting: block.site });
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "link";
      remove.textContent = t("safetyRemoveBlock", { site: block.site });
      remove.onclick = () => void save(path + "/block/" + encodeURIComponent(block.site), undefined, "DELETE");
      item.append(label, remove);
      blocks.append(item);
    }
    for (const limit of [settings.spending_limit, settings.suggested_limit]) {
      if (!limit) continue;
      const label = document.createElement("p");
      const setting = new Intl.NumberFormat(locale, {
        style: "currency", currency: "INR", maximumFractionDigits: 0,
      }).format(limit.amount);
      label.textContent = t(limit.status === "active" ? "safetyOn" : "safetyWaiting", { setting });
      limits.append(label);
    }
    $("safety-remove-limit").hidden = !settings.spending_limit && !settings.suggested_limit;
  }

  async function refresh() {
    const session = getSession();
    if (!panel.open || !session || reading || saving) return;
    const version = revision;
    reading = true;
    try {
      const response = await api(path, undefined, session);
      const value = response.ok ? await response.json() : null;
      if (session !== getSession() || version !== revision) return;
      if (value && JSON.stringify(value) !== JSON.stringify(settings)) draw(value);
      if (value && feedback.textContent === t("updateError")) feedback.textContent = "";
      if (!value && !settings) feedback.textContent = t("updateError");
    } catch {
      if (session === getSession() && !settings) feedback.textContent = t("updateError");
    } finally {
      reading = false;
    }
  }

  async function save(route, body, method) {
    const session = getSession();
    if (saving || !session) return false;
    saving = true;
    revision++;
    controls.inert = true;
    feedback.textContent = t("checking");
    try {
      const result = await api(route, body, session, method);
      if (session !== getSession()) return false;
      if (!result.ok) {
        feedback.textContent = t(result.status === 422 ? "safetyInvalid" : "updateError");
        return false;
      }
      const value = await result.json();
      if (session !== getSession()) return false;
      draw(value);
      feedback.textContent = t("safetySaved");
      return true;
    } catch {
      if (session === getSession()) feedback.textContent = t("updateError");
      return false;
    } finally {
      saving = false;
      controls.inert = false;
    }
  }

  $("safety-block-form").onsubmit = async (event) => {
    event.preventDefault();
    if (await save(path + "/block", { site: site.value.trim() })) site.value = "";
    if (getSession()) site.focus();
  };
  $("safety-limit-form").onsubmit = async (event) => {
    event.preventDefault();
    if (await save(path + "/limit", { amount: amount.valueAsNumber })) amount.value = "";
    if (getSession()) amount.focus();
  };
  $("safety-remove-limit").onclick = async () => {
    await save(path + "/limit", { amount: null });
    if (getSession()) amount.focus();
  };
  panel.ontoggle = refresh;
  return {
    refresh,
    languageChanged: () => draw(settings),
    reset: () => {
      revision++;
      panel.open = false;
      site.value = "";
      amount.value = "";
      feedback.textContent = "";
      draw(null);
    },
  };
}
