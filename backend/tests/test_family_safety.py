# Check that suggestions, active rules and family roles stay separate.

import pytest

from app import family
from app.storage import SQLiteStorage
from tests.test_family_pairing import bearer, start_and_join

SAFETY = "/family/safety"


@pytest.fixture
def roles(client, tmp_path):
    family.set_storage(SQLiteStorage(str(tmp_path / "safety.db")))
    family.reset_rate_limit()
    started, joined = start_and_join(client)
    elder = bearer(started["elder_token"])
    helper = bearer(joined["family_token"])
    assert client.get(SAFETY, headers=helper).status_code == 409
    assert client.post("/family/pair/answer", headers=elder, json={"allow": True}).status_code == 200
    return elder, helper


def test_only_helper_can_suggest_or_remove_blocks(client, roles):
    elder, helper = roles
    assert client.get(SAFETY).status_code == 401
    body = {"site": "www.Example.co.in"}
    assert client.post(f"{SAFETY}/block", headers=elder, json=body).status_code == 401
    assert client.post(f"{SAFETY}/block", headers=helper, json={"site": "https://example.com/x"}).status_code == 422
    assert client.post(f"{SAFETY}/block", headers=helper, json={"site": "co.in"}).status_code == 422
    result = client.post(f"{SAFETY}/block", headers=helper, json=body)
    assert result.status_code == 200
    block, = result.json()["blocked_sites"]
    assert (block["site"], block["status"]) == ("example.co.in", "suggested")
    again = client.post(f"{SAFETY}/block", headers=helper, json=body)
    assert again.json()["blocked_sites"] == [block]
    answer = {"kind": "block", "id": block["id"]}
    assert client.post(f"{SAFETY}/accept", headers=helper, json=answer).status_code == 401
    accepted = client.post(f"{SAFETY}/accept", headers=elder, json=answer)
    assert accepted.json()["blocked_sites"][0]["status"] == "active"
    assert client.delete(f"{SAFETY}/block/example.co.in", headers=elder).status_code == 401
    assert client.delete(f"{SAFETY}/block/example.co.in", headers=helper).json()["blocked_sites"] == []
    assert client.post(f"{SAFETY}/accept", headers=elder, json=answer).status_code == 409


def test_lower_limit_waits_for_acceptance_while_active_limit_applies(client, roles):
    elder, helper = roles

    def set_limit(amount):
        return client.post(f"{SAFETY}/limit", headers=helper, json={"amount": amount}).json()

    def answer(value, decision="accept"):
        return client.post(
            f"{SAFETY}/{decision}", headers=elder, json={"kind": "limit", "id": value["suggested_limit"]["id"]},
        )

    assert client.post(f"{SAFETY}/limit", headers=elder, json={"amount": None}).status_code == 401
    for invalid in (99, 1_000_001, 500.5, "500"):
        assert client.post(f"{SAFETY}/limit", headers=helper, json={"amount": invalid}).status_code == 422
    original = set_limit(5000)
    assert original["spending_limit"] is None
    assert answer(original).json()["spending_limit"]["amount"] == 5000
    proposed = set_limit(2000)
    assert proposed["spending_limit"]["amount"] == 5000
    replacement = set_limit(3000)
    assert answer(proposed).status_code == 409
    assert answer(replacement, "decline").json()["spending_limit"]["amount"] == 5000
    assert answer(set_limit(1000)).json()["spending_limit"]["amount"] == 1000
    assert set_limit(7000)["spending_limit"]["amount"] == 7000
    assert set_limit(None)["spending_limit"] is None
