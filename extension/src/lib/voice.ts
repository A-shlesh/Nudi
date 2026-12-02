// Plays cloud or browser speech and keeps only one Nudi voice active.

import type { SpeechLanguage } from "../types";
import { askBackground } from "./messages";
import { getSettings } from "./settings";

let currentAudio: HTMLAudioElement | null = null;
// Goes up by one every time we start or stop speaking. A slow, older request
// that finishes late sees the number has changed and stays quiet.
let speechTurn = 0;
let cancelBrowserStart: (() => void) | undefined;

// Lets the panel show "Stop reading" while Nudi is talking.
let onSpeakingChange: (speaking: boolean) => void = () => {};
/** Tells the panel when Nudi starts or stops talking (to switch the Read/Stop button). */
export function watchSpeaking(listener: (speaking: boolean) => void): void {
  onSpeakingChange = listener;
}

/** Stops any speech now, cloud voice or browser voice. */
export function stopSpeaking(): void {
  speechTurn++;
  cancelBrowserStart?.();
  cancelBrowserStart = undefined;
  const audio = currentAudio;
  currentAudio = null;
  if (audio) {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
  }
  speechSynthesis.cancel();
  onSpeakingChange(false);
}

// ---------- One voice at a time ----------

// A random name for this voice (one in the side panel, one in each page).
const VOICE_ID = Math.random().toString(36).slice(2);
// When this voice last started talking. A "be quiet" message sent BEFORE that
// (it can arrive late) must not cut off the newer sentence.
let startedAt = 0;

/** Tell the other Nudi voices "be quiet now" (because this one starts, or the person clicked). */
function claimTheVoice(): void {
  try {
    chrome.runtime.sendMessage({ type: "voice:claim", id: VOICE_ID, at: Date.now() }).catch(() => {});
  } catch {
    /* the extension was reloaded: nothing to tell */
  }
}

/** Stop speech here and in other Nudi views, including audio still loading. */
export function stopAllSpeaking(): void {
  stopSpeaking();
  claimTheVoice();
}

// When another Nudi voice starts talking (or the person clicked there), this one stops.
chrome.runtime.onMessage.addListener((message: { type?: string; id?: string; at?: number }) => {
  if (message?.type === "voice:claim" && message.id !== VOICE_ID && (message.at ?? Date.now()) >= startedAt) {
    stopSpeaking();
  }
  return false;
});

// The person clicked a button or link: they are busy doing something, so all
// Nudi voices stop. The button can then say its own short reply ("Okay…").
// The Read aloud / Stop reading button is marked data-voice-control and
// handles itself, so it can still turn reading on and off.
document.addEventListener(
  "click",
  (event) => {
    const target = event.target as Element | null;
    const pressed = target?.closest?.("button, a, [role=button], input[type=submit], input[type=button], summary");
    if (!pressed || pressed.closest("[data-voice-control]")) return;
    stopAllSpeaking();
  },
  true, // "capture": runs before the button's own action, which may start a new sentence
);

// Clearest voices first. Chrome's "Google" voices sound the most natural but
// need internet, so offline we only use voices installed on the computer.
const SPEECH_LOCALES = { en: "en-IN", kn: "kn-IN", hi: "hi-IN" };

const PREFERRED_VOICES = [
  "Google UK English Female",
  "Google US English",
  "Google UK English Male",
  "Microsoft Zira",
  "Microsoft Mark",
  "Microsoft David",
  "Microsoft Ravi",
];

/** The best browser voice for this language (an on-device one when offline). */
function pickVoice(language: SpeechLanguage, localOnly = false): SpeechSynthesisVoice | null {
  const matching = speechSynthesis.getVoices().filter((voice) => voice.lang.toLowerCase().split("-")[0] === language);
  const local = matching.filter((voice) => voice.localService);
  const voices = localOnly || navigator.onLine === false ? local : matching;
  for (const name of language === "en" ? PREFERRED_VOICES : []) {
    const voice = voices.find((v) => v.name.startsWith(name));
    if (voice) return voice;
  }
  const locale = SPEECH_LOCALES[language].toLowerCase();
  return voices.find((voice) => voice.lang.toLowerCase() === locale && voice.default)
    ?? voices.find((voice) => voice.lang.toLowerCase() === locale)
    ?? voices.find((voice) => voice.default) ?? voices[0] ?? null;
}

// Chrome loads its voice list a moment after the page starts; ask early.
speechSynthesis.getVoices();

// DevTools keeps the most recent playback start for each provider on this page.
function measureStart(provider: "browser" | "elevenlabs", requestedAt: number): void {
  const name = `nudi:voice:${provider}`;
  performance.clearMeasures(name);
  performance.measure(name, { start: requestedAt, end: performance.now() });
}

