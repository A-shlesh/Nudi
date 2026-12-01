// Shared data shapes. The backend ones match backend/app/schemas.py.

export interface PageElement {
  id: string;
  kind: "button" | "link" | "input" | "select";
  label: string;
  section?: string; // nearest heading or menu title above it, e.g. "e-Status › Amendment Requests Status"
  nearby?: string; // short visible text around it, private data removed
}

export interface PageSnapshot {
  url: string;
  title: string;
  text: string;
  elements: PageElement[];
}

export interface Action {
  element_id: string;
  label: string;
  is_payment: boolean;
}

export interface PageWarning {
  level: "info" | "caution" | "danger";
  message: string;
  source?: DecidedBy; // "ai" = an extra warning from the AI, on top of Nudi's rules
}

/** Which AI answered. "ollama" runs on this computer; "mock" = Nudi's offline rules. */
export type AiMode = "ollama" | "gemini" | "groq" | "bedrock" | "mock";
/** Who made a finding, answer or decision: Nudi's own rules, the AI, or family. */
export type DecidedBy = "rules" | "ai" | "family";
export type SpeechLanguage = "en" | "kn" | "hi";
export type VoiceChoice = "female" | "male";

/**
 * What Nudi does if the user tries to pay on this page (mild to strict):
 *   watch       the normal "Check before you pay" question
 *   ask_family  Nudi suggests asking family first; paying alone needs the slow "pay anyway"
 *   block       payment is blocked; family can unlock it, or the slow "pay anyway"
 * Nudi's rules decide; the AI can only make it stricter.
 */
export interface Decision {
  action: "watch" | "ask_family" | "block";
  reasons: string[];
  source: DecidedBy;
}

export interface SimplifyResponse {
  summary: string;
  actions: Action[];
  warnings: PageWarning[];
  decision: Decision;
  mode: AiMode;
}

export interface AskResponse {
  answer: string;
  mode: AiMode;
  decided_by?: "rules" | "ai";
  element_id?: string | null; // the button or link the answer points at
  source?: string | null; // a short quote from the page the answer is based on
  clarify?: Clarify | null; // set when Nudi asks back; then element_id and source are null
}

/** A short question back when several links fit, with one button per choice. */
export interface Clarify {
  question: string;
  choices: ClarifyChoice[]; // 2 to 4
}

export interface ClarifyChoice {
  label: string; // exactly as on the page
  element_id: string;
}

/** An earlier question on the same website, sent so follow-ups make sense. */
export interface AskHistoryItem {
  question: string;
  answer: string;
}

export interface ExplainResponse {
  explanation: string;
  mode: AiMode;
}

// ---------- Domain trust check ----------

export interface TrustReason {
  code: string;
  message_simple: string;
}

export interface TrustResult {
  domain: string;
  trust_score: number; // 0 (very risky) to 100 (very safe)
  level: "safe" | "caution" | "danger";
  reasons: TrustReason[];
  domain_age_days: number | null;
  lookalike_of: string | null;
  https: boolean;
}

export interface TrustRequest {
  url: string;
  has_payment: boolean;
  has_login: boolean;
  demo_domain: string | null; // only used on localhost demo pages
  demo_age_days: number | null;
  language?: SpeechLanguage; // the language of the reasons
}

// ---------- Family Connect ----------

export interface FamilyHelper {
  id: string;
  name: string; // e.g. "Sushant"
  status: "request" | "connected"; // "request" = waiting for her to tap Allow
}

export interface FamilyState {
  familyId: string | null;
  elderToken: string | null;
  elderName: string;
  sharingOn: boolean;
  helpers: FamilyHelper[];
  status: "none" | "paired"; // "paired" = at least one helper is connected
  familyName: string | null; // the one connected helper's name; null when there are several
}

/** A single-use invite: shown as a QR code and sent on WhatsApp. */
export interface FamilyInvite {
  inviteUrl: string;
  qrImage: string; // a data: URL of an SVG
  expiresAt: number; // ms since 1970
}

export interface FamilyQuestion {
  id: string;
  at: number;
  question: string;
  site: string | null;
  summary: string;
  language: SpeechLanguage;
  reply: string | null;
  replied_at?: number;
  replied_by?: string;
  quick?: "wait_call" | "yes_fine" | "no_dont"; // set when family tapped a one-tap reply
}

