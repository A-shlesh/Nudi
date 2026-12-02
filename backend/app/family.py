"""Family Connect: invites, helpers, approvals, questions and dashboard feeds.

The elder invites any number of family members with a QR code or a WhatsApp link,
and allows each one. Helpers can see selected activity events, approval details,
and questions the elder explicitly sends with the website domain and a short
summary. Form values, passwords, payment credentials, and full page URLs stay private.
"""

import hashlib
import hmac
import os
import re
import secrets
import time
import uuid
from collections import defaultdict
from typing import Literal, NamedTuple
from urllib.parse import urlparse

import segno
from fastapi import BackgroundTasks, APIRouter, Depends, Header, HTTPException, Request, Response
from pydantic import BaseModel, Field

from .privacy import redact
from .schemas import TrustReason
from .services import ai_features, voice
from .storage import Storage, make_storage
from . import domain_trust
from .trust.domains import registrable_domain

router = APIRouter()
_storage: Storage | None = None

INVITE_SECONDS = 10 * 60
MAX_INVITES = 10  # invites one family can make every 10 minutes
MAX_STARTS = 10  # families one client can create every 10 minutes
WEEK_SECONDS = 7 * 24 * 3600
QUESTION_LIMIT = 5
QUESTION_WINDOW_SECONDS = 60


def storage() -> Storage:
    """Created on first use, so tests can swap it before any request."""
    global _storage
    if _storage is None:
        _storage = make_storage()
    return _storage


def set_storage(new_storage: Storage) -> None:
    """Tests use this to give Family Connect its own empty database."""
    global _storage
    _storage = new_storage


def _now() -> float:
    """The current time in seconds (one place, so tests can fake it)."""
    return time.time()


def _new_id() -> str:
    """Starts with the time, so newer ids sort after older ones."""
    return f"{int(_now() * 1000):013d}-{uuid.uuid4().hex[:8]}"


# ---------------------------------------------------------------------------
# Tokens
#   elder:  <family_id>.elder.<secret>
#   helper: <family_id>.helper.<helper_id>.<secret>
# Only hashes of the secrets are stored.
# ---------------------------------------------------------------------------


def _hash(secret: str) -> str:
    """SHA-256 of a secret. Only hashes are stored, never the tokens themselves."""
    return hashlib.sha256(secret.encode()).hexdigest()


def _same(stored_hash: str | None, secret: str) -> bool:
    """True if the secret matches the stored hash (constant-time compare)."""
    return bool(stored_hash) and hmac.compare_digest(stored_hash, _hash(secret))


def _bearer(authorization: str | None) -> list[str]:
    """The parts of an "Authorization: Bearer a.b.c" header, or 401."""
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Missing token")
    return authorization.removeprefix("Bearer ").split(".")


def elder_family(authorization: str | None = Header(default=None)) -> dict:
    """Dependency for elder-only endpoints: the family record for a valid elder token, else 401."""
    parts = _bearer(authorization)
    family = storage().get_family(parts[0]) if len(parts) == 3 and parts[1] == "elder" else None
    if not family or not _same(family.get("elder_token_hash"), parts[2]):
        raise HTTPException(401, "Bad token")
    return family


class Helper(NamedTuple):
    """A family member making a request: their family record, their id and name."""
    family: dict
    id: str
    name: str


def _any_helper(authorization: str | None = Header(default=None)) -> Helper:
    """A helper who joined, whether or not the elder has allowed them yet."""
    parts = _bearer(authorization)
    family = storage().get_family(parts[0]) if len(parts) == 4 and parts[1] == "helper" else None
    helper = (family or {}).get("helpers", {}).get(parts[2]) if family else None
    if not helper or not _same(helper["token_hash"], parts[3]):
        raise HTTPException(401, "Bad token")  # also: removed or refused by the elder
    return Helper(family, parts[2], helper["name"])


def helper_family(me: Helper = Depends(_any_helper)) -> Helper:
    """A helper the elder has allowed."""
    if me.family["helpers"][me.id]["status"] != "connected":
        raise HTTPException(403, "Waiting for the elder to allow you.")
    return me


def _connected(family: dict) -> list[dict]:
    """The helpers the elder has allowed."""
    return [h for h in family["helpers"].values() if h["status"] == "connected"]


def _sharing(family: dict) -> bool:
    """True when sharing is on AND at least one helper is connected."""
    return family["sharing_on"] and bool(_connected(family))


def _edit(family_id: str, change) -> dict:
    """Every change to a family record goes through here. It re-reads the record and saves it
    in one step, so a request that started earlier can never undo a Remove or a Join."""
    family = storage().update_family(family_id, change)
    if family is None:
        raise HTTPException(404, "No such family.")
    return family


