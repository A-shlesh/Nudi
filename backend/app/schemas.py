"""
The shapes of the data that the extension and the backend send to each other.
FastAPI uses these classes to check every request and response.
"""

from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, Field

# Which AI answered. "ollama" runs on this computer; "mock" = Nudi's offline rules.
AiMode = Literal["ollama", "gemini", "groq", "bedrock", "mock"]
SpeechLanguage = Literal["en", "kn", "hi"]
VoiceChoice = Literal["female", "male"]
# How Nudi decided (C7): its own fixed rules, the AI, or a family member.
DecidedBy = Literal["rules", "ai", "family"]


class PageElement(BaseModel):
    """One clickable thing on the page (button, link, or form field)."""

    id: str  # Nudi's own id, so the extension can find the element again
    kind: Literal["button", "link", "input", "select"]
    label: str = Field(max_length=200)
    # Optional, so older extensions still work:
    section: str = Field(default="", max_length=200)  # nearest heading above, e.g. "Amendment Requests Status"
    nearby: str = Field(default="", max_length=300)  # short visible text around it, private data removed


class PageSnapshot(BaseModel):
    """A cleaned-up summary of the page. Passwords, OTPs and card data are already removed."""

    url: str
    title: str = ""
    text: str = Field(default="", max_length=15000)  # visible text, shortened (Ask can search all of it)
    elements: list[PageElement] = Field(default_factory=list, max_length=150)


class Action(BaseModel):
    """One big button to show in the Action View."""

    element_id: str
    label: str  # simple words, e.g. "Pay the electricity bill"
    is_payment: bool = False  # if True, the extension MUST ask before clicking


class PageWarning(BaseModel):
    """A scam or dark-pattern warning to show the user."""

    level: Literal["info", "caution", "danger"]
    message: str
    source: DecidedBy = "rules"  # Nudi's own rules, an extra AI warning, or family


class Decision(BaseModel):
    """What Nudi should do about paying on this page. One of three, from mild to strict:
      watch       nothing worrying: the normal "Check before you pay" question
      ask_family  paying here needs a second person: Nudi suggests asking family first
      block       looks like a scam: Nudi blocks the payment (family can unlock it)
    Nudi's rules decide first; the AI can only make the decision STRICTER, never milder.
    """

    action: Literal["watch", "ask_family", "block"] = "watch"
    reasons: list[str] = Field(default_factory=list, max_length=3)
    source: DecidedBy = "rules"


class SimplifyResponse(BaseModel):
    """The Action View: a summary, big choices, warnings and the payment decision."""
    summary: str  # one or two short sentences: "This page lets you ..."
    actions: list[Action]
    warnings: list[PageWarning]
    decision: Decision = Field(default_factory=Decision)
    mode: AiMode  # which AI answered ("mock" = offline rules)


class AskHistoryItem(BaseModel):
    """One earlier question on the same website, and Nudi's answer to it."""

    # Shortened, never refused: one long old answer must not break every later question.
    question: Annotated[str, AfterValidator(lambda text: text[:300])]
    answer: Annotated[str, AfterValidator(lambda text: text[:1000])]


class AskRequest(BaseModel):
    """A question the user typed or spoke about the current page."""

    question: str = Field(max_length=300)
    page: PageSnapshot
    language: SpeechLanguage = "en"
    english_question: str = Field(default="", max_length=300)
    # Optional: the last 5 questions on this website, oldest first, so follow-ups make sense.
    history: list[AskHistoryItem] = Field(default_factory=list, max_length=5)


class SearchQuestion(BaseModel):
    """A question to translate to English for searching the page."""
    question: str = Field(max_length=300)


class ClarifyChoice(BaseModel):
    """One button under a clarifying question."""

    label: str  # exactly as on the page, e.g. "Amendment Requests Status"
    element_id: str  # the element this choice points at


class Clarify(BaseModel):
    """A short question back when several links fit, instead of guessing."""

    question: str  # e.g. "Which of these do you mean?"
    choices: list[ClarifyChoice] = Field(min_length=2, max_length=4)


class AskResponse(BaseModel):
    """The answer to an "Ask Nudi" question."""
    answer: str
    mode: AiMode
    decided_by: Literal["rules", "ai"]  # C7: Nudi's own rules (also offline) or the AI
    element_id: str | None = None  # the element the answer points at (to highlight), if any
    source: str | None = None  # a short quote from the page that the answer is based on
    clarify: Clarify | None = None  # set when Nudi asks back; then element_id and source are None


class ExplainRequest(BaseModel):
    """Text the user selected on a page and asked Nudi to explain."""

    text: str = Field(min_length=1, max_length=500)
    page_title: str = Field(default="", max_length=200)
    language: SpeechLanguage = "en"


class ExplainResponse(BaseModel):
    """The simple explanation of the selected text."""
    explanation: str
    mode: AiMode


class SpeakRequest(BaseModel):
    """Text to read aloud."""
    text: str = Field(max_length=1000)
    language: SpeechLanguage = "en"
    voice: VoiceChoice = "female"


# ---------- Domain trust check ----------


class TrustRequest(BaseModel):
    """A website to check, and what the page asks for (payment, password)."""
    url: str
    has_payment: bool = False  # the page has a pay/buy button
    has_login: bool = False  # the page asks for a password
    # Only used for demo pages on localhost (see domain_trust.py).
    demo_domain: str | None = Field(default=None, max_length=253)
    demo_age_days: int | None = None
    language: SpeechLanguage = "en"  # the language of the reasons


class TrustReason(BaseModel):
    """One reason behind the trust score, with a machine code and a plain sentence."""
    code: str
    message_simple: str


class TrustResponse(BaseModel):
    """The website check: score 0-100, level, reasons, age and the real brand domain if it is a lookalike."""
    domain: str
    trust_score: int = Field(ge=0, le=100)
    level: Literal["safe", "caution", "danger"]
    reasons: list[TrustReason]
    domain_age_days: int | None
    lookalike_of: str | None
    https: bool


class ReadmeImproveRequest(BaseModel):
    """The README generator dashboard's facts and draft sections, to be reworded by the AI."""

    problem: str = Field(default="", max_length=4000)
    categories: list[str] = Field(default_factory=list, max_length=6)
    stack: list[str] = Field(default_factory=list, max_length=40)
    features: list[str] = Field(default_factory=list, max_length=40)
    sections: dict[str, str] = Field(max_length=12)  # section title -> the rules' draft markdown
    guides: dict[str, str] = Field(default_factory=dict, max_length=12)  # section title -> what to write there


class ReadmeImproveResponse(BaseModel):
    """The README sections the AI rewrote."""
    sections: dict[str, str]  # only the sections the AI rewrote well; the rest keep the rules' draft
    mode: AiMode
