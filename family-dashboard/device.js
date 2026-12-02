// A random id for this phone's dashboard, so the backend's /ops/ dashboard can count
// active devices. It says nothing about the person; the backend stores only a hash of it.

const DEVICE_KEY = "nudiDeviceId";
let id = "";

/** A random id for this phone, made once (only used to count active devices on /ops/). */
function deviceId() {
  if (id) return id;
  try {
    id = localStorage.getItem(DEVICE_KEY) || "";
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, id);
    }
  } catch {
    id ||= crypto.randomUUID(); // private mode: one id for this visit
  }
  return id;
}

/** Headers that tell the backend which device and which app is calling. */
export function deviceHeaders() {
  return { "X-Nudi-Device": deviceId(), "X-Nudi-Client": "family-dashboard" };
}