def _my_record(family: dict, me: "Helper") -> dict:
    """This helper in the fresh record. 401 if Ajji removed them in the meantime."""
    if me.id not in family["helpers"]:
        raise HTTPException(401, "Bad token")
    return family["helpers"][me.id]


def _touch(me: Helper) -> None:
    """Remember who answered last, so "Call family" rings them first."""
    def change(family: dict) -> None:
        if me.id in family["helpers"]:  # removed meanwhile: do not bring them back
            family["helpers"][me.id]["last_answer_at"] = _now()

    _edit(me.family["family_id"], change)


# ---------------------------------------------------------------------------
# Family Connect: start, invite, join, allow, remove
# ---------------------------------------------------------------------------


class StartRequest(BaseModel):
    """Body of /family/start."""
    elder_name: str = Field(default="Ajji", min_length=1, max_length=40)


class JoinRequest(BaseModel):
    """Body of /family/join: the invite from the QR link and the helper's name."""
    invite: str = Field(min_length=10, max_length=100)  # <family_id>.<secret>, from the QR link
    name: str = Field(default="Sushant", min_length=1, max_length=40)


class AnswerRequest(BaseModel):
    """The elder allows (true) or refuses (false) a helper who asked to join."""
    allow: bool


class SharingRequest(BaseModel):
    """The elder turns sharing on or off."""
    on: bool


# client address or family id -> recent times (stops someone filling the database)
_recent: dict[str, list[float]] = defaultdict(list)


def reset_rate_limit() -> None:
    """Tests use this to start each test with no recent tries."""
    _recent.clear()


def _limit(key: str, most: int) -> None:
    """Allows at most `most` calls per `key` every 10 minutes, else 429."""
    _recent[key] = [t for t in _recent[key] if _now() - t < INVITE_SECONDS] + [_now()]
    if len(_recent[key]) > most:
        raise HTTPException(429, "Too many tries. Please wait 10 minutes.")


def _public_url(request: Request) -> str:
    """Where a phone can reach this backend. Set NUDI_PUBLIC_URL (start.sh --lan does) for phones."""
    return (os.getenv("NUDI_PUBLIC_URL") or str(request.base_url)).rstrip("/")


def _state(family: dict) -> dict:
    """What the elder's side panel shows."""
    return {
        "family_id": family["family_id"],
        "elder_name": family["elder_name"],
        "sharing_on": family["sharing_on"],
        "helpers": [
            {"id": helper_id, "name": h["name"], "status": h["status"]}
            for helper_id, h in sorted(family["helpers"].items(), key=lambda item: item[1]["joined_at"])
        ],
    }


def new_family(elder_name: str) -> tuple[dict, str]:
    """A new family record (not saved yet) and the elder's token."""
    family_id = uuid.uuid4().hex[:12]
    secret = secrets.token_urlsafe(24)
    family = {
        "family_id": family_id,
        "elder_name": elder_name.strip(),
        "sharing_on": True,
        "elder_token_hash": _hash(secret),
        "invites": {},
        "helpers": {},
        "created_at": _now(),
    }
    return family, f"{family_id}.elder.{secret}"


def add_helper(family: dict, name: str, status: str) -> str:
    """Adds a helper to the record (caller saves it) and returns their token."""
    helper_id = "h_" + secrets.token_hex(3)
    secret = secrets.token_urlsafe(24)
    family["helpers"][helper_id] = {
        "name": name.strip(), "token_hash": _hash(secret), "status": status,
        "call_number": None, "joined_at": _now(),
    }
    return f"{family['family_id']}.helper.{helper_id}.{secret}"


@router.post("/family/start")
def start(body: StartRequest, request: Request):
    """Called once, the first time she opens Add family."""
    _limit(request.client.host if request.client else "unknown", MAX_STARTS)
    if demo_on() and storage().get_family(DEMO_FAMILY_ID):
        return _demo_elder_token(body.elder_name)
    family, elder_token = new_family(body.elder_name)
    storage().put_family(family)
    return {"family_id": family["family_id"], "elder_token": elder_token}


@router.post("/family/invite")
def invite(request: Request, family: dict = Depends(elder_family)):
    """A single-use link for 10 minutes. The secret sits after the # so it never reaches server logs."""
    _limit("invite#" + family["family_id"], MAX_INVITES)
    secret = secrets.token_urlsafe(24)

    def change(fresh: dict) -> None:
        fresh["invites"] = {h: i for h, i in fresh.get("invites", {}).items() if i["expires_at"] > _now()}
        fresh["invites"][_hash(secret)] = {"expires_at": _now() + INVITE_SECONDS}

    _edit(family["family_id"], change)
    url = f"{_public_url(request)}/dashboard/#join={family['family_id']}.{secret}"
    return {
        "invite_url": url,
        "qr_image": segno.make(url, error="m").svg_data_uri(scale=6, border=2, dark="#123e37"),
        "expires_in_seconds": INVITE_SECONDS,
    }


