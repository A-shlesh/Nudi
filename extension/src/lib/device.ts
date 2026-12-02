// A random id for this Nudi install, so the backend's /ops/ dashboard can count
// active devices. It is made once, says nothing about the person, and the backend
// stores only a hash of it.

const DEVICE_KEY = "nudiDeviceId";
let cached: Promise<string> | undefined;

/** A random id made once per install (no personal data). Only used to count active devices on /ops/. */
function deviceId(): Promise<string> {
  cached ??= chrome.storage.local.get(DEVICE_KEY).then(async (stored) => {
    const existing = stored[DEVICE_KEY];
    if (typeof existing === "string" && existing) return existing;
    const fresh = crypto.randomUUID();
    await chrome.storage.local.set({ [DEVICE_KEY]: fresh });
    return fresh;
  }).catch(() => crypto.randomUUID());
  return cached;
}

/** Headers that identify this install (not the person) to the backend's monitoring. */
export async function deviceHeaders(): Promise<Record<string, string>> {
  return { "X-Nudi-Device": await deviceId(), "X-Nudi-Client": "extension" };
}
