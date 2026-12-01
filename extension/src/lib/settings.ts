// The user's Nudi preferences, remembered in Chrome's storage so they stay
// the same on every website and after a restart.
//   textSize: 0 = large, 1 = larger, 2 = largest
//   readAloud: read things aloud automatically (null = not asked yet; Nudi asks once)

import type { NativeSpeechLanguage, SpeechLanguage, VoiceChoice } from "../types";

export interface Settings {
  textSize: 0 | 1 | 2;
  readAloud: boolean | null;
  language: SpeechLanguage;
  nativeVoices: Partial<Record<NativeSpeechLanguage, VoiceChoice>>;
}

const DEFAULTS: Settings = { textSize: 0, readAloud: null, language: "en", nativeVoices: {} };

// How much bigger each text size makes everything.
export const TEXT_SCALES = [1, 1.15, 1.3];

// A copy kept in memory so other files can read it instantly.
let current: Settings = { ...DEFAULTS };

export function getSettings(): Settings {
  return current;
}

export async function loadSettings(): Promise<Settings> {
  try {
    const stored = await chrome.storage.local.get("nudiSettings");
    const { answerLanguage, ...preferences } = (stored.nudiSettings ?? {}) as Partial<Settings> & {
      answerLanguage?: SpeechLanguage;
    };
    const requested = preferences.language ?? answerLanguage;
    const language = requested === "kn" || requested === "hi" ? requested : "en";
    current = { ...DEFAULTS, ...preferences, language };
  } catch {
    current = { ...DEFAULTS }; // storage not available: use defaults
  }
  return current;
}

export async function saveSettings(changes: Partial<Settings>): Promise<Settings> {
  current = { ...current, ...changes };
  try {
    await chrome.storage.local.set({ nudiSettings: current });
  } catch {
    /* still works for this page, just not remembered */
  }
  return current;
}
