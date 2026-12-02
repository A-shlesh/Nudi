// Opt-in push notifications for the signed-in dashboard.

import { deviceHeaders } from "./device.js";
import { language, t } from "./i18n.js";

/** The "Turn on phone notifications" button: asks permission, subscribes this phone, and turns it off again. */
export function dashboardNotifications(button, feedback, api) {
  let registration;
  let key;
  let subscription;
  let current;
  let busy = false;

  async function prepare(session) {
    if (session === current) return;
    current = session;
    button.hidden = true;
    if (!session || !("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) return;
    try {
      const response = await fetch("/family/push/key", { headers: deviceHeaders() });
      if (!response.ok) return;
      const result = await response.json();
      if (!result.key) return;
      await navigator.serviceWorker.register("./push-worker.js");
      const ready = await navigator.serviceWorker.ready;
      const existing = await ready.pushManager.getSubscription();
      if (current !== session) return;
      key = result.key;
      registration = ready;
      subscription = existing;
      feedback.textContent = "";
      button.hidden = false;
      draw();
    } catch {
      if (current === session) feedback.textContent = t("pushError");
    }
  }

  function draw() {
    button.textContent = t(subscription ? "pushOff" : "pushOn");
  }

  button.onclick = async () => {
    const session = current;
    if (!registration || !session || busy) return;
    busy = true;
    button.disabled = true;
    try {
      const before = subscription;
      if (!before && await Notification.requestPermission() !== "granted") {
        feedback.textContent = t("pushDenied");
        return;
      }
      const device = before ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
      if (session !== current) return;
      const action = before ? "unsubscribe" : "subscribe";
      const response = await api("/family/push/" + action, { ...device.toJSON(), language }, session);
      if (!response.ok) {
        if (!before) await device.unsubscribe();
        throw new Error();
      }
      if (before) await device.unsubscribe();
      if (session !== current) return;
      subscription = before ? null : device;
      feedback.textContent = t(before ? "pushDisabled" : "pushEnabled");
      draw();
    } catch {
      if (session === current) feedback.textContent = t("pushError");
    } finally {
      busy = false;
      button.disabled = false;
    }
  };

  async function disconnect(session) {
    const device = subscription;
    if (!device || !session) return;
    try {
      await api("/family/push/unsubscribe", { ...device.toJSON(), language }, session);
    } finally {
      await device.unsubscribe();
    }
  }

  return { prepare, draw, disconnect };
}
