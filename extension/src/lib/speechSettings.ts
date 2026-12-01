// Settings and sample lines for Kannada and Hindi spoken answers.

import type { NativeSpeechLanguage, SpeechLanguage, VoiceChoice } from "../types";
import { t } from "./i18n";
import { getSettings, saveSettings } from "./settings";
import { el } from "./ui";
import { speakAlways, stopSpeaking } from "./voice";

const VOICES = {
  kn: { female: "Vallabhi S", male: "Bharadwaj" },
  hi: { female: "Monika Sogam", male: "Raju" },
} satisfies Record<NativeSpeechLanguage, Record<VoiceChoice, string>>;

const LANGUAGE_KEYS = { en: "settings.english", kn: "settings.kannada", hi: "settings.hindi" } as const;

export function buildSpeechSettings(onLanguageChange: () => void): HTMLDetailsElement {
  const details = document.createElement("details");
  details.className = "speech-settings";
  details.append(el("summary", "", t("settings.languageVoice")));
  const body = el("div", "speech-settings-body");
  const language = document.createElement("select");
  language.id = "nudi-answer-language";
  for (const [value, key] of Object.entries(LANGUAGE_KEYS)) {
    const option = new Option(t(key), value);
    option.lang = value;
    language.add(option);
  }
  const selected = getSettings().language;
  language.value = selected;
  const languageLabel = el("label", "", t("settings.language"));
  languageLabel.setAttribute("for", language.id);
  const choices = el("div", "speech-settings-body");
  const voice = document.createElement("select");
  voice.id = "nudi-answer-voice";
  const voiceLabel = el("label", "", t("common.voice"));
  voiceLabel.setAttribute("for", voice.id);
  const rationCard = el("button", "", t("settings.tryRationCard"));
  const payment = el("button", "", t("settings.tryWarning"));
  const caption = el("p", "speech-sample");
  const status = el("p", "speech-sample");
  status.setAttribute("role", "status");
  choices.append(voiceLabel, voice, rationCard, payment, caption, status);

  choices.hidden = selected === "en";
  if (selected !== "en") {
    caption.lang = selected;
    const { female, male } = VOICES[selected];
    voice.add(new Option(t("settings.female", { name: female }), "female"));
    voice.add(new Option(t("settings.male", { name: male }), "male"));
    voice.value = getSettings().nativeVoices[selected] ?? "female";
  }

  language.onchange = () => {
    stopSpeaking();
    void saveSettings({ language: language.value as SpeechLanguage });
    onLanguageChange();
  };
  voice.onchange = () => {
    if (selected === "en") return;
    stopSpeaking();
    status.textContent = "";
    void saveSettings({ nativeVoices: { ...getSettings().nativeVoices, [selected]: voice.value as VoiceChoice } });
  };
  async function play(sample: "settings.sampleRationCard" | "settings.sampleWarning"): Promise<void> {
    if (selected === "en") return;
    const text = t(sample, {}, selected);
    caption.textContent = text;
    status.textContent = "";
    if (await speakAlways(text, selected) === false) {
      status.textContent = t("settings.noAudio", {}, selected);
    }
  }
  rationCard.onclick = () => play("settings.sampleRationCard");
  payment.onclick = () => play("settings.sampleWarning");

  body.append(languageLabel, language, choices);
  details.append(body);
  return details;
}
