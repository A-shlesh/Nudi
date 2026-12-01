"""Manage family safety suggestions and the settings Ajji has accepted."""

import re
import time
from uuid import uuid4

from fastapi import APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from typing import Literal

from .family import Helper, _any_helper, _edit, _my_record, elder_family, helper_family
from .trust.domains import _TWO_PART_ENDINGS, registrable_domain

router = APIRouter(prefix="/family/safety")
_host = re.compile(r"[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+")
_MAX_BLOCKS = 50


def settings(family: dict) -> dict:
    return family.setdefault("safety", {
        "blocked_sites": [], "spending_limit": None, "limit_suggestion": None, "first_time_check": True,
    })


def view(family: dict) -> dict:
    state = settings(family)
    active = state.get("spending_limit")
    return {
        "blocked_sites": state["blocked_sites"],
        "spending_limit": state.get("limit_suggestion") or active,
        "active_limit": active["amount"] if active else None,
        "first_time_check": state["first_time_check"],
    }


def read_access(authorization: str | None = Header(default=None)):
    if authorization and ".helper." in authorization:
        return helper_family(_any_helper(authorization)).family
    return elder_family(authorization)


def clean_site(site: str) -> str:
    host = site.strip().lower().rstrip(".")
    if (not _host.fullmatch(host) or len(host) > 253 or host in _TWO_PART_ENDINGS
            or host.rsplit(".", 1)[-1].isdigit()):
        raise HTTPException(422, "Enter a plain website domain.")
    return registrable_domain(host)


class Block(BaseModel):
    site: str = Field(max_length=253)


class Limit(BaseModel):
    amount: int | None = Field(ge=100, le=1_000_000, strict=True)


class Suggestion(BaseModel):
    kind: Literal["block", "limit"]
    site: str | None = Field(default=None, max_length=253)
    revision: str | None = Field(default=None, max_length=40)


def edit_helper(me: Helper, change):
    def edit(family):
        if _my_record(family, me)["status"] != "connected":
            raise HTTPException(403, "Family helper is not connected.")
        change(settings(family))

    return view(_edit(me.family["family_id"], edit))


@router.get("")
def read_settings(family: dict = Depends(read_access)):
    return view(family)


@router.post("/block")
def add_block(body: Block, me: Helper = Depends(helper_family)):
    site = clean_site(body.site)
    entry = {"site": site, "added_by": me.name, "at": time.time(), "status": "suggested", "revision": uuid4().hex}

    def add(state):
        blocks = state["blocked_sites"]
        if any(block["site"] == site for block in blocks):
            return
        if len(blocks) >= _MAX_BLOCKS:
            raise HTTPException(409, "The blocklist is full.")
        blocks.append(entry)

    return edit_helper(me, add)


@router.delete("/block/{site}")
def remove_block(site: str, me: Helper = Depends(helper_family)):
    domain = clean_site(site)
    return edit_helper(me, lambda state: state.update(blocked_sites=[
        block for block in state["blocked_sites"] if block["site"] != domain
    ]))


@router.post("/limit")
def set_limit(body: Limit, me: Helper = Depends(helper_family)):
    entry = {"amount": body.amount, "set_by": me.name, "revision": uuid4().hex}

    def update(state):
        active = state["spending_limit"]
        if body.amount is None:
            state.update(spending_limit=None, limit_suggestion=None)
        elif active and body.amount >= active["amount"]:
            state.update(spending_limit={**entry, "status": "active"}, limit_suggestion=None)
        elif (state["limit_suggestion"] or {}).get("amount") != body.amount:
            state["limit_suggestion"] = {**entry, "status": "suggested"}

    return edit_helper(me, update)


def change_suggestion(family_id: str, body: Suggestion, accept: bool):
    domain = clean_site(body.site) if body.kind == "block" and body.site else None

    def change(family):
        state = settings(family)
        blocks = state["blocked_sites"]
        entry = (next((block for block in blocks if block["site"] == domain), None)
                 if body.kind == "block" else state["limit_suggestion"])
        if not entry or entry["status"] != "suggested" or (body.revision and body.revision != entry["revision"]):
            raise HTTPException(409, "This suggestion has changed.")
        if body.kind == "limit":
            if accept:
                state["spending_limit"] = {**entry, "status": "active"}
            state["limit_suggestion"] = None
        elif accept:
            entry["status"] = "active"
        else:
            blocks.remove(entry)

    return view(_edit(family_id, change))


@router.post("/accept")
def accept_suggestion(body: Suggestion, family: dict = Depends(elder_family)):
    return change_suggestion(family["family_id"], body, True)


@router.post("/decline")
def decline_suggestion(body: Suggestion, family: dict = Depends(elder_family)):
    return change_suggestion(family["family_id"], body, False)
