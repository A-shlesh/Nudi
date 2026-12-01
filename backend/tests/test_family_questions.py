# Family questions use explicit send, paired roles and a single stored reply.

import json
import time
from types import SimpleNamespace
from unittest.mock import Mock
from uuid import uuid4

import pytest

from app import family
from app.storage import DynamoStorage, SQLiteStorage
from tests.family_helpers import allow_all, connect


@pytest.fixture(autouse=True)
def fresh_db(tmp_path):
    family.set_storage(SQLiteStorage(str(tmp_path / "family.db")))
    family.reset_rate_limit()


def pair(client, *, allow=True):
    return connect(client, allow=allow)


def question(**fields):
    return {
        "id": f"{int(time.time() * 1000)}-{uuid4()}",
        "question": "Can you help me check my application?",
        "site": "ahara.karnataka.gov.in",
        "summary": "Ration card services",
        **fields,
    }


def test_question_retry_and_reply_are_idempotent(client):
    family_id, elder, helper = pair(client)
    body = question(language="kn")
    feed_url = f"/family/{family_id}/feed"
    assert client.get(feed_url, headers=helper).json()["questions"] == []

    original = client.post("/family/questions", headers=elder, json=body)
    retry = client.post("/family/questions", headers=elder, json={**body, "question": "Changed text"})
    assert original.status_code == 200
    assert original.json() == retry.json()
    feed = client.get(feed_url, headers=helper).json()
    assert feed["questions"] == [original.json()]
    assert feed["pending"] == []
    assert feed["events"][0]["kind"] == "helper_joined"

    url = f"/family/questions/{body['id']}/reply"
    response = client.post(url, headers=helper, json={"quick": "wait_call"})
    assert response.status_code == 200
    assert response.json()["reply"] == "ಸ್ವಲ್ಪ ಕಾಯಿರಿ. ನಾನು ನಿಮಗೆ ಕರೆ ಮಾಡುತ್ತೇನೆ."
    assert client.post(url, headers=helper, json={"text": "A different answer"}).status_code == 409
    assert client.get("/family/questions", headers=elder).json()["questions"] == [response.json()]


def test_questions_enforce_consent_roles_and_family_boundaries(client):
    family_id, elder, helper = pair(client, allow=False)
    outsider_id, outsider_elder, outsider = pair(client)
    body = question()
    assert client.post("/family/questions", headers=elder, json=body).status_code == 409
    assert client.post("/family/questions", headers=helper, json=body).status_code == 401
    allow_all(client, elder)
    assert client.post("/family/questions", headers=elder, json=body).status_code == 200

    url = f"/family/questions/{body['id']}/reply"
    assert client.post(url, headers=elder, json={"text": "My reply"}).status_code == 401
    assert client.post(url, headers=outsider, json={"text": "My reply"}).status_code == 404
    assert client.get(f"/family/{family_id}/feed", headers=outsider).status_code == 403
    assert client.get(f"/family/{outsider_id}/feed", headers=outsider).json()["questions"] == []
    assert client.get("/family/questions", headers=outsider_elder).json()["questions"] == []

    assert client.post("/family/sharing", headers=elder, json={"on": False}).status_code == 200
    assert client.post("/family/questions", headers=elder, json=question()).status_code == 409
    assert client.post(url, headers=helper, json={"text": "Please wait"}).status_code == 409


def test_question_shares_only_clean_text_and_domain(client):
    _, elder, helper = pair(client)
    body = question(
        question="Please help. OTP: 123456. Password is secret@123.",
        site="https://user:secret@example.org/private?token=secret#fragment",
        summary="Application check\nVisit https://example.org/?token=secret. पिन: ४३२१",
        extra_page_data="This browser form value must never be shared.",
    )
    sent = client.post("/family/questions", headers=elder, json=body)
    assert sent.status_code == 200
    item = sent.json()
    assert item["site"] == "example.org"
    assert "extra_page_data" not in item
    shared = [item[key] for key in ("question", "summary", "site")]
    assert all(value not in " ".join(shared) for value in ("secret", "123456", "४३२१", "/private"))
    assert "\n" not in item["summary"]
    url = f"/family/questions/{body['id']}/reply"
    reply = client.post(url, headers=helper, json={"text": "I’ll help. Card 4000 1234 5678 9000."})
    assert reply.status_code == 200
    assert "4000" not in reply.json()["reply"]


