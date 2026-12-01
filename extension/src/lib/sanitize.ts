// Privacy filter. Runs in the browser BEFORE anything is sent to the backend.
// It decides which form fields are private (passwords, OTPs, card and bank
// details) so we never read their labels or values, and it blanks out
// private-looking data in the page text.

// Whole words that show a field is private. We look for them in the field's
// name, id, placeholder, autocomplete, aria-label and its <label> text.
const PRIVATE_FIELD_WORDS = new Set([
  "password", "passwd", "pwd", "otp", "pin", "cvv", "cvc", "card", "cc",
  "expiry", "iban", "ifsc", "account", "acct", "routing", "upi", "aadhaar",
  "aadhar", "pan", "ssn", "passcode",
]);

/** Split "cardNumber", "card_number" or "one-time-code" into lowercase words. */
function toWords(text: string): string[] {
  return text
    .replace(/([a-z])([A-Z])/g, "$1 $2") // cardNumber -> card Number
    .toLowerCase()
    .split(/[^a-z0-9]+/);
}

/** True if this form field may hold a password, OTP, card or bank detail. */
export function isPrivateField(element: Element): boolean {
  if (element instanceof HTMLInputElement && element.type === "password") {
    return true;
  }
  const labelText =
    element instanceof HTMLInputElement || element instanceof HTMLSelectElement
      ? Array.from(element.labels ?? []).map((label) => label.textContent ?? "").join(" ")
      : "";
  const hints = [
    element.getAttribute("name"),
    element.getAttribute("id"),
    element.getAttribute("placeholder"),
    element.getAttribute("autocomplete"),
    element.getAttribute("aria-label"),
    labelText,
  ].join(" ");

  if (hints.toLowerCase().includes("one-time-code")) return true;
  return toWords(hints).some((word) => PRIVATE_FIELD_WORDS.has(word));
}

// Same patterns as backend/app/privacy.py. Keep the two lists in sync.
const PRIVATE_TEXT_PATTERNS: RegExp[] = [
  /\b(?:\d[ -]?){13,19}\b/g, // card numbers
  /\b\d{4}[ -]\d{4}[ -]\d{4}\b/g, // Aadhaar written as 1234 5678 9012
  /\b[A-Z]{4}0[A-Z0-9]{6}\b/g, // IFSC codes
  /\b[A-Z]{5}\d{4}[A-Z]\b/g, // PAN card numbers
  /\b\d{9,}\b/g, // bank account / Aadhaar-like numbers
  /\b(?:otp|cvv|pin|passcode)\b[^\d\n]{0,20}\d{3,8}/gi, // "Your OTP is 481516"
  /\b\d{4,8}\b(?=[^\d\n]{0,20}\b(?:otp|one[- ]time)\b)/gi, // "481516 is your OTP"
  /\bpassword\s*[:=]\s*\S+/gi, // "password: secret"
];

// Phone and helpline numbers are NOT private: they are public contact details
// on a page, and Nudi needs them to answer "what is the helpline number?".
// So we protect them from the patterns above (which would hide any 9+ digit
// run) and put them back afterwards. Keep in sync with backend/app/privacy.py.
const PHONE_NUMBER =
  // Not part of a longer number: no digit (or digit + space/dash) before it,
  // and no space/dash + digit after it.
  /(?<!\d)(?<!\d[ -])(?:(?:(?:\+91[ -]?|91 |0)?[6-9]\d{4}[ -]?\d{5})|(?:0\d{2,4}[ -]\d{6,8})|(?:1800[ -]?\d{3}[ -]?\d{4}))(?![ -]?\d)/g;

// If one of these words sits just before a number, it is an account, card or
// similar private number, not a phone number.
const PRIVATE_NUMBER_CONTEXT =
  /(?<![A-Za-z0-9])(?:account|a\/c|acct|card|aadhaar|aadhar|otp|pin|cvv|ifsc|upi|pan|password)(?![A-Za-z0-9])/i;
const CONTEXT_CHARS = 25;

/** a, b, ... z, ba, bb ... (letters only, so no pattern above can match it). */
function lettersFor(index: number): string {
  let out = "";
  let n = index;
  do {
    out = String.fromCharCode(97 + (n % 26)) + out;
    n = Math.floor(n / 26);
  } while (n > 0);
  return out;
}

/** Replace private-looking data with [hidden]. Phone numbers are kept. */
export function redactText(text: string): string {
  const phones: string[] = [];
  let result = text.replace(PHONE_NUMBER, (match: string, offset: number) => {
    const before = text.slice(Math.max(0, offset - CONTEXT_CHARS), offset);
    if (PRIVATE_NUMBER_CONTEXT.test(before)) return match;
    phones.push(match);
    return `\u0000PHONE${lettersFor(phones.length - 1)}\u0000`;
  });
  for (const pattern of PRIVATE_TEXT_PATTERNS) {
    result = result.replace(pattern, "[hidden]");
  }
  return result.replace(/\u0000PHONE([a-z]+)\u0000/g, (whole: string, letters: string) => {
    let n = 0;
    for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 97);
    return phones[n] ?? whole;
  });
}

