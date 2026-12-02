// Shared side-panel language and message lookup.

import type { SpeechLanguage } from "../types";
import { getSettings } from "./settings";
import { en, type MessageKey } from "./translations/en";
import { hi } from "./translations/hi";
import { kn } from "./translations/kn";

const messages: Record<SpeechLanguage, Partial<Record<MessageKey, string>>> = { en, kn, hi };

/** Translate: the text for `key` in the chosen language (English if missing), with {name} values filled in. */
export function t(
  key: MessageKey,
  values: Record<string, string | number> = {},
  language: SpeechLanguage = getSettings().language,
): string {
  return (messages[language]?.[key] || en[key]).replace(/\{(\w+)\}/g, (placeholder, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : placeholder,
  );
}