@router.post("/family/join")
def join(body: JoinRequest):
    """A helper joins with a single-use invite. They wait in "request" until the elder taps Allow."""
    family_id, _, secret = body.invite.partition(".")
    expired = HTTPException(404, "This invite has expired or was already used.")
    tokens: list[str] = []

    def change(family: dict) -> None:
        found = family.get("invites", {}).pop(_hash(secret), None)  # saved without it: works only once
        if not found or found["expires_at"] < _now():
            raise expired
        tokens.append(add_helper(family, body.name, "request"))  # she still has to tap Allow

    if not secret:
        raise expired
    try:
        family = _edit(family_id, change)
    except HTTPException as error:
        raise expired if error.status_code == 404 else error
    # change() runs again if DynamoDB saw a conflict: only the last token was saved.
    return {"family_id": family_id, "helper_token": tokens[-1], "elder_name": family["elder_name"]}


@router.get("/family/state")
def state(family: dict = Depends(elder_family)):
    """The elder's view: family id, name, sharing on or off, and every helper with their status."""
    return _state(family)


@router.post("/family/helpers/{helper_id}/answer")
def answer(helper_id: str, body: AnswerRequest, family: dict = Depends(elder_family)):
    """The elder allows or refuses a helper who is waiting."""
    def change(fresh: dict) -> None:
        helper = fresh["helpers"].get(helper_id)
        if not helper or helper["status"] != "request":
            raise HTTPException(409, "Nobody is waiting to connect.")
        if body.allow:
            helper["status"] = "connected"
        else:
            del fresh["helpers"][helper_id]  # their token stops working

    fresh = _edit(family["family_id"], change)
    if body.allow:
        _store_event(fresh, {"kind": "helper_joined", "name": fresh["helpers"][helper_id]["name"]})
    return _state(fresh)


@router.delete("/family/helpers/{helper_id}")
def remove_helper(helper_id: str, family: dict = Depends(elder_family)):
    """Cuts off only this person, at once."""
    removed: list[dict] = []

    def change(fresh: dict) -> None:
        if helper_id not in fresh["helpers"]:
            raise HTTPException(404, "No such person.")
        removed.append(fresh["helpers"].pop(helper_id))

    fresh = _edit(family["family_id"], change)
    if removed[0]["status"] == "connected":
        _store_event(fresh, {"kind": "helper_removed", "name": removed[0]["name"]})
    return _state(fresh)


@router.get("/family/me")
def me(helper: Helper = Depends(_any_helper)):
    """The dashboard polls this while waiting for Allow."""
    return {
        "family_id": helper.family["family_id"],
        "elder_name": helper.family["elder_name"],
        "name": helper.name,
        "status": helper.family["helpers"][helper.id]["status"],
    }


@router.post("/family/sharing")
def set_sharing(body: SharingRequest, family: dict = Depends(elder_family)):
    """The elder pauses or resumes sharing. Family sees a short note either way."""
    if _sharing(family) and not body.on:
        _store_event(family, {"kind": "sharing_paused"})  # the last thing family sees
    _edit(family["family_id"], lambda fresh: fresh.update(sharing_on=body.on))
    if body.on:
        _store_event(family, {"kind": "sharing_resumed"})
    return {"sharing_on": body.on}


# ---------------------------------------------------------------------------
# Demo mode: NUDI_DEMO_FAMILY=1 makes a family with Sushant already connected
# ---------------------------------------------------------------------------

DEMO_FAMILY_ID = "demofamily01"


def demo_on() -> bool:
    """True when NUDI_DEMO_FAMILY=1 (a ready-made demo family for the stage demo)."""
    return os.getenv("NUDI_DEMO_FAMILY") == "1"


def setup_demo(public_url: str) -> str:
    """Creates (or refreshes) the demo family and returns Sushant's dashboard link.
    Local only: each run gives Sushant a new token, so main.py never calls this on AWS Lambda."""
    family = storage().get_family(DEMO_FAMILY_ID)
    if not family:
        family, _ = new_family("Ajji")
        family["family_id"] = DEMO_FAMILY_ID
    family["helpers"] = {h: v for h, v in family["helpers"].items() if v["name"] != "Sushant"}
    token = add_helper(family, "Sushant", "connected")
    storage().put_family(family)
    return f"{public_url.rstrip('/')}/dashboard/#helper={token}"


def _demo_elder_token(elder_name: str) -> dict:
    """In demo mode the side panel joins the demo family instead of making a new one."""
    secret = secrets.token_urlsafe(24)
    _edit(DEMO_FAMILY_ID, lambda family: family.update(elder_name=elder_name.strip(), elder_token_hash=_hash(secret)))
    return {"family_id": DEMO_FAMILY_ID, "elder_token": f"{DEMO_FAMILY_ID}.elder.{secret}"}


