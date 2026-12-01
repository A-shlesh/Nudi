"""Verify family-only changes, elder consent, and pending-versus-active safety rules."""

import pytest

from app import family
from app.storage import SQLiteStorage
from tests.family_helpers import connect


@pytest.fixture(autouse=True)
def fresh_storage(tmp_path):
    family.set_storage(SQLiteStorage(str(tmp_path / "safety.db")))
    family.reset_rate_limit()


def test_only_family_manages_blocks_and_only_elder_accepts(client):
    _, elder, helper = connect(client)
    _, _, outsider = connect(client)
    base = "/family/safety"
    assert client.get(base).status_code == 401
    assert client.post(base + "/block", headers=elder, json={"site": "bad.example"}).status_code == 401
    result = client.post(base + "/block", headers=helper, json={"site": "Pay.Bad.Example."}).json()
    block = result["blocked_sites"][0]
    assert (block["site"], block["status"]) == ("bad.example", "suggested")
    assert client.get(base, headers=outsider).json()["blocked_sites"] == []
    choice = {"kind": "block", "site": block["site"], "revision": block["revision"]}
    assert client.post(base + "/accept", headers=helper, json=choice).status_code == 401
    assert client.post(base + "/accept", headers=elder, json=choice).json()["blocked_sites"][0]["status"] == "active"
    assert client.post(base + "/decline", headers=elder, json=choice).status_code == 409
    assert client.delete(base + "/block/bad.example", headers=elder).status_code == 401
    assert client.delete(base + "/block/bad.example", headers=helper).json()["blocked_sites"] == []


def test_proposed_limit_preserves_active_limit_and_rejects_stale_consent(client):
    _, elder, helper = connect(client)
    base = "/family/safety"
    limit = client.post(base + "/limit", headers=helper, json={"amount": 5000}).json()
    assert limit["active_limit"] is None
    choice = {"kind": "limit", "revision": limit["spending_limit"]["revision"]}
    assert client.post(base + "/accept", headers=elder, json=choice).json()["active_limit"] == 5000
    lower = client.post(base + "/limit", headers=helper, json={"amount": 2000}).json()
    assert lower["active_limit"] == 5000
    assert lower["spending_limit"]["status"] == "suggested"
    assert client.post(base + "/accept", headers=elder, json=choice).status_code == 409
    newer = {"kind": "limit", "revision": lower["spending_limit"]["revision"]}
    assert client.post(base + "/decline", headers=elder, json=newer).json()["spending_limit"]["amount"] == 5000
    assert client.post(base + "/limit", headers=elder, json={"amount": 9000}).status_code == 401
    assert client.post(base + "/limit", headers=helper, json={"amount": 9000}).json()["active_limit"] == 9000
    assert client.post(base + "/limit", headers=helper, json={"amount": None}).json()["spending_limit"] is None


@pytest.mark.parametrize("site", ["https://bad.example", "user@bad.example", "bad..example", "co.in", "127.0.0.1"])
def test_refuses_non_domain_block_values(client, site):
    _, _, helper = connect(client)
    assert client.post("/family/safety/block", headers=helper, json={"site": site}).status_code == 422


@pytest.mark.parametrize("amount", [99, 1000001, 102.5, "1000", True])
def test_refuses_invalid_limit_values(client, amount):
    _, _, helper = connect(client)
    assert client.post("/family/safety/limit", headers=helper, json={"amount": amount}).status_code == 422
