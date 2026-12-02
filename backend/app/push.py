"""Register dashboard devices and deliver generic family notifications."""

import json
import logging
import os
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from pywebpush import WebPushException, webpush
from requests import Session

from .family import Helper, _edit, _my_record, _sharing, helper_family, storage

router = APIRouter(prefix="/family/push")
_logger = logging.getLogger(__name__)
_hosts = {"fcm.googleapis.com", "updates.push.services.mozilla.com"}
_languages = {
    "en": "Ajji needs your help",
    "kn": "ಅಜ್ಜಿಗೆ ನಿಮ್ಮ ಸಹಾಯ ಬೇಕು",
    "hi": "अज्जी को आपकी मदद चाहिए",
}


class DirectSession(Session):
    """An HTTP session that never follows redirects, so a push service cannot send us elsewhere."""

    def request(self, method, url, **kwargs):
        kwargs["allow_redirects"] = False
        return super().request(method, url, **kwargs)


class Keys(BaseModel):
    """The browser's push encryption keys."""
    p256dh: str = Field(pattern=r"^[A-Za-z0-9_-]{87}$")
    auth: str = Field(pattern=r"^[A-Za-z0-9_-]{22}$")


class Subscription(BaseModel):
    """A dashboard phone's push subscription. Only the big browser push services are accepted."""
    endpoint: str = Field(max_length=2048)
    keys: Keys
    language: str = Field(default="en", pattern="^(en|kn|hi)$")

    @field_validator("endpoint")
    @classmethod
    def validate_endpoint(cls, endpoint: str) -> str:
        """Only https addresses of the known push services (no redirects to other hosts)."""
        try:
            parsed = urlsplit(endpoint)
            host = parsed.hostname or ""
            allowed = host in _hosts or host.endswith(".push.apple.com")
            if (allowed and parsed.scheme == "https" and parsed.netloc == host
                    and parsed.path not in {"", "/"} and not parsed.fragment):
                return endpoint
        except ValueError:
            pass
        raise ValueError("Unsupported notification endpoint.")


def _keys() -> tuple[str, str, str]:
    """(public key, private key, subject) for Web Push, from the environment."""
    return (
        os.getenv("NUDI_PUSH_PUBLIC_KEY", "").strip(),
        os.getenv("NUDI_PUSH_PRIVATE_KEY", "").strip(),
        os.getenv("NUDI_PUSH_SUBJECT", "").strip(),
    )


@router.get("/key")
def public_key():
    """The public key the dashboard needs to subscribe. Empty = notifications are off."""
    public, private, subject = _keys()
    return {"key": public if private and subject else ""}


@router.post("/subscribe")
def subscribe(body: Subscription, me: Helper = Depends(helper_family)):
    """Saves this helper's phone for notifications (at most 5 phones per family)."""
    if not public_key()["key"]:
        raise HTTPException(503, "Phone notifications are unavailable.")

    def change(family):
        _my_record(family, me)
        devices = family.get("push_devices", [])
        devices = [device for device in devices if device["endpoint"] != body.endpoint
                   and family["helpers"].get(device["helper_id"], {}).get("status") == "connected"]
        if len(devices) >= 5:
            raise HTTPException(409, "This family has five notification devices.")
        family["push_devices"] = [*devices, {**body.model_dump(), "helper_id": me.id}]

    _edit(me.family["family_id"], change)
    return {"subscribed": True}


@router.post("/unsubscribe")
def unsubscribe(body: Subscription, me: Helper = Depends(helper_family)):
    """Removes this helper's phone from notifications."""
    def change(family):
        _my_record(family, me)
        family["push_devices"] = [
            dev for dev in family.get("push_devices", [])
            if (dev["endpoint"], dev["helper_id"]) != (body.endpoint, me.id)
        ]

    _edit(me.family["family_id"], change)
    return {"subscribed": False}


def _deliver(device, private, subject) -> bool:
    """Sends one notification. Returns False when the phone unsubscribed (404/410), so it is removed."""
    try:
        with DirectSession() as session:
            webpush(
                subscription_info={key: device[key] for key in ("endpoint", "keys")},
                data=json.dumps({"title": _languages[device["language"]]}),
                vapid_private_key=private, vapid_claims={"sub": subject},
                ttl=120, timeout=3, requests_session=session,
            )
    except WebPushException as error:
        if error.response is not None and error.response.status_code in {404, 410}:
            return False
        _logger.warning("Family notification provider rejected a request.")
    except Exception:
        _logger.warning("Family notification could not be delivered.")
    return True


def notify(family_id: str) -> None:
    """Tells every connected helper's phone "Ajji needs your help". The text never says why;
    the details are only on the dashboard.
    """
    _, private, subject = _keys()
    if not public_key()["key"]:
        return
    try:
        family = storage().get_family(family_id)
        if not family or not _sharing(family):
            return
        devices = [dev for dev in family.get("push_devices", [])
                   if family["helpers"].get(dev["helper_id"], {}).get("status") == "connected"]
        with ThreadPoolExecutor(max_workers=5) as pool:
            kept = list(pool.map(lambda dev: _deliver(dev, private, subject), devices))
        expired = [dev for dev, live in zip(devices, kept) if not live]
        if expired:
            _edit(family_id, lambda fresh: fresh.update(push_devices=[
                dev for dev in fresh.get("push_devices", []) if dev not in expired
            ]))
    except Exception:
        _logger.warning("Family notifications were unavailable.")