export interface FamilyInbox {
  questions: FamilyQuestion[];
  calls: { name: string; number: string }[]; // the person who answered last comes first
}

export type ApprovalStatus = "pending" | "approved" | "blocked";
export interface ApprovalReply {
  status: ApprovalStatus;
  decidedBy: string | null;
  quick?: "wait_call";
}

// ---------- Messages to the background worker ----------

export type BackgroundRequest =
  | { type: "simplify"; page: PageSnapshot; language?: SpeechLanguage }
  | { type: "ask"; question: string; englishQuestion?: string; page: PageSnapshot; language?: SpeechLanguage; history?: AskHistoryItem[] }
  | { type: "search-question"; question: string }
  | { type: "transcribe"; audioUrl: string; language: string }
  | { type: "explain"; text: string; pageTitle: string; language?: SpeechLanguage }
  | { type: "trust"; request: TrustRequest }
  | { type: "speak"; text: string; language?: SpeechLanguage; voice?: VoiceChoice }
  | { type: "health" }
  | { type: "voice:claim"; id: string }
  | { type: "family:state" }
  | { type: "family:history" }
  | { type: "family:safety"; fresh?: boolean }
  | { type: "family:safety-answer"; kind: "block" | "limit"; id: string; accept: boolean }
  | { type: "family:invite"; elderName: string }
  | { type: "family:answer"; helperId: string; allow: boolean }
  | { type: "family:remove"; helperId: string }
  | { type: "family:sharing"; on: boolean }
  | { type: "family:event"; event: FamilyEvent }
  | {
      type: "family:ask-approval";
      kind: "payment" | "site"; // "site" = "I think this website is fine, please check"
      site: string;
      amount: string | null;
      ageDays: number | null;
    }
  | { type: "family:approval-status"; approvalId: string }
  | { type: "family:questions" }
  | { type: "family:send-question"; id: string; question: string; site: string | null; summary: string; language: SpeechLanguage };

/** The ONLY kinds of things Nudi may share with family. No pages, no typing, no history. */
export type FamilyEvent =
  | { kind: "task_started" }
  | { kind: "warning_shown"; level: "caution" | "danger" }
  | { kind: "addon_removed"; amount_saved: number }
  | { kind: "blocked_site_opened" | "site_reported"; site: string }
  | { kind: "limit_reached"; site: string; amount: number }
  | { kind: "safety_accepted" }
  | { kind: "payment_confirmed"; amount: number | null }
  | { kind: "payment_blocked"; amount: number | null }
  | { kind: "payment_overridden"; amount: number | null };

export interface SafetyBlock {
  id: string;
  site: string;
  added_by: string;
  status: "suggested" | "active";
}

export interface SafetyLimit {
  id: string;
  amount: number;
  set_by: string;
  status: "suggested" | "active";
}

export interface SafetySettings {
  blocked_sites: SafetyBlock[];
  spending_limit: SafetyLimit | null;
  suggested_limit: SafetyLimit | null;
  first_time_check: boolean;
}

// Every reply from the background worker has this shape.
export interface BackgroundReply<T> {
  ok: boolean;
  data?: T;
  error?: string;
}

// ---------- Messages from the side panel to the page (content script) ----------

export interface PageReadResult {
  page: PageSnapshot;
  fixes: string[]; // messages for "Remove it for me" cards, in order
  hasPayment: boolean;
  hasLogin: boolean;
  demoDomain: string | null;
  demoAgeDays: number | null;
  cameFrom: string | null; // the website (origin only) whose link opened this page
}

/** Things the side panel can tell the page to do. */
export type TabRequest =
  | { type: "nudi:read" }
  | { type: "nudi:report" }
  | { type: "nudi:search"; question: string; previousQuestion: string }
  | { type: "nudi:run"; action: Action }
  | { type: "nudi:show-me"; elementId: string; label: string; section?: string }
  | { type: "nudi:fix"; index: number }
  | { type: "nudi:set-trust"; trust: TrustResult | null; decision: Decision | null };