# ---------------------------------------------------------------------------
# Events (only these kinds can ever be stored)
# ---------------------------------------------------------------------------


class EventIn(BaseModel):
    """One small activity event from the extension. Only these kinds and fields can ever be stored."""
    kind: Literal[
        "task_started", "warning_shown", "addon_removed", "payment_confirmed", "payment_blocked",
        "payment_overridden",  # the elder chose "pay anyway" after Nudi's warning and wait
        "blocked_site_opened", "limit_reached", "site_reported", "safety_accepted",
    ]
    level: Literal["caution", "danger"] | None = None
    amount: float | None = Field(default=None, ge=0, le=10_000_000)
    amount_saved: float | None = Field(default=None, ge=0, le=10_000_000)
    site: str | None = Field(default=None, max_length=253)


def _store_event(family: dict, fields: dict) -> None:
    """Saves one event with a new time-sorted id."""
    storage().add_event(family["family_id"], {"id": _new_id(), "at": _now(), **fields})


@router.post("/events")
def log_event(body: EventIn, family: dict = Depends(elder_family)):
    """Stores an event for the family feed, only while sharing is on. The site is kept only for a few kinds."""
    if not _sharing(family):
        return {"stored": False}  # sharing paused or nobody connected: store nothing
    fields = body.model_dump(exclude_none=True, exclude={"site"})
    if body.site and body.kind in ("blocked_site_opened", "site_reported", "limit_reached"):
        fields["site"] = body.site if body.site == "localhost" else _clean_site(body.site)
    _store_event(family, fields)
    return {"stored": True}


# Keep these family-specific rules aligned with redactFamilyText in the extension.
_FAMILY_SECRET = r"(?:\b(?:password|passcode|otp|pin|cvv|cvc)\b|ಪಾಸ್‌?ವರ್ಡ್|ಒಟಿಪಿ|ಪಿನ್|पासवर्ड|ओटीपी|पिन)"
_FAMILY_PRIVATE = re.compile(
    rf"{_FAMILY_SECRET}(?:\s+(?:is|ಹೀಗಿದೆ|है)\s+|\s*[:=]\s*|\s+(?=\d))[\w@!$%*+./-]+"
    r"|(?<!\d)\d{3,8}(?=[^\d\n]{0,20}(?:\botp\b|\bpin\b|\bcvv\b|\bcvc\b|ಒಟಿಪಿ|ಪಿನ್|ओटीपी|पिन))"
    r"|(?<!\d)\d(?:[\s-]?\d){5,}(?!\d)",
    re.IGNORECASE,
)
_FAMILY_URL = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_AMOUNT = r"\d{1,9}(?:\.\d{1,2})?(?!\d|[,.]\d)"
_MONEY = r"(?:\d{1,2}(?:,\d{2}){1,3},\d{3}|\d{1,3}(?:,\d{3}){1,2}|\d{1,9})(?:\.\d{1,2})?(?!\d|[,.]\d)"
_DAY = r"(?:0[1-9]|[12][0-9]|3[01])"
_MONTH = r"(?:0[1-9]|1[0-2])"
_FAMILY_PUBLIC_NUMBER = re.compile(
    rf"(?:₹|\brs\.?(?![a-z])|\binr\b)\s*{_MONEY}"
    rf"|\b(?:pay|costs?|charges?|charged)\s+{_AMOUNT}"
    rf"|\bwants?\s+{_AMOUNT}(?=,?\s+(?:should|do)\s+I\s+pay\b)"
    r"|\bpin(?:\s+code)?\s+[1-9][0-9]{5}(?!\d|[ -]\d)"
    rf"|(?<![\d/-])(?:{_DAY}([/-]){_MONTH}\1[0-9]{{4}}|[0-9]{{4}}-{_MONTH}-{_DAY})(?![\d/-])",
    re.IGNORECASE,
)
_SECRET_BEFORE = re.compile(
    rf"(?:{_FAMILY_SECRET}|\b(?:account|card|aadhaar|aadhar) (?:number|no|id)\b)[^\d.!?;,]{{0,24}}$",
    re.IGNORECASE,
)
_PIN_CONTEXT = re.compile(
    r"\b(?:atm|upi|bank|card|account|security|verification|debit|credit|payment)\b[^\d.!?;,]{0,24}$",
    re.IGNORECASE,
)
_SECRET_AFTER = re.compile(
    rf"^\s+(?:is|was)\s+(?:(?:my|your|their|the)\s+)?(?:(?:bank|card|atm|upi|credit card|debit card)\s+)?{_FAMILY_SECRET}",
    re.IGNORECASE,
)
_FAMILY_MARKER = re.compile(r"[\ue010\ue011]")


