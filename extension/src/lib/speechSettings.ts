// Builds the side panel's language picker.

import type { SpeechLanguage } from "../types";
import { t } from "./i18n";
import { getSettings, saveSettings } from "./settings";
import { el } from "./ui";
import { stopSpeaking } from "./voice";

const LANGUAGE_KEYS = { en: "settings.english", kn: "settings.kannada", hi: "settings.hindi" } as const;

/** The English / Kannada / Hindi picker for answers and voice. */
export function buildLanguagePicker(onLanguageChange: () => void): HTMLElement {
  const field = el("label", "language-field");
  field.append(el("span", "setting-label", t("settings.language")));
  const language = document.createElement("select");
  language.id = "nudi-answer-language";
  for (const value of Object.keys(LANGUAGE_KEYS) as SpeechLanguage[]) {
    const option = new Option(t(LANGUAGE_KEYS[value]), value);
    option.lang = value;
    language.add(option);
  }
  language.value = getSettings().language;
  language.onchange = () => {
    stopSpeaking();
    void saveSettings({ language: language.value as SpeechLanguage });
    onLanguageChange();
  };
  field.append(language);
  return field;
}
