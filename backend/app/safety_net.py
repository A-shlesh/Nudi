"""Family safety settings, with elder approval before tighter rules take effect."""

import re
from typing import Callable, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from .family import Helper, _any_helper, _bearer, _connected, _edit, elder_family, helper_family, storage
from .trust.domains import registrable_domain

router = APIRouter(prefix="/family/safety")


def safety_domain(site: str) -> str:
    """The registrable domain of a site to block (pay.example.co.in -> example.co.in), or 422."""
    host = site.strip().lower().rstrip(".")
    label = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
    if len(host) > 253 or not re.fullmatch(rf"(?:{label}\.)+[a-z](?:[a-z0-9-]{{0,61}}[a-z0-9])?", host):
        raise HTTPException(422, "Enter a plain website domain.")
    domain = registrable_domain(host)
    if registrable_domain("nudi-domain-check." + domain) != domain:
        raise HTTPException(422, "Enter a website domain, such as example.co.in.")
    return domain


def paired(family: dict) -> str:
    """The storage key for this family's safety settings. 409 if no helper is connected."""
    if not _connected(family):
        raise HTTPException(409, "No family helper is connected.")
    return "safety#" + family["family_id"]


def settings(record: dict | None) -> dict:
    """The family's safety settings with defaults filled in."""
    return {
        "blocked_sites": [],
        "spending_limit": None,
        "suggested_limit": None,
        "first_time_check": True,
        **(record or {}).get("settings", {}),
    }


def change(family: dict, update: Callable[[dict], None]) -> dict:
    """Read, change and save the family's safety settings in one step."""
    key = paired(family)
    db = storage()
    if db.get_family(key) is None:
        db.put_family({"family_id": key}, if_missing=True)

    def apply(record: dict) -> None:
        current = settings(record)
        update(current)
        record["settings"] = current

    return _edit(key, apply)["settings"]


class BlockIn(BaseModel):
    """A website a helper suggests blocking."""
    site: str = Field(max_length=253)


class LimitIn(BaseModel):
    """A spending limit in rupees (None = remove the limit)."""
    amount: int | None = Field(ge=100, le=1_000_000, strict=True)


class SafetyAnswer(BaseModel):
    """The elder accepts or declines one suggestion, by its id."""
    kind: Literal["block", "limit"]
    id: str = Field(min_length=32, max_length=32)


@router.get("")
def read_settings(authorization: str | None = Header(default=None)):
    """The safety settings, for the elder's extension or a helper's dashboard."""
    parts = _bearer(authorization)
    family = helper_family(_any_helper(authorization)).family if len(parts) == 4 else elder_family(authorization)
    return settings(storage().get_family(paired(family)))


@router.post("/block")
def suggest_block(body: BlockIn, me: Helper = Depends(helper_family)):
    """A helper suggests blocking a site. It only takes effect when the elder accepts."""
    site = safety_domain(body.site)

    def update(current: dict):
        blocks = current["blocked_sites"]
        if any(block["site"] == site for block in blocks):
            return
        if len(blocks) >= 100:
            raise HTTPException(422, "The blocklist is full.")
        current["blocked_sites"] = [*blocks, {
            "id": uuid4().hex, "site": site, "added_by": me.name, "status": "suggested",
        }]

    return change(me.family, update)


@router.delete("/block/{site}")
def remove_block(site: str, me: Helper = Depends(helper_family)):
    """A helper removes a block or a suggestion (making things less strict needs no approval)."""
    site = safety_domain(site)

    def update(current: dict):
        current["blocked_sites"] = [block for block in current["blocked_sites"] if block["site"] != site]

    return change(me.family, update)


@router.post("/limit")
def set_limit(body: LimitIn, me: Helper = Depends(helper_family)):
    """A helper sets the spending limit. A new or lower (stricter) limit waits for the elder to accept;
    raising the current limit, or removing it, takes effect at once.
    """
    def update(current: dict):
        active = current["spending_limit"]
        current["suggested_limit"] = None
        if body.amount is None:
            current["spending_limit"] = None
            return
        limit = {"id": uuid4().hex, "amount": body.amount, "set_by": me.name}
        if active and body.amount >= active["amount"]:
            current["spending_limit"] = {**limit, "status": "active"}
        else:
            current["suggested_limit"] = {**limit, "status": "suggested"}

    return change(me.family, update)


def answer_suggestion(body: SafetyAnswer, family: dict, accept: bool):
    """Applies (accept) or drops (decline) one suggested block or limit."""
    def update(current: dict):
        if body.kind == "limit":
            suggestion = current["suggested_limit"]
            if not suggestion or suggestion["id"] != body.id:
                raise HTTPException(409, "This suggestion has changed.")
            if accept:
                current["spending_limit"] = {**suggestion, "status": "active"}
            current["suggested_limit"] = None
            return
        blocks = current["blocked_sites"]
        block = next((item for item in blocks if item["id"] == body.id and item["status"] == "suggested"), None)
        if not block:
            raise HTTPException(409, "This suggestion has changed.")
        current["blocked_sites"] = [
            {**item, "status": "active"} if item is block else item
            for item in blocks
            if accept or item is not block
        ]

    return change(family, update)


@router.post("/accept")
def accept_setting(body: SafetyAnswer, family: dict = Depends(elder_family)):
    """The elder accepts a suggestion."""
    return answer_suggestion(body, family, True)


@router.post("/decline")
def decline_setting(body: SafetyAnswer, family: dict = Depends(elder_family)):
    """The elder declines a suggestion."""
    return answer_suggestion(body, family, False)