# One-tap replies to her questions. They fit any question, not only payments.
_QUICK_REPLIES = {
    "wait_call": {
        "en": "Wait, I'll call you.",
        "kn": "ಸ್ವಲ್ಪ ಕಾಯಿರಿ. ನಾನು ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತೇನೆ.",
        "hi": "थोड़ा इंतज़ार कीजिए, अभी फ़ोन आएगा।",
    },
    "yes_fine": {
        "en": "Yes, that's fine.",
        "kn": "ಹೌದು, ಅದು ಸರಿ ಇದೆ.",
        "hi": "हाँ, यह ठीक है।",
    },
    "no_dont": {
        "en": "No, don't do it.",
        "kn": "ಬೇಡ, ಅದನ್ನು ಮಾಡಬೇಡಿ.",
        "hi": "नहीं, ऐसा मत कीजिए।",
    },
}


class QuestionIn(BaseModel):
    """A question the elder sends to family, with the site name and a short page summary."""
    id: str = Field(pattern=r"^[0-9]{13}-[a-f0-9-]{36}$")
    question: str = Field(min_length=1, max_length=500)
    site: str | None = Field(default=None, max_length=253)
    summary: str = Field(default="", max_length=240)
    language: Literal["en", "kn", "hi"] = "en"


class ReplyIn(BaseModel):
    """A family reply: free text or one of the quick replies."""
    text: str | None = Field(default=None, max_length=500)
    quick: Literal["wait_call", "yes_fine", "no_dont"] | None = None


class CallNumberIn(BaseModel):
    """A helper's phone number for the "Call family" button (international format)."""
    number: str | None = Field(default=None, pattern=r"^\+[1-9][0-9]{7,14}$")


def _calls(family: dict) -> list[dict]:
    """Numbers to call, the person who answered most recently first."""
    people = sorted(_connected(family), key=lambda h: h.get("last_answer_at", 0), reverse=True)
    return [{"name": h["name"], "number": h["call_number"]} for h in people if h["call_number"]]


@router.post("/family/call-number")
def set_call_number(body: CallNumberIn, me: Helper = Depends(helper_family)):
    """Each helper saves their own number."""
    _edit(me.family["family_id"], lambda family: _my_record(family, me).update(call_number=body.number))
    return {"call_number": body.number}


def _shared_text(text: str) -> str:
    """Text that may be shown to family: links, OTPs, PINs, passwords and long numbers are hidden,
    but amounts, dates and postal PIN codes are kept so the message still makes sense.
    """
    text = _FAMILY_URL.sub("[hidden]", _FAMILY_MARKER.sub("", " ".join(text.split())))
    kept: list[tuple[str, str]] = []

    def protect(match: re.Match) -> str:
        value = match.group(0)
        before = text[max(0, match.start() - 60):match.start()]
        if (_SECRET_BEFORE.search(before) or _SECRET_AFTER.match(text[match.end():])
                or (value.lower().startswith("pin") and _PIN_CONTEXT.search(before))):
            return "[hidden]"
        marker = "\ue010" + str(len(kept)).translate("".maketrans("0123456789", "abcdefghij")) + "\ue011"
        kept.append((marker, value))
        return marker

    result = _FAMILY_PRIVATE.sub("[hidden]", redact(_FAMILY_PUBLIC_NUMBER.sub(protect, text)))
    for marker, original in kept:
        result = result.replace(marker, original)
    return result


# ---------------------------------------------------------------------------
# "What Nudi stopped": the list kept in Ajji's browser, shared with the family
# ---------------------------------------------------------------------------


class HistoryItemIn(BaseModel):
    """One entry of the "What Nudi stopped" list."""
    at: int = Field(ge=0)  # time in milliseconds, as the browser keeps it
    site: str = Field(min_length=1, max_length=253)
    what: Literal["scam_site", "stopped", "family_no", "paid_anyway"]
    risk: Literal["danger", "caution"]
    amount: str | None = Field(default=None, max_length=40)
    reasons: list[str] = Field(default_factory=list, max_length=4)


class HistoryIn(BaseModel):
    """The whole "What Nudi stopped" list (at most 30 entries)."""
    items: list[HistoryItemIn] = Field(max_length=30)


@router.post("/family/history")
def share_history(body: HistoryIn, family: dict = Depends(elder_family)):
    """Replace the shared copy with her latest list, so a helper who joins later sees it too."""
    _require_sharing(family)
    items = []
    for item in body.items:
        try:
            site = item.site if item.site == "localhost" else _clean_site(item.site)
        except HTTPException:
            continue  # not a plain website name: leave it out
        items.append(item.model_dump() | {
            "site": site,
            "amount": _shared_text(item.amount) if item.amount else None,
            "reasons": [_shared_text(reason)[:200] for reason in item.reasons],
        })
    _edit(family["family_id"], lambda fresh: fresh.update(history=items))
    return {"stored": len(items)}


