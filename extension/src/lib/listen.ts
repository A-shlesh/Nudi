// Records a short utterance for Scribe, with browser recognition as a fallback.

import type { SpeechLanguage } from "../types";
import { t } from "./i18n";
import { askBackground } from "./messages";
import { speakAlways } from "./voice";

const RECORDING_MS = 6500;
let useCloud: boolean | undefined;
let cloudSession: { recorder?: MediaRecorder } | null = null;

interface Recognition {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start(): void;
  stop(): void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error: string }) => void) | null;
}
type RecognitionClass = new () => Recognition;

/** The browser's built-in speech recognition, if it has one. */
function getRecognitionClass(): RecognitionClass | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

/** True if this browser can take a spoken question at all. */
export function canListen(): boolean {
  return getRecognitionClass() !== undefined || canRecord();
}

let active: Recognition | null = null;

/** True if this browser can record audio (used for the cloud speech-to-text). */
function canRecord(): boolean {
  return typeof MediaRecorder !== "undefined" && Boolean(navigator.mediaDevices?.getUserMedia);
}

/** Records until the person stops or the time limit is reached, then gives the audio. */
function record(recorder: MediaRecorder): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const parts: Blob[] = [];
    const timer = setTimeout(() => {
      if (recorder.state === "recording") recorder.stop();
    }, RECORDING_MS);
    recorder.ondataavailable = (event) => parts.push(event.data);
    recorder.onstop = () => {
      clearTimeout(timer);
      resolve(new Blob(parts, { type: recorder.mimeType }));
    };
    recorder.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Could not record speech"));
    };
    recorder.start();
  });
}

/** Turns recorded audio into a data: URL that can be passed to the background worker. */
function audioDataUrl(audio: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(audio);
  });
}

/** Stops an ongoing cloud recording early. Returns false if none is running. */
export function finishRecording(): boolean {
  if (!cloudSession) return false;
  const recorder = cloudSession.recorder;
  if (recorder?.state === "recording") recorder.stop();
  return true;
}

/**
 * Start listening. Calls onText with what the user said, then onDone when
 * listening stops (after speech, silence, an error, or stopListening()).
 */
export function listenOnce(
  onText: (text: string) => void,
  onDone: () => void,
  onBlocked: () => void = () => {}, // the microphone was not allowed
  language = "en-IN",
): void {
  stopListening();
  const selected = language.split("-")[0] as SpeechLanguage;
  if (canRecord()) useCloud ??= window.confirm(t("listen.cloudConsent", {}, selected));
  if (!useCloud || !canRecord()) {
    listenInBrowser(onText, onDone, onBlocked, language);
    return;
  }

  const session: NonNullable<typeof cloudSession> = {};
  cloudSession = session;
  void (async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      let audio: Blob;
      try {
        if (cloudSession !== session) return;
        session.recorder = new MediaRecorder(stream);
        audio = await record(session.recorder);
      } finally {
        stream.getTracks().forEach((track) => track.stop());
      }
      if (cloudSession !== session) return;
      const audioUrl = await audioDataUrl(audio);
      if (cloudSession !== session) return;
      const result = await askBackground<{ text: string } | null>({ type: "transcribe", audioUrl, language: selected });
      if (cloudSession !== session) return;
      if (result?.text) {
        cloudSession = null;
        onText(result.text);
        onDone();
        return;
      }
      if (result === null) useCloud = false; // the helper has no voice-to-text service, so use Chrome from now on
      // She already spoke once, so ask her to say it again before Chrome listens.
      await speakAlways(t("listen.again", {}, selected), selected);
      if (cloudSession !== session) return;
    } catch (error) {
      if (cloudSession !== session) return;
      if (error instanceof DOMException && error.name === "NotAllowedError") {
        cloudSession = null;
        onBlocked();
        onDone();
        return;
      }
    }
    cloudSession = null;
    listenInBrowser(onText, onDone, onBlocked, language);
  })();
}

/** Speech-to-text with the browser's own recognition (the fallback when cloud speech is off). */
function listenInBrowser(
  onText: (text: string) => void, onDone: () => void, onBlocked: () => void, language: string,
): void {
  const RecognitionClass = getRecognitionClass();
  if (!RecognitionClass) {
    onDone();
    return;
  }
  const recognition = new RecognitionClass();
  recognition.lang = language;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.onresult = (event) => {
    if (active === recognition) onText(event.results[0][0].transcript);
  };
  recognition.onerror = (event) => {
    if (active !== recognition) return;
    if (event.error === "not-allowed" || event.error === "service-not-allowed") onBlocked();
  };
  recognition.onend = () => {
    if (active !== recognition) return;
    active = null;
    onDone();
  };
  active = recognition;
  try {
    recognition.start();
  } catch {
    active = null;
    onDone();
  }
}

/** Stops any listening or recording that is going on. */
export function stopListening(): void {
  finishRecording();
  cloudSession = null;
  const recognition = active;
  active = null;
  recognition?.stop();
}