/** Like pickVoice, but waits a moment for the browser to load its voices. */
async function browserVoice(language: SpeechLanguage, localOnly = false): Promise<SpeechSynthesisVoice | null> {
  const voice = pickVoice(language, localOnly);
  if (voice) return voice;
  await new Promise<void>((resolve) => {
    const ready = () => {
      window.clearTimeout(timeout);
      speechSynthesis.removeEventListener("voiceschanged", ready);
      resolve();
    };
    const timeout = window.setTimeout(ready, 350);
    speechSynthesis.addEventListener("voiceschanged", ready);
  });
  return pickVoice(language, localOnly);
}

/** Reads text with the browser's own voice (the fallback when the cloud voice is off). */
async function speakWithBrowser(
  text: string, language: SpeechLanguage, turn: number, requestedAt: number, localOnly = false,
): Promise<boolean | undefined> {
  const voice = await browserVoice(language, localOnly);
  if (turn !== speechTurn) return;
  // Say "₹1,339" as "1,339 rupees": many voices cannot read the ₹ sign.
  const spoken = language === "en" ? text.replace(/₹\s?(\d[\d,]*(\.\d+)?)/g, "$1 rupees") : text;
  // One sentence at a time: Chrome's Google voices can stop in the middle of long text.
  const sentences = (spoken.match(/[^.!?।]+[.!?।]*/g) ?? [spoken]).map((sentence) => sentence.trim()).filter(Boolean);
  if (!sentences.length || (!voice && (localOnly || (speechSynthesis.getVoices().length > 0 && language !== "en")))) {
    onSpeakingChange(false);
    return false;
  }
  let measured = false;
  return new Promise<boolean | undefined>((resolve) => {
    cancelBrowserStart = () => resolve(undefined);
    function speakSentence(index: number): void {
      if (turn !== speechTurn) return;
      const utterance = new SpeechSynthesisUtterance(sentences[index]);
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang ?? SPEECH_LOCALES[language];
      // Normal speed. Heera sounds slow, so she gets a small push if she is the only voice.
      utterance.rate = voice?.name.includes("Heera") ? 1.15 : 1;
      utterance.onstart = () => {
        if (turn !== speechTurn) return resolve(undefined);
        if (measured) return;
        measured = true;
        measureStart("browser", requestedAt);
        cancelBrowserStart = undefined;
        resolve(true);
      };
      utterance.onend = () => {
        if (turn !== speechTurn) return;
        if (index + 1 < sentences.length) speakSentence(index + 1);
        else onSpeakingChange(false);
      };
      utterance.onerror = () => {
        if (turn !== speechTurn) return resolve(undefined);
        cancelBrowserStart = undefined;
        stopSpeaking();
        resolve(false);
      };
      speechSynthesis.speak(utterance);
    }
    speakSentence(0);
  });
}

/** Read private family replies using a voice installed on this device. */
export function speakLocally(text: string, language: SpeechLanguage): Promise<boolean | undefined> {
  stopSpeaking();
  claimTheVoice();
  startedAt = Date.now();
  onSpeakingChange(true);
  return speakWithBrowser(text, language, speechTurn, performance.now(), true);
}

/** Speak only if the user has the voice turned on. */
// The language defaults to the chosen one: everything Nudi says is in that language.
export async function speak(text: string, language: SpeechLanguage = getSettings().language): Promise<void> {
  if (getSettings().readAloud !== true) return; // off, or not asked yet
  await speakAlways(text, language);
}

/** Speak even if automatic voice is off. Returns false when no voice is available, or undefined when cancelled. */
export async function speakAlways(
  text: string,
  language: SpeechLanguage = getSettings().language,
): Promise<boolean | undefined> {
  const requestedAt = performance.now();
  stopSpeaking();
  claimTheVoice();
  startedAt = Date.now();
  const myTurn = speechTurn;
  onSpeakingChange(true);
  if (navigator.onLine === false) return speakWithBrowser(text, language, myTurn, requestedAt);
  try {
    const audioUrl = await askBackground<string | null>({ type: "speak", text, language });
    if (myTurn !== speechTurn) return; // something newer started, or the view was closed
    if (audioUrl) {
      const audio = new Audio(audioUrl);
      currentAudio = audio;
      audio.addEventListener("playing", () => {
        if (myTurn === speechTurn) measureStart("elevenlabs", requestedAt);
      }, { once: true });
      const finish = () => {
        if (myTurn !== speechTurn) return;
        currentAudio = null;
        onSpeakingChange(false);
      };
      audio.onended = finish;
      await audio.play();
      if (myTurn !== speechTurn) return;
      audio.onerror = () => {
        if (myTurn !== speechTurn) return;
        currentAudio = null;
        void speakWithBrowser(text, language, myTurn, requestedAt);
      };
      return true;
    }
  } catch {
    // Backend off, or the page blocked the audio: fall through to the browser voice.
  }
  if (myTurn !== speechTurn) return;
  currentAudio = null;
  return speakWithBrowser(text, language, myTurn, requestedAt);
}