def _require_sharing(family: dict) -> None:
    """409 unless sharing is on and someone is connected."""
    if not _sharing(family):
        raise HTTPException(409, "Family sharing is not on.")


def _notify_helpers(tasks: BackgroundTasks, family_id: str) -> None:
    """Sends phone notifications to helpers after the response (never slows the elder down)."""
    from .push import notify

    tasks.add_task(notify, family_id)


@router.post("/family/questions")
def send_question(body: QuestionIn, tasks: BackgroundTasks, family: dict = Depends(elder_family)):
    """The elder asks family a question. At most 5 a minute; sending the same id twice is safe."""
    _require_sharing(family)
    question = _shared_text(body.question)
    if not question.replace("[hidden]", "").strip():
        raise HTTPException(422, "Enter a question without private details.")
    item = {
        "id": body.id,
        "at": _now(),
        "question": question,
        "site": _clean_site(body.site) if body.site and body.site != "localhost" else body.site,
        "summary": _shared_text(body.summary),
        "language": body.language,
        "reply": None,
    }
    db = storage()
    family_id = family["family_id"]
    if db.add_question(family_id, item, since=item["at"] - QUESTION_WINDOW_SECONDS, limit=QUESTION_LIMIT):
        _notify_helpers(tasks, family_id)
        return item
    previous = db.get_question(family_id, body.id)
    if previous:
        return previous
    raise HTTPException(
        429, "Please wait before sending another question.",
        headers={"Retry-After": str(QUESTION_WINDOW_SECONDS)},
    )


@router.get("/family/questions")
def elder_questions(family: dict = Depends(elder_family)):
    """The elder's inbox: her questions with any replies, and who to call (latest answerer first)."""
    connected = bool(_connected(family))
    return {
        "questions": storage().list_questions(family["family_id"]) if connected else [],
        "calls": _calls(family),
    }


@router.post("/family/questions/{question_id}/reply")
def reply_to_question(question_id: str, body: ReplyIn, me: Helper = Depends(helper_family)):
    """A helper replies. The first reply wins; later ones get 409."""
    family = me.family
    _require_sharing(family)
    db = storage()
    family_id = family["family_id"]
    item = db.get_question(family_id, question_id)
    if not item:
        raise HTTPException(404, "No such question.")
    reply = _QUICK_REPLIES[body.quick][item["language"]] if body.quick else _shared_text(body.text or "")
    if not reply.replace("[hidden]", "").strip():
        raise HTTPException(422, "Enter a reply without private details.")
    item.update(reply=reply, replied_at=_now(), replied_by=me.name)
    if body.quick:
        item["quick"] = body.quick  # Nudi offers to close the page after "No, don't do it".
    if not db.reply_to_question(family_id, item):
        raise HTTPException(409, "This question already has a reply.")
    _touch(me)
    return item


# ---------------------------------------------------------------------------
# Approvals
# ---------------------------------------------------------------------------


class ApprovalIn(BaseModel):
    """The elder asks family to check a payment or a website."""
    kind: Literal["payment", "site"] = "payment"
    site: str = Field(max_length=253)
    # Only a money amount such as "₹1,275" or "Rs 500". No other text can get through.
    amount: str | None = Field(default=None, pattern=r"^(₹|Rs\.?|INR)\s?\d[\d,]*(\.\d{1,2})?$")
    age_days: int | None = Field(default=None, ge=0, le=100_000)


class DecisionIn(BaseModel):
    """A helper's answer to an approval: approved or blocked (optionally "wait, I'll call")."""
    decision: Literal["approved", "blocked"]
    quick: Literal["wait_call"] | None = None


def _clean_site(site: str) -> str:
    """Host name only, even if a full address (with path, ?query, #part or user:password@) was sent."""
    try:
        host = (urlparse(site if "://" in site else "//" + site).hostname or "").lower().removeprefix("www.")
    except ValueError:
        host = ""
    if not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", host):
        raise HTTPException(422, "The website must be a plain domain name.")
    return host


def _server_reasons(site: str, age_days: int | None) -> list[TrustReason]:
    """The reasons are written HERE from the domain and its age, never copied from the client,
    so no page text can ever reach the family."""
    _, age_reasons = domain_trust.age_reasons(age_days)
    _, brand_reasons, _ = domain_trust.lookalike_reasons(registrable_domain(site), site)
    return [reason for reason in age_reasons + brand_reasons if reason.code != "OFFICIAL_BRAND"]


