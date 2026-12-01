# Family Connect approvals: only domain, amount and trust reasons are shared;
# only the family token can decide; the voice note works in mock mode.

import pytest

from app import family
from app.storage import SQLiteStorage
from tests.family_helpers import connect


@pytest.fixture(autouse=True)
def fresh_db(tmp_path):
    family.set_storage(SQLiteStorage(str(tmp_path / "t.db")))
    family.reset_rate_limit()


def pair(client, allow=True):
    family_id, elder, helper = connect(client, allow=allow)
    return elder, helper, family_id


def ask(client, elder, **overrides):
    body = {"site": "shop.example.com", "amount": "₹1,339", "reasons": ["This website is new."], "age_days": 20}
    body.update(overrides)
    return client.post("/approvals", json=body, headers=elder)


def test_create_needs_paired_and_sharing(client):
    elder, _, _ = pair(client, allow=False)
    assert ask(client, elder).status_code == 409

    elder, _, _ = pair(client)
    client.post("/family/sharing", json={"on": False}, headers=elder)
    assert ask(client, elder).status_code == 409
    client.post("/family/sharing", json={"on": True}, headers=elder)
    assert ask(client, elder).status_code == 200


def test_full_url_is_stored_as_domain_only(client):
    elder, helper, fid = pair(client)
    ask(client, elder, site="https://www.Pay-Now.example.com/checkout/step2?card=4111&otp=998877#x")
    pending = client.get(f"/family/{fid}/feed", headers=helper).json()["pending"]
    assert pending[0]["site"] == "pay-now.example.com"
    details = {key: value for key, value in pending[0].items() if key not in {"id", "at"}}
    assert all(private not in str(details) for private in ("checkout", "4111", "998877"))


def test_elder_polls_family_blocks(client):
    elder, helper, fid = pair(client)
    approval_id = ask(client, elder).json()["approval_id"]
    assert client.get(f"/approvals/{approval_id}", headers=elder).json() == {"status": "pending", "decided_by": None}

    pending = client.get(f"/family/{fid}/feed", headers=helper).json()["pending"]
    assert [p["id"] for p in pending] == [approval_id]

    r = client.post(f"/approvals/{approval_id}/decision", json={"decision": "blocked"}, headers=helper)
    assert r.json() == {"status": "blocked", "decided_by": "Sushant"}
    assert client.get(f"/approvals/{approval_id}", headers=elder).json() == {"status": "blocked", "decided_by": "Sushant"}
    assert client.get(f"/family/{fid}/feed", headers=helper).json()["pending"] == []


def test_elder_token_cannot_decide(client):
    elder, _, _ = pair(client)
    approval_id = ask(client, elder).json()["approval_id"]
    r = client.post(f"/approvals/{approval_id}/decision", json={"decision": "approved"}, headers=elder)
    assert r.status_code == 401
    assert client.get(f"/approvals/{approval_id}", headers=elder).json() == {"status": "pending", "decided_by": None}


def test_deciding_twice_is_409(client):
    elder, helper, _ = pair(client)
    approval_id = ask(client, elder).json()["approval_id"]
    url = f"/approvals/{approval_id}/decision"
    assert client.post(url, json={"decision": "approved"}, headers=helper).status_code == 200
    assert client.post(url, json={"decision": "blocked"}, headers=helper).status_code == 409


def test_voice_is_204_in_mock_mode(client):
    elder, helper, _ = pair(client)
    approval_id = ask(client, elder).json()["approval_id"]
    assert client.get(f"/approvals/{approval_id}/voice", headers=helper).status_code == 204
    assert client.get(f"/approvals/{approval_id}/voice", headers=elder).status_code == 401


def test_voice_note_text_mentions_age_only_when_young():
    young = family.voice_note_text("Ajji", "₹500", "shop.example.com", 20)
    assert "20 days ago" in young and "Rs 500" in young
    assert "days ago" not in family.voice_note_text("Ajji", "₹500", "shop.example.com", 4000)
    assert "days ago" not in family.voice_note_text("Ajji", None, "shop.example.com", None)


# ---------- "I think this website is fine" requests ----------


def test_site_request_has_no_amount_and_its_own_wording(client):
    elder, helper, fid = pair(client)
    approval_id = ask(client, elder, kind="site", amount="₹999", site="bescom-bill.in").json()["approval_id"]
    body = client.get(f"/family/{fid}/feed", headers=helper).json()
    pending = body["pending"][0]
    assert pending["kind"] == "site"
    assert pending["amount"] is None  # a site check is not about money
    assert "real website" in pending["voice_text"]
    assert "asked you to check whether bescom-bill.in is a real website" in body["events"][0]["text"]

    client.post(f"/approvals/{approval_id}/decision", json={"decision": "approved"}, headers=helper)
    assert client.get(f"/approvals/{approval_id}", headers=elder).json() == {"status": "approved", "decided_by": "Sushant"}


def test_payment_requests_say_kind_payment(client):
    elder, helper, fid = pair(client)
    ask(client, elder)
    assert client.get(f"/family/{fid}/feed", headers=helper).json()["pending"][0]["kind"] == "payment"


def test_unknown_request_kind_is_rejected(client):
    elder, _, _ = pair(client)
    assert ask(client, elder, kind="anything").status_code == 422


def test_block_and_call_reaches_elder_without_approving_payment(client):
    elder, helper, fid = pair(client)
    approval_id = ask(client, elder).json()["approval_id"]
    path = f"/approvals/{approval_id}"
    assert client.post(f"{path}/decision", headers=helper, json={
        "decision": "approved", "quick": "wait_call",
    }).status_code == 422
    assert client.get(path, headers=elder).json() == {"status": "pending", "decided_by": None}
    assert client.post(f"{path}/decision", headers=helper, json={
        "decision": "blocked", "quick": "wait_call",
    }).json() == {"status": "blocked", "decided_by": "Sushant"}
    assert client.get(path, headers=elder).json() == {"status": "blocked", "quick": "wait_call", "decided_by": "Sushant"}
    assert client.get(f"/family/{fid}/feed", headers=helper).json()["pending"] == []


def test_stale_approval_cannot_overwrite_first_decision():
    db = SQLiteStorage(":memory:")
    pending = {"id": "request", "status": "pending"}
    db.put_approval("family", pending)
    blocked = {**pending, "status": "blocked", "quick": "wait_call"}
    assert db.decide_approval("family", pending, blocked)
    assert not db.decide_approval("family", pending, {**pending, "status": "approved"})
    assert db.get_approval("family", "request") == blocked
