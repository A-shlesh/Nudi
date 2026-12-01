"""Family safety settings, with elder approval before tighter rules take effect."""

import re
from typing import Callable, Literal
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field

from .family import _family_from_token, elder_family, helper_family, storage
from .trust.domains import registrable_domain

router = APIRouter(prefix="/family/safety")


def safety_domain(site: str) -> str:
    host = site.strip().lower().rstrip(".")
    label = r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?"
    if len(host) > 253 or not re.fullmatch(rf"(?:{label}\.)+[a-z](?:[a-z0-9-]{{0,61}}[a-z0-9])?", host):
        raise HTTPException(422, "Enter a plain website domain.")
    domain = registrable_domain(host)
    if registrable_domain("nudi-domain-check." + domain) != domain:
        raise HTTPException(422, "Enter a website domain, such as example.co.in.")
    return domain


def paired(family: dict) -> str:
    if family["status"] != "paired":
        raise HTTPException(409, "Family Link is not paired.")
    return "safety#" + family["family_id"]


def settings(record: dict | None) -> dict:
    return {
        "blocked_sites": [],
        "spending_limit": None,
        "suggested_limit": None,
        "first_time_check": True,
        **(record or {}).get("settings", {}),
    }


def change(family: dict, update: Callable[[dict], None]) -> dict:
    key = paired(family)
    db = storage()
    # Store settings separately so pairing and sharing updates cannot overwrite them.
    for _ in range(5):
        previous = db.get_family(key)
        current = settings(previous)
        update(current)
        if db.replace_family({"family_id": key, "settings": current}, previous):
            return current
    raise HTTPException(409, "Settings changed. Try again.")


class BlockIn(BaseModel):
    site: str = Field(max_length=253)


class LimitIn(BaseModel):
    amount: int | None = Field(ge=100, le=1_000_000, strict=True)


class SafetyAnswer(BaseModel):
    kind: Literal["block", "limit"]
    id: str = Field(min_length=32, max_length=32)


@router.get("")
def read_settings(authorization: str | None = Header(default=None)):
    token = (authorization or "").split(".")
    role = "family" if len(token) == 3 and token[1] == "family" else "elder"
    family = _family_from_token(authorization, role)
    return settings(storage().get_family(paired(family)))


@router.post("/block")
def suggest_block(body: BlockIn, family: dict = Depends(helper_family)):
    site = safety_domain(body.site)

    def update(current: dict):
        blocks = current["blocked_sites"]
        if any(block["site"] == site for block in blocks):
            return
        if len(blocks) >= 100:
            raise HTTPException(422, "The blocklist is full.")
        current["blocked_sites"] = [*blocks, {
            "id": uuid4().hex, "site": site, "added_by": family["family_name"], "status": "suggested",
        }]

    return change(family, update)


@router.delete("/block/{site}")
def remove_block(site: str, family: dict = Depends(helper_family)):
    site = safety_domain(site)

    def update(current: dict):
        current["blocked_sites"] = [block for block in current["blocked_sites"] if block["site"] != site]

    return change(family, update)


@router.post("/limit")
def set_limit(body: LimitIn, family: dict = Depends(helper_family)):
    def update(current: dict):
        active = current["spending_limit"]
        current["suggested_limit"] = None
        if body.amount is None:
            current["spending_limit"] = None
            return
        limit = {"id": uuid4().hex, "amount": body.amount, "set_by": family["family_name"]}
        if active and body.amount >= active["amount"]:
            current["spending_limit"] = {**limit, "status": "active"}
        else:
            current["suggested_limit"] = {**limit, "status": "suggested"}

    return change(family, update)


def answer_suggestion(body: SafetyAnswer, family: dict, accept: bool):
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
    return answer_suggestion(body, family, True)


@router.post("/decline")
def decline_setting(body: SafetyAnswer, family: dict = Depends(elder_family)):
    return answer_suggestion(body, family, False)