def voice_note_text(elder: str, amount: str | None, site: str, age_days: int | None, kind: str = "payment") -> str:
    """The sentence read out to family for an approval request."""
    if kind == "site":
        text = f"{elder} thinks {site} is a real website and asks you to check it"
        if age_days is not None and age_days < 365:
            text += f". It was made {age_days} days ago"
        return text + ". Please look in Nudi."
    money = (amount or "some money").replace("₹", "Rs ")
    text = f"{elder} is trying to pay {money} to {site}"
    if age_days is not None and age_days < 365:
        text += f", a website made {age_days} days ago"
    return text + ". Please check it in Nudi."


@router.post("/approvals")
def create_approval(body: ApprovalIn, tasks: BackgroundTasks, family: dict = Depends(elder_family)):
    """The elder asks family to check a payment or a website. The reasons are written here,
    from the domain and its age only, so no page text can reach the family.
    """
    _require_sharing(family)
    site = _clean_site(body.site)
    reasons = _server_reasons(site, body.age_days)
    amount = body.amount if body.kind == "payment" else None
    text = voice_note_text(family["elder_name"], amount, site, body.age_days, body.kind)
    audio = voice.speak(text)  # None in mock mode: the dashboard reads the text aloud itself
    approval = {
        "id": _new_id(),
        "at": _now(),
        "status": "pending",
        "kind": body.kind,
        "site": site,
        "amount": amount,
        "reasons": [reason.message_simple for reason in reasons],
        "reason_codes": [reason.code for reason in reasons],
        "voice_text": text,
        "voice_b64": audio.hex() if audio else None,  # hex keeps it a plain string
    }
    storage().put_approval(family["family_id"], approval)
    if body.kind == "site":
        _store_event(family, {"kind": "site_check_requested", "site": site})
    else:
        _store_event(family, {"kind": "approval_requested", "amount_text": amount, "site": site})
    _notify_helpers(tasks, family["family_id"])
    return {"approval_id": approval["id"]}


@router.get("/approvals/{approval_id}")
def approval_status(approval_id: str, family: dict = Depends(elder_family)):
    """The elder's extension polls this while waiting for family to answer."""
    approval = storage().get_approval(family["family_id"], approval_id)
    if not approval:
        raise HTTPException(404, "No such request")
    result = {"status": approval["status"], "decided_by": approval.get("decided_by")}
    if approval.get("quick"):
        result["quick"] = approval["quick"]
    return result


@router.post("/approvals/{approval_id}/decision")
def decide(approval_id: str, body: DecisionIn, me: Helper = Depends(helper_family)):
    """Sent to every helper; the first answer wins and the others get 409."""
    family_id = me.family["family_id"]
    approval = storage().get_approval(family_id, approval_id)
    if not approval:
        raise HTTPException(404, "No such request")
    if approval["status"] != "pending":
        raise HTTPException(409, f"{approval.get('decided_by') or 'Someone'} already answered")
    if body.quick and (body.decision != "blocked" or approval.get("kind", "payment") != "payment"):
        raise HTTPException(422, "A call reply must block a payment.")
    update = {**approval, "status": body.decision, "decided_at": _now(), "decided_by": me.name}
    if body.quick:
        update["quick"] = body.quick
    if not storage().decide_approval(family_id, approval, update):
        raise HTTPException(409, "Already answered")
    _touch(me)
    return {"status": body.decision, "decided_by": me.name}


@router.get("/approvals/{approval_id}/voice")
def approval_voice(approval_id: str, me: Helper = Depends(helper_family)):
    """The voice note for an approval, as MP3. 204 = the dashboard reads the text itself."""
    approval = storage().get_approval(me.family["family_id"], approval_id)
    if not approval:
        raise HTTPException(404, "No such request")
    if not approval.get("voice_b64"):
        return Response(status_code=204)  # mock mode: use the browser voice
    return Response(content=bytes.fromhex(approval["voice_b64"]), media_type="audio/mpeg")


# ---------------------------------------------------------------------------
# Family dashboard feed
# ---------------------------------------------------------------------------


def _rupees(value: float | None) -> str:
    """1339 -> "₹1,339" (empty for no amount)."""
    return f"₹{value:,.0f}" if value else ""


