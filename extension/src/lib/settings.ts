// The user's Nudi preferences, remembered in Chrome's storage so they stay
// the same on every website and after a restart.
//   textSize: 0 = large, 1 = larger, 2 = largest
//   readAloud: read things aloud automatically (null = not asked yet; Nudi asks once)

import type { SpeechLanguage } from "../types";

export interface Settings {
  textSize: 0 | 1 | 2;
  readAloud: boolean | null;
  language: SpeechLanguage;
}

const DEFAULTS: Settings = { textSize: 0, readAloud: null, language: "en" };

// How much bigger each text size makes everything.
export const TEXT_SCALES = [1, 1.15, 1.3];

// A copy kept in memory so other files can read it instantly.
let current: Settings = { ...DEFAULTS };

/** The current settings (language, text size, read aloud...). */
export function getSettings(): Settings {
  return current;
}

/** Loads saved settings from the browser, keeping the defaults for anything missing. */
export async function loadSettings(): Promise<Settings> {
  try {
    const stored = await chrome.storage.local.get("nudiSettings");
    const { answerLanguage, ...preferences } = (stored.nudiSettings ?? {}) as Partial<Settings> & {
      answerLanguage?: SpeechLanguage;
    };
    const requested = preferences.language ?? answerLanguage;
    const language = requested === "kn" || requested === "hi" ? requested : "en";
    current = {
      textSize: preferences.textSize ?? DEFAULTS.textSize,
      readAloud: preferences.readAloud ?? DEFAULTS.readAloud,
      language,
    };
  } catch {
    current = { ...DEFAULTS }; // storage not available: use defaults
  }
  return current;
}

/** Changes some settings and remembers them. */
export async function saveSettings(changes: Partial<Settings>): Promise<Settings> {
  current = { ...current, ...changes };
  try {
    await chrome.storage.local.set({ nudiSettings: current });
  } catch {
    /* still works for this page, just not remembered */
  }
  return current;
}
