// The bottom of the Nudi panel: "Read aloud" and "Talk" buttons, the
// text-size switch, the voice on/off switch, and the privacy promise.

import { t } from "./i18n";
import { listenOnce, canListen } from "./listen";
import { getSettings, saveSettings, TEXT_SCALES } from "./settings";
import { buildSpeechSettings } from "./speechSettings";
import { el, iconButton, iconSpan } from "./ui";
import { speakAlways, stopSpeaking, watchSpeaking } from "./voice";

const LISTEN_LOCALES = { en: "en-IN", kn: "kn-IN", hi: "hi-IN" };

export interface ControlsOptions {
  app: HTMLElement; // the panel's root box, where the text size is applied
  readText: () => string; // what "Read aloud" should say
  onHeard: (said: string) => void; // what to do with words the user spoke
  onLanguageChange: () => void;
}

/** Make all text in Nudi bigger or smaller. */
export function applyTextSize(app: HTMLElement): void {
  app.style.setProperty("--scale", String(TEXT_SCALES[getSettings().textSize]));
}

function setLabel(button: HTMLElement, iconHtml: HTMLElement, text: string): void {
  button.replaceChildren(iconHtml, el("span", "", text));
  button.setAttribute("aria-label", text);
  button.title = text;
}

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

  const mainRow = el("div", "controls-row");
  mainRow.append(read, talk);

  // --- Text size: three buttons, the chosen one is dark ---
  const sizeGroup = el("div", "");
  sizeGroup.append(el("span", "setting-label", t("settings.textSize")));
  const segmented = el("div", "segmented");
  segmented.setAttribute("role", "group");
  segmented.setAttribute("aria-label", t("settings.textSize"));
  const sizeKeys = ["settings.large", "settings.larger", "settings.largest"] as const;
  const sampleLetter = t("settings.sampleLetter");
  sizeKeys.forEach((key, size) => {
    const name = t(key);
    const button = el("button", "", sampleLetter);
    button.style.fontSize = `${15 + size * 4}px`;
    button.setAttribute("aria-label", name);
    button.title = name;
    button.setAttribute("aria-pressed", String(getSettings().textSize === size));
    button.onclick = async () => {
      await saveSettings({ textSize: size as 0 | 1 | 2 });
      applyTextSize(options.app);
      segmented.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === size)));
    };
    segmented.append(button);
  });
  sizeGroup.append(segmented);

  // --- Voice on/off switch ---
  const voiceToggle = el("button", "toggle");
  voiceToggle.append(el("span", "track"), el("span", "", t("common.voice")));
  voiceToggle.setAttribute("aria-pressed", String(getSettings().readAloud === true));
  voiceToggle.title = t("settings.autoRead");
  voiceToggle.onclick = async () => {
    const settings = await saveSettings({ readAloud: getSettings().readAloud !== true });
    voiceToggle.setAttribute("aria-pressed", String(settings.readAloud));
    if (!settings.readAloud) stopSpeaking();
  };

  const settingsRow = el("div", "settings-row");
  settingsRow.append(sizeGroup, voiceToggle);

  const privacy = el("div", "privacy-line");
  privacy.append(iconSpan("shield", 18), el("span", "", t("settings.privacy")));

  controls.append(mainRow, voiceStatus, settingsRow, buildSpeechSettings(options.onLanguageChange), privacy);
  return controls;
}
