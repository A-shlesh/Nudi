// Runs one browser speech-recognition session in the selected language.

import type { SpeechLanguage } from "../types";

const LOCALES = { en: "en-IN", kn: "kn-IN", hi: "hi-IN" };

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

function getRecognitionClass(): RecognitionClass | undefined {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass };
  return w.SpeechRecognition || w.webkitSpeechRecognition;
}

export function canListen(): boolean {
  return getRecognitionClass() !== undefined;
}

let active: Recognition | null = null;

/**
 * Start listening. Calls onText with what the user said, then onDone when
 * listening stops (after speech, silence, an error, or stopListening()).
 */
export function listenOnce(
  language: SpeechLanguage,
  onText: (text: string) => void,
  onDone: () => void,
  onBlocked: () => void = () => {}, // the microphone was not allowed
): void {
  const RecognitionClass = getRecognitionClass();
  if (!RecognitionClass) {
    onDone();
    return;
  }
  stopListening();
  const recognition = new RecognitionClass();
  recognition.lang = LOCALES[language];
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

export function stopListening(): void {
  const recognition = active;
  active = null;
  recognition?.stop();
}
