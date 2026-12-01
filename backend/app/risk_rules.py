"""
Simple, rule-based checks for scams and dark patterns.

These rules always run, even when the AI model is off, so the user is
protected in every mode. Each rule is a list of phrases plus the warning to
show when one of those phrases appears on the page.
"""

import re
from urllib.parse import urlparse

from .rule_text import say
from .schemas import Decision, PageSnapshot, PageWarning, SpeechLanguage

# (phrases to look for, warning level, the message's key in rule_text.py)
_TEXT_RULES = [
    (
        ["hurry", "only a few left", "offer ends in", "expires in", "last chance", "act now"],
        "caution",
        "rush",
    ),
    (
        ["you have won", "lottery", "lucky winner", "claim your prize", "free gift"],
        "danger",
        "prize",
    ),
    (
        ["kyc", "account will be blocked", "account suspended", "verify your account immediately"],
        "danger",
        "kyc",
    ),
    (
        ["share otp", "tell us the otp", "enter otp to receive"],
        "danger",
        "otp_receive",
    ),
    (
        ["remote access", "anydesk", "teamviewer", "quick support"],
        "danger",
        "screen_share",
    ),
    (
        ["protection plan added", "insurance added", "donation added", "tip added"],
        "caution",
        "extra",
    ),
    (
        ["no, i don't want to save", "no thanks, i prefer paying more"],
        "info",
        "guilt",
    ),
]

# Words that mean a button will spend money. Used to force a confirmation.
# Matched as whole words, so "pay" does not match "display".
PAYMENT_WORDS = [
    "pay", "payment", "buy", "checkout", "check out", "place order", "purchase",
    "subscribe", "donate", "transfer", "send money", "confirm order",
]
_PAYMENT_PATTERN = re.compile(r"\b(?:" + "|".join(PAYMENT_WORDS) + r")\b", re.IGNORECASE)

# Kannada and Hindi words for "payment" / "pay". Plain substring check, because
# word boundaries (\b) do not work well with these scripts.
NATIVE_PAYMENT_WORDS = ["ಪಾವತಿ", "भुगतान", "पे करें"]

# Hosts that are your own computer (fine to use without https while testing).
_LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}


def is_payment_label(label: str) -> bool:
    """True if a button label sounds like it will spend money."""
    if _PAYMENT_PATTERN.search(label):
        return True
    return any(word in label for word in NATIVE_PAYMENT_WORDS)


def check_page(page: PageSnapshot, language: SpeechLanguage = "en") -> list[PageWarning]:
    """Return every warning that matches this page, in the chosen language."""
    warnings: list[PageWarning] = []
    text = f"{page.title} {page.text}".lower()

    for phrases, level, key in _TEXT_RULES:
        if any(phrase in text for phrase in phrases):
            warnings.append(PageWarning(level=level, message=say(language, key)))

    # A page without https is not safe for payments.
    # We compare the exact host name, so "localhost.evil.com" is NOT treated as local.
    url = urlparse(page.url)
    if url.scheme == "http" and url.hostname not in _LOCAL_HOSTS:
        warnings.append(PageWarning(level="danger", message=say(language, "no_https_page")))

    return warnings


# ---------------------------------------------------------------------------
# The payment decision: watch < ask_family < block
# ---------------------------------------------------------------------------

STRICTNESS = {"watch": 0, "ask_family": 1, "block": 2}


def rules_decision(warnings: list[PageWarning]) -> Decision:
    """Nudi's own decision from its rule warnings. A danger sign on the page means
    "ask family before paying". Blocking is left to the website trust check
    (a scam WEBSITE) or a clear AI decision."""
    danger = [w.message for w in warnings if w.level == "danger" and w.source == "rules"]
    if danger:
        return Decision(action="ask_family", reasons=danger[:3], source="rules")
    return Decision()


def stricter(rules: Decision, ai: Decision | None) -> Decision:
    """The AI may only make the decision stricter. On a tie, Nudi's own rules win."""
    if ai is None or STRICTNESS[ai.action] <= STRICTNESS[rules.action]:
        return rules
    return ai