def describe(event: dict, elder: str, helper: str) -> tuple[str, str]:
    """(icon name, plain sentence) for one event. The dashboard shows these as they are."""
    kind = event["kind"]
    if kind == "task_started":
        return "task", f"{elder} started a task with Nudi"
    if kind == "warning_shown":
        if event.get("level") == "danger":
            return "danger", f"Nudi warned {elder} about a possible scam"
        return "caution", f"Nudi asked {elder} to be careful on a page"
    if kind == "addon_removed":
        return "saved", f"Nudi removed a sneaky extra and saved {_rupees(event.get('amount_saved')) or 'money'}"
    if kind == "payment_confirmed":
        amount = _rupees(event.get("amount"))
        return "paid", f"{elder} made a payment of {amount} after checking" if amount else f"{elder} made a payment after checking"
    if kind == "payment_blocked":
        amount = _rupees(event.get("amount"))
        return "blocked", f"A payment of {amount} was stopped" if amount else "A payment was stopped"
    if kind == "payment_overridden":
        amount = _rupees(event.get("amount"))
        money = f"a payment of {amount}" if amount else "a payment"
        return "paid", f"{elder} chose to make {money} after Nudi warned them and asked them to wait"
    if kind == "site_check_requested":
        return "ask", f"{elder} asked you to check whether {event.get('site')} is a real website"
    if kind == "approval_requested":
        return "ask", f"{elder} asked you to check a payment of {event.get('amount_text') or 'money'} to {event.get('site')}"
    if kind == "helper_joined":
        return "link", f"{elder} connected {event.get('name') or helper} to Nudi"
    if kind == "helper_removed":
        return "link", f"{elder} removed {event.get('name') or 'a family member'} from Nudi"
    if kind == "sharing_paused":
        return "pause", f"{elder} paused sharing"
    if kind == "sharing_resumed":
        return "link", f"{elder} turned sharing back on"
    return "task", "Nudi activity"


def weekly_summary(events: list[dict]) -> dict:
    """This week's numbers: tasks done, payments stopped and money saved."""
    week = [e for e in events if _now() - e["at"] < WEEK_SECONDS]
    saved = sum(e.get("amount_saved", 0) for e in week if e["kind"] == "addon_removed")
    saved += sum(e.get("amount", 0) for e in week if e["kind"] == "payment_blocked")
    return {
        "tasks_done": sum(1 for e in week if e["kind"] == "task_started"),
        "scams_blocked": sum(1 for e in week if e["kind"] == "payment_blocked"),
        "money_saved": round(saved),
    }


@router.get("/family/{family_id}/feed")
def feed(family_id: str, me: Helper = Depends(helper_family)):
    """Everything the family dashboard shows: questions, pending checks, decisions, events and the weekly numbers."""
    family = me.family
    if family["family_id"] != family_id:
        raise HTTPException(403, "Not your family")
    elder = family["elder_name"]
    events = storage().list_events(family_id)
    approvals = storage().list_approvals(family_id)
    questions = storage().list_questions(family_id)
    return {
        "status": "connected",
        "elder_name": elder,
        "my_name": me.name,
        "helpers": [h["name"] for h in _connected(family)],
        "sharing_on": family["sharing_on"],
        "call_number": family["helpers"][me.id]["call_number"],
        "questions": questions,
        "pending": [
            {k: a[k] for k in ("id", "at", "site", "amount", "reasons", "voice_text")}
            | {"kind": a.get("kind", "payment"), "has_voice": bool(a.get("voice_b64")), "reason_codes": a.get("reason_codes", [])}
            for a in approvals
            if a["status"] == "pending"
        ],
        "decisions": [
            {k: a[k] for k in ("id", "site", "status", "decided_at")}
            | {"kind": a.get("kind", "payment"), "decided_by": a.get("decided_by")}
            for a in approvals if a["status"] != "pending" and "decided_at" in a
        ],
        "events": [
            {k: e[k] for k in ("id", "at", "kind", "amount", "amount_saved", "level", "site", "amount_text") if k in e}
            | {"icon": icon, "text": text}
            for e in events[:50]
            for icon, text in [describe(e, elder, me.name)]
        ],
        "summary": weekly_summary(events),
        "stopped": family.get("history", []) if family["sharing_on"] else [],
    }


# ---------------------------------------------------------------------------
# Weekly digest: a short AI-written note for the family member
# ---------------------------------------------------------------------------

DIGEST_CACHE_SECONDS = 30 * 60
# helper id -> (time written, number of events then, digest, mode)
_digests: dict[str, tuple[float, int, str, str]] = {}


@router.get("/family/{family_id}/digest")
def digest(family_id: str, me: Helper = Depends(helper_family)):
    """Written from the week's numbers and event sentences only (no page content exists to leak).
    Rewritten at most every 30 minutes, or sooner when new events arrive."""
    family = me.family
    if family["family_id"] != family_id:
        raise HTTPException(403, "Not your family")
    events = storage().list_events(family_id)
    cached = _digests.get(me.id)
    if cached and cached[1] == len(events) and _now() - cached[0] < DIGEST_CACHE_SECONDS:
        return {"digest": cached[2], "mode": cached[3]}

    elder, helper = family["elder_name"], me.name
    week = [e for e in events if _now() - e["at"] < WEEK_SECONDS]
    highlights = [describe(e, elder, helper)[1] for e in week]
    text, mode = ai_features.weekly_digest(elder, helper, weekly_summary(events), highlights)
    _digests[me.id] = (_now(), len(events), text, mode)
    return {"digest": text, "mode": mode}
