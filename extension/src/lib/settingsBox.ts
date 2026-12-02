// The Settings box, opened from the button next to Read aloud and Talk:
// text size, the voice on/off switch and the language.

import { t } from "./i18n";
import { addPanelClose } from "./panelBoxes";
import { getSettings, saveSettings, TEXT_SCALES } from "./settings";
import { buildLanguagePicker } from "./speechSettings";
import { el, iconButton } from "./ui";
import { stopSpeaking } from "./voice";

/** Make all text in Nudi bigger or smaller. */
export function applyTextSize(app: HTMLElement): void {
  app.style.setProperty("--scale", String(TEXT_SCALES[getSettings().textSize]));
}

/** Three buttons, the chosen one is dark. */
function buildTextSize(app: HTMLElement): HTMLElement {
  const group = el("div", "");
  group.append(el("span", "setting-label", t("settings.textSize")));
  const segmented = el("div", "segmented");
  segmented.setAttribute("role", "group");
  segmented.setAttribute("aria-label", t("settings.textSize"));
  const sizeKeys = ["settings.large", "settings.larger", "settings.largest"] as const;
  sizeKeys.forEach((key, size) => {
    const button = el("button", "", t("settings.sampleLetter"));
    button.style.fontSize = `${15 + size * 4}px`;
    button.setAttribute("aria-label", t(key));
    button.title = t(key);
    button.setAttribute("aria-pressed", String(getSettings().textSize === size));
    button.onclick = async () => {
      await saveSettings({ textSize: size as 0 | 1 | 2 });
      applyTextSize(app);
      segmented.querySelectorAll("button").forEach((b, i) => b.setAttribute("aria-pressed", String(i === size)));
    };
    segmented.append(button);
  });
  group.append(segmented);
  return group;
}

/** The on/off switch for reading every answer aloud. */
function buildVoiceToggle(): HTMLElement {
  const toggle = el("button", "toggle");
  toggle.append(el("span", "track"), el("span", "", t("common.voice")));
  toggle.setAttribute("aria-pressed", String(getSettings().readAloud === true));
  toggle.title = t("settings.autoRead");
  toggle.onclick = async () => {
    const settings = await saveSettings({ readAloud: getSettings().readAloud !== true });
    toggle.setAttribute("aria-pressed", String(settings.readAloud));
    if (!settings.readAloud) stopSpeaking();
  };
  return toggle;
}

/** The Settings button and its box (hidden until the button is tapped). */
/** extra: more parts to show at the end of Settings (the "What Nudi stopped" list). */
export function buildSettings(
  app: HTMLElement, onLanguageChange: () => void, extra?: HTMLElement,
): { button: HTMLElement; box: HTMLElement } {
  const button = iconButton("btn secondary settings-btn", "sliders", "", t("settings.title"));
  button.setAttribute("aria-expanded", "false");

  const box = el("section", "settings-box");
  box.id = "nudi-settings";
  box.hidden = true;
  box.setAttribute("aria-label", t("settings.title"));
  button.setAttribute("aria-controls", box.id);

  const row = el("div", "settings-row");
  row.append(buildTextSize(app), buildVoiceToggle());
  box.append(el("h2", "settings-title", t("settings.title")), row, buildLanguagePicker(onLanguageChange));
  if (extra) box.append(extra);

  const show = (open: boolean) => {
    box.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.onclick = () => show(box.hidden);
  addPanelClose(box, () => {
    show(false);
    button.focus();
  });
  return { button, box };
}