def test_family_can_add_and_remove_the_call_number(client):
    _, elder, helper = pair(client)
    assert client.post("/family/call-number", headers=elder, json={"number": "+919000000000"}).status_code == 401
    assert client.post("/family/call-number", headers=helper, json={"number": "javascript:alert(1)"}).status_code == 422
    assert client.post("/family/call-number", headers=helper, json={"number": "+919000000000"}).status_code == 200
    assert client.get("/family/questions", headers=elder).json()["calls"] == [{"name": "Sushant", "number": "+919000000000"}]
    assert client.post("/family/call-number", headers=helper, json={"number": None}).status_code == 200
    assert client.get("/family/questions", headers=elder).json()["calls"] == []



def test_questions_limit_new_sends_per_family_in_a_rolling_minute(client, monkeypatch):
    now = [time.time()]
    monkeypatch.setattr(family, "_now", lambda: now[0])
    _, elder, _ = pair(client)
    _, other_elder, _ = pair(client)
    first = question()
    assert client.post("/family/questions", headers=elder, json=first).status_code == 200
    now[0] += 50
    for _ in range(4):
        assert client.post("/family/questions", headers=elder, json=question()).status_code == 200

    retry = client.post("/family/questions", headers=elder, json=first)
    assert retry.status_code == 200
    assert retry.json()["id"] == first["id"]
    blocked = client.post("/family/questions", headers=elder, json=question())
    assert blocked.status_code == 429
    assert blocked.headers["Retry-After"] == "60"
    assert len(client.get("/family/questions", headers=elder).json()["questions"]) == 5
    assert client.post("/family/questions", headers=other_elder, json=question()).status_code == 200

    now[0] += 11
    assert client.post("/family/questions", headers=elder, json=question()).status_code == 200
    assert client.post("/family/questions", headers=elder, json=question()).status_code == 429


@pytest.mark.parametrize("message", [
    "They want 150000, should I pay?",
    "It costs 150000.",
    "My bank asked for ₹150000.",
    "The amount is ₹150000.50, or Rs. 1,50,000 before fees.",
    "The delivery address pin 560001 is correct.",
    "Try the PIN code 560001.",
    "The due date is 01-12-2026 or 01/12/2026.",
    "The date shown is 2026-12-01.",
])
def test_family_keeps_useful_numbers(message):
    assert family._shared_text(message) == message


@pytest.mark.parametrize("message,secret", [
    ("Use my bank PIN 560001", "560001"),
    ("OTP: ₹150000", "150000"),
    ("Password is 01-12-2026", "01-12-2026"),
    ("01-12-2026 is my password", "01-12-2026"),
    ("01/12/2026 is my password", "01/12/2026"),
    ("PIN 560001 is my card PIN", "560001"),
    ("They want 150000", "150000"),
    ("My card PIN code is 560001", "560001"),
    ("My account number is ₹123456789012", "123456789012"),
    ("PIN 1234567", "1234567"),
    ("पिन: ५६०००१", "५६०००१"),
    ("See https://example.org/path?otp=123456", "123456"),
])
def test_family_scrubs_credential_numbers(message, secret):
    assert secret not in family._shared_text(message)


def test_hindi_wait_reply_is_gender_neutral(client):
    _, elder, helper = pair(client)
    body = question(language="hi")
    assert client.post("/family/questions", headers=elder, json=body).status_code == 200
    url = f"/family/questions/{body['id']}/reply"
    result = client.post(url, headers=helper, json={"quick": "wait_call"})
    assert result.json()["reply"] == "थोड़ा इंतज़ार कीजिए, अभी फ़ोन आएगा।"


