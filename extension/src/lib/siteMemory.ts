// Per-website memory: her recent questions, her goal and the last page summary,
// kept on this computer for one website (origin) only. Nothing is shared between
// websites, except her goal when she follows a link from one to the next.

import type { AskHistoryItem, SpeechLanguage } from "../types";
import { redactText } from "./sanitize";

const MAX_QUESTIONS = 10;
const HISTORY_SENT = 5; // how many earlier questions go with a new one
const KEEP_MS = 7 * 24 * 60 * 60 * 1000;
const JOURNEY_MS = 60 * 60 * 1000; // a goal set within the last hour can follow her to the next website

export interface AskedQuestion {
  question: string;
  answer: string;
  elementId: string | null;
  language: SpeechLanguage;
  at: number;
}

export interface SiteMemory {
  questions: AskedQuestion[];
  goal: string; // what she is trying to do here: her first question on this website
  goalSetAt: number; // when she first asked it (kept when the goal follows her to another website)
  summary: string;
  updatedAt: number;
}

const EMPTY: SiteMemory = { questions: [], goal: "", goalSetAt: 0, summary: "", updatedAt: 0 };

/** Storage key for a website (its origin only, never the full address). */
function keyFor(url: string): string | null {
  try {
    return `nudiSite:${new URL(url).origin}`;
  } catch {
    return null;
  }
}

/** What Nudi remembers about this website (last summary, recent questions), if still fresh. */
export async function loadSite(url: string): Promise<SiteMemory> {
  const key = keyFor(url);
  if (!key) return { ...EMPTY };
  const stored = await chrome.storage.local.get(key).catch(() => ({}) as Record<string, unknown>);
  const memory = { ...EMPTY, ...(stored[key] as Partial<SiteMemory> | undefined) };
  const fresh = memory.questions.filter((item) => Date.now() - item.at < KEEP_MS);
  // A website not used for a week starts over, goal included.
  return Date.now() - memory.updatedAt < KEEP_MS ? { ...memory, questions: fresh } : { ...EMPTY };
}

/** Changes what is remembered about a website and saves it. */
async function save(url: string, change: (memory: SiteMemory) => SiteMemory): Promise<SiteMemory> {
  const key = keyFor(url);
  const memory = { ...change(await loadSite(url)), updatedAt: Date.now() };
  if (key) await chrome.storage.local.set({ [key]: memory }).catch(() => {});
  return memory;
}

/** Keep a question and its answer (cleaned first). Her first question here becomes her goal. */
export function rememberQuestion(url: string, item: Omit<AskedQuestion, "at">): Promise<SiteMemory> {
  const clean = { ...item, question: redactText(item.question), answer: redactText(item.answer), at: Date.now() };
  return save(url, (memory) => ({
    ...memory,
    goal: memory.goal || clean.question,
    goalSetAt: memory.goal ? memory.goalSetAt : clean.at,
    questions: [...memory.questions, clean].slice(-MAX_QUESTIONS),
  }));
}

/**
 * She followed a link from one website to another (Hassan -> Ahara): carry her goal
 * along, but only if she set it there recently and this website has no goal yet.
 */
export async function carryGoal(fromUrl: string, toUrl: string): Promise<void> {
  if (keyFor(fromUrl) === keyFor(toUrl)) return;
  const from = await loadSite(fromUrl);
  if (!from.goal || Date.now() - from.goalSetAt > JOURNEY_MS) return;
  await save(toUrl, (memory) => (memory.goal ? memory : { ...memory, goal: from.goal, goalSetAt: from.goalSetAt }));
}

/** Remembers the page summary (private numbers hidden). */
export function rememberSummary(url: string, summary: string): Promise<SiteMemory> {
  return save(url, (memory) => ({ ...memory, summary: redactText(summary) }));
}

/** Forgets everything remembered about this website. */
export async function forgetSite(url: string): Promise<void> {
  const key = keyFor(url);
  if (key) await chrome.storage.local.remove(key).catch(() => {});
}

/** The last few questions on this website, sent with a new one so follow-ups make sense. */
export function historyOf(memory: SiteMemory): AskHistoryItem[] {
  return memory.questions.slice(-HISTORY_SENT).map(({ question, answer }) => ({ question, answer }));
}