// Family-only exemptions for money, postal codes and dates. Keep in sync with family.py.
const FAMILY_SECRET = String.raw`(?:\b(?:password|passcode|otp|pin|cvv|cvc)\b|ಪಾಸ್‌?ವರ್ಡ್|ಒಟಿಪಿ|ಪಿನ್|पासवर्ड|ओटीपी|पिन)`;
const FAMILY_PRIVATE = new RegExp(
  FAMILY_SECRET + String.raw`(?:\s+(?:is|ಹೀಗಿದೆ|है)\s+|\s*[:=]\s*|\s+(?=\p{Nd}))[\p{L}\p{M}\p{N}_@!$%*+./-]+` +
  String.raw`|(?<!\p{Nd})\p{Nd}{3,8}(?=[^\p{Nd}\n]{0,20}(?:\botp\b|\bpin\b|\bcvv\b|\bcvc\b|ಒಟಿಪಿ|ಪಿನ್|ओटीपी|पिन))` +
  String.raw`|(?<!\p{Nd})\p{Nd}(?:[\s-]?\p{Nd}){5,}(?!\p{Nd})`,
  "giu",
);
const AMOUNT = String.raw`\p{Nd}{1,9}(?:\.\p{Nd}{1,2})?(?!\p{Nd}|[,.]\p{Nd})`;
const MONEY = String.raw`(?:\p{Nd}{1,2}(?:,\p{Nd}{2}){1,3},\p{Nd}{3}|\p{Nd}{1,3}(?:,\p{Nd}{3}){1,2}|\p{Nd}{1,9})(?:\.\p{Nd}{1,2})?(?!\p{Nd}|[,.]\p{Nd})`;
const DAY = "(?:0[1-9]|[12][0-9]|3[01])";
const MONTH = "(?:0[1-9]|1[0-2])";
const FAMILY_PUBLIC_NUMBER = new RegExp(
  String.raw`(?:₹|\brs\.?(?![a-z])|\binr\b)\s*` + MONEY +
  String.raw`|\b(?:pay|costs?|charges?|charged)\s+` + AMOUNT +
  String.raw`|\bwants?\s+` + AMOUNT + String.raw`(?=,?\s+(?:should|do)\s+I\s+pay\b)` +
  String.raw`|\bpin(?:\s+code)?\s+[1-9][0-9]{5}(?!\p{Nd}|[ -]\p{Nd})` +
  String.raw`|(?<![\p{Nd}/-])(?:` + DAY + "([/-])" + MONTH + String.raw`\1[0-9]{4}|[0-9]{4}-` +
  MONTH + "-" + DAY + String.raw`)(?![\p{Nd}/-])`,
  "giu",
);
const SECRET_BEFORE = new RegExp(
  "(?:" + FAMILY_SECRET + String.raw`|\b(?:account|card|aadhaar|aadhar) (?:number|no|id)\b)[^\p{Nd}.!?;,]{0,24}$`,
  "iu",
);
const PIN_CONTEXT = /\b(?:atm|upi|bank|card|account|security|verification|debit|credit|payment)\b[^\p{Nd}.!?;,]{0,24}$/iu;
const SECRET_AFTER = new RegExp(
  String.raw`^\s+(?:is|was)\s+(?:(?:my|your|their|the)\s+)?(?:(?:bank|card|atm|upi|credit card|debit card)\s+)?` +
  FAMILY_SECRET,
  "iu",
);

/** Scrub question and summary text before sharing with family. */
export function redactFamilyText(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim().replace(/[\uE010\uE011]/g, "")
    .replace(/(?:https?:\/\/|www\.)\S+/giu, "[hidden]");
  const kept: [string, string][] = [];
  const protectedText = clean.replace(FAMILY_PUBLIC_NUMBER, (match: string, _dateSeparator: string, offset: number) => {
    const before = clean.slice(Math.max(0, offset - 60), offset);
    if (SECRET_BEFORE.test(before) || SECRET_AFTER.test(clean.slice(offset + match.length)) ||
        (/^pin/i.test(match) && PIN_CONTEXT.test(before))) return "[hidden]";
    const marker = "\uE010" + lettersFor(kept.length) + "\uE011";
    kept.push([marker, match]);
    return marker;
  });
  const redacted = redactText(protectedText).replace(FAMILY_PRIVATE, "[hidden]");
  return kept.reduce((result, [marker, original]) => result.replaceAll(marker, original), redacted);
}
