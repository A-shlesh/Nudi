// The bottom of the Nudi panel: "Read aloud", "Talk" and Settings buttons.

import { t } from "./i18n";
import { listenOnce, canListen, finishRecording } from "./listen";
import { getSettings } from "./settings";
import { buildSettings } from "./settingsBox";
import { el, iconButton, iconSpan } from "./ui";
import { speakAlways, stopSpeaking, watchSpeaking } from "./voice";

const LISTEN_LOCALES = { en: "en-IN", kn: "kn-IN", hi: "hi-IN" };

export interface ControlsOptions {
  app: HTMLElement; // the panel's root box, where the text size is applied
  readText: () => string; // what "Read aloud" should say
  onHeard: (said: string) => void; // what to do with words the user spoke
  onLanguageChange: () => void;
  settingsExtra?: HTMLElement; // shown at the end of Settings
}

/** Sets a button's icon and text, and the same text for screen readers and the tooltip. */
function setLabel(button: HTMLElement, iconHtml: HTMLElement, text: string): void {
  button.replaceChildren(iconHtml, el("span", "", text));
  button.setAttribute("aria-label", text);
  button.title = text;
}

/** The footer of the side panel: "Read aloud" (or Stop) and "Talk" (speak a question or a command). */
export function buildControls(options: ControlsOptions): HTMLElement {
  const controls = el("footer", "controls");

  // --- Read aloud / Stop reading ---
  const read = iconButton("btn primary", "speaker", t("settings.read"));
  read.dataset.voiceControl = "yes"; // handles its own on/off; a click here is not "stop everything"
  let speaking = false;
  watchSpeaking((isSpeaking) => {
    speaking = isSpeaking;
    setLabel(read, iconSpan(isSpeaking ? "stop" : "speaker"), t(isSpeaking ? "settings.stop" : "settings.read"));
  });
  const voiceStatus = el("p", "speech-sample");
  voiceStatus.hidden = true;
  voiceStatus.setAttribute("role", "status");
  read.onclick = async () => {
    voiceStatus.hidden = true;
    if (speaking) return stopSpeaking();
    const language = getSettings().language;
    if (await speakAlways(options.readText(), language) === false) {
      voiceStatus.textContent = t("settings.noAudio", {}, language);
      voiceStatus.hidden = false;
    }
  };

  // --- Talk (voice commands and questions) ---
  const talk = iconButton("btn secondary", "mic", t("settings.talk"));
  talk.onclick = () => {
    if (finishRecording()) return;
    const { language } = getSettings();
    if (!canListen()) {
      speakAlways(t("settings.noTalk"), language);
      return;
    }
    stopSpeaking();
    talk.classList.add("listening");
    setLabel(talk, iconSpan("mic"), t("settings.listening"));
    listenOnce(
      (said) => {
        if (talk.isConnected && getSettings().language === language) options.onHeard(said);
      },
      () => {
        talk.classList.remove("listening");
        setLabel(talk, iconSpan("mic"), t("settings.talk"));
      },
      () => {
        // Chrome cannot ask for the microphone inside the side panel, so we open
        // a small Nudi page in a tab that asks once. After that, Talk works here.
        speakAlways(t("settings.microphone", {}, language), language);
        chrome.tabs.create({ url: chrome.runtime.getURL("mic-permission.html") });
      },
      LISTEN_LOCALES[language],
    );
  };

  const settings = buildSettings(options.app, options.onLanguageChange, options.settingsExtra);
  const mainRow = el("div", "controls-row");
  mainRow.append(read, talk, settings.button);

  controls.append(settings.box, voiceStatus, mainRow);
  return controls;
}
