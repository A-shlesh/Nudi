// Builds the side panel's language picker.

import type { SpeechLanguage } from "../types";
import { t } from "./i18n";
import { getSettings, saveSettings } from "./settings";
import { el } from "./ui";
import { stopSpeaking } from "./voice";

const LANGUAGE_KEYS = { en: "settings.english", kn: "settings.kannada", hi: "settings.hindi" } as const;

export function buildSpeechSettings(onLanguageChange: () => void): HTMLDetailsElement {
  const details = document.createElement("details");
  details.className = "speech-settings";
  details.append(el("summary", "", t("settings.language")));

  const body = el("div", "speech-settings-body");
  const language = document.createElement("select");
  language.id = "nudi-answer-language";
  language.setAttribute("aria-label", t("settings.language"));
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
  body.append(language);
  details.append(body);
  return details;
}
