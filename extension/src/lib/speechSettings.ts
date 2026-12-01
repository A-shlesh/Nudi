// Settings and sample lines for Kannada and Hindi spoken answers.

import type { NativeSpeechLanguage, SpeechLanguage, VoiceChoice } from "../types";
import { getSettings, saveSettings } from "./settings";
import { el } from "./ui";
import { speakAlways, stopSpeaking } from "./voice";

const EXAMPLES = {
  kn: {
    female: "Vallabhi S",
    male: "Bharadwaj",
    rationCard: "ಈ ಪುಟದಲ್ಲಿ ನಿಮ್ಮ ಪಡಿತರ ಚೀಟಿ ಅರ್ಜಿಯ ಸ್ಥಿತಿಯನ್ನು ಪರಿಶೀಲಿಸಬಹುದು.",
    payment: "ಒಂದು ಕ್ಷಣ. ಈ ವೆಬ್‌ಸೈಟ್ ಹಣ ಪಾವತಿಸಲು ಕೇಳುತ್ತಿದೆ. ಮೊದಲು ಪರಿಶೀಲಿಸೋಣ.",
  },
  hi: {
    female: "Monika Sogam",
    male: "Raju",
    rationCard: "इस पेज पर आप अपने राशन कार्ड के आवेदन की स्थिति देख सकते हैं।",
    payment: "ज़रा रुकिए। यह वेबसाइट आपसे पैसे माँग रही है। पहले जाँच कर लेते हैं।",
  },
} satisfies Record<NativeSpeechLanguage, Record<string, string>>;

export function buildSpeechSettings(): HTMLDetailsElement {
  const details = document.createElement("details");
  details.className = "speech-settings";
  details.append(el("summary", "", "Answer language and voice"));
  const body = el("div", "speech-settings-body");
  const language = document.createElement("select");
  language.id = "nudi-answer-language";
  for (const [value, label] of [["en", "English"], ["kn", "ಕನ್ನಡ (Kannada)"], ["hi", "हिन्दी (Hindi)"]]) {
    language.add(new Option(label, value));
  }
  language.value = getSettings().answerLanguage;
  const languageLabel = el("label", "", "Answer language");
  languageLabel.setAttribute("for", language.id);
  const choices = el("div", "speech-settings-body");
  const voice = document.createElement("select");
  voice.id = "nudi-answer-voice";
  const voiceLabel = el("label", "", "Voice");
  voiceLabel.setAttribute("for", voice.id);
  const rationCard = el("button", "", "Play ration-card sample");
  const payment = el("button", "", "Play payment-warning sample");
  const caption = el("p", "speech-sample");
  const status = el("p", "speech-sample");
  status.setAttribute("role", "status");
  choices.append(voiceLabel, voice, rationCard, payment, caption, status);

  function updateVoiceOptions(selected: SpeechLanguage): void {
    choices.hidden = selected === "en";
    caption.textContent = "";
    status.textContent = "";
    if (selected === "en") return;
    caption.lang = selected;
    const example = EXAMPLES[selected];
    voice.replaceChildren(new Option(`${example.female} (female)`, "female"), new Option(`${example.male} (male)`, "male"));
    voice.value = getSettings().nativeVoices[selected] ?? "female";
  }

  language.onchange = () => {
    const selected = language.value as SpeechLanguage;
    stopSpeaking();
    void saveSettings({ answerLanguage: selected });
    updateVoiceOptions(selected);
  };
  voice.onchange = () => {
    const selected = language.value as NativeSpeechLanguage;
    stopSpeaking();
    status.textContent = "";
    void saveSettings({ nativeVoices: { ...getSettings().nativeVoices, [selected]: voice.value as VoiceChoice } });
  };
  async function play(sample: "rationCard" | "payment"): Promise<void> {
    const selected = language.value as SpeechLanguage;
    if (selected === "en") return;
    const text = EXAMPLES[selected][sample];
    caption.textContent = text;
    status.textContent = "";
    if (await speakAlways(text, selected) === false) {
      status.textContent = "Audio is unavailable. Offline playback needs a browser voice in this language.";
    }
  }
  rationCard.onclick = () => play("rationCard");
  payment.onclick = () => play("payment");

  updateVoiceOptions(getSettings().answerLanguage);
  body.append(languageLabel, language, choices);
  details.append(body);
  return details;
}