def test_dynamo_question_limit_and_retry_use_one_transaction():
    from botocore.exceptions import ClientError

    def conditional(*reasons):
        return ClientError({
            "Error": {"Code": "TransactionCanceledException"},
            "CancellationReasons": [{"Code": reason} for reason in reasons],
        }, "TransactWriteItems")

    db = DynamoStorage.__new__(DynamoStorage)
    db._question_prefix = ""
    transaction = Mock(side_effect=[
        conditional("ConditionalCheckFailed", "None"),
        {},
        conditional("None", "ConditionalCheckFailed"),
        conditional(),
    ])
    db._questions = SimpleNamespace(
        name="Questions",
        get_item=Mock(side_effect=[
            {},
            {"Item": {"data": "[30, 85, 90]"}},
            {"Item": {"data": "[85, 90, 100]"}},
            {"Item": {"data": "[85, 90, 95, 98, 100]"}},
            {"Item": {"data": "[85, 90, 100]"}},
            {"Item": {"data": '{"id": "test", "at": 100}'}},
        ]),
        meta=SimpleNamespace(client=SimpleNamespace(transact_write_items=transaction)),
    )
    item = {"id": "test", "at": 100}
    assert db.add_question("family", item, since=40, limit=5)
    transaction_request = transaction.call_args.kwargs["TransactItems"]
    window, question_put = [entry["Put"] for entry in transaction_request]
    assert window["ConditionExpression"] == "#data = :previous"
    assert window["Item"]["family_id"] == "rate#family"
    assert json.loads(window["Item"]["data"]) == [85, 90, 100]
    assert question_put["Item"]["family_id"] == "family"
    assert question_put["ConditionExpression"] == "attribute_not_exists(id)"
    assert not db.add_question("family", item, since=40, limit=5)
    assert not db.add_question("family", {"id": "new", "at": 101}, since=41, limit=5)
    assert transaction.call_count == 3
    assert not db.add_question("family", item, since=40, limit=5)
    assert transaction.call_count == 4


@pytest.mark.parametrize("quick, language, reply", [
    ("yes_fine", "en", "Yes, that's fine."),
    ("yes_fine", "kn", "ಹೌದು, ಅದು ಸರಿ ಇದೆ."),
    ("yes_fine", "hi", "हाँ, यह ठीक है।"),
    ("no_dont", "en", "No, don't do it."),
    ("no_dont", "kn", "ಬೇಡ, ಅದನ್ನು ಮಾಡಬೇಡಿ."),
    ("no_dont", "hi", "नहीं, ऐसा मत कीजिए।"),
])
def test_quick_replies_use_question_language(client, quick, language, reply):
    _, elder, helper = pair(client)
    body = question(language=language)
    assert client.post("/family/questions", headers=elder, json=body).status_code == 200
    assert client.post(f"/family/questions/{body['id']}/reply", headers=helper, json={
        "quick": quick,
    }).json()["reply"] == reply


def test_quick_reply_is_saved_so_nudi_can_offer_to_close_the_page(client):
    _, elder, helper = pair(client)
    body = question()
    assert client.post("/family/questions", headers=elder, json=body).status_code == 200
    client.post(f"/family/questions/{body['id']}/reply", headers=helper, json={"quick": "no_dont"})
    saved = client.get("/family/questions", headers=elder).json()["questions"][0]
    assert saved["quick"] == "no_dont"


def test_payment_only_quick_replies_are_gone(client):
    _, elder, helper = pair(client)
    body = question()
    assert client.post("/family/questions", headers=elder, json=body).status_code == 200
    url = f"/family/questions/{body['id']}/reply"
    for old in ("stop_payment", "close_page"):
        assert client.post(url, headers=helper, json={"quick": old}).status_code == 422
