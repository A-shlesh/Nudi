"""Exercise Web Push registration, payload privacy, and delivery failures."""

import json
from unittest.mock import patch

import pytest
from requests import Response
from pywebpush import WebPushException

from app import family, push
from app.storage import SQLiteStorage
from tests.family_helpers import connect


@pytest.fixture(autouse=True)
def setup(tmp_path, monkeypatch):
    family.set_storage(SQLiteStorage(str(tmp_path / "push.db")))
    family.reset_rate_limit()
    for key, value in {"PUBLIC_KEY": "public", "PRIVATE_KEY": "private", "SUBJECT": "mailto:nudi@example.test"}.items():
        monkeypatch.setenv(f"NUDI_PUSH_{key}", value)


def device(index=0):
    return {
        "endpoint": f"https://fcm.googleapis.com/fcm/send/device-{index}",
        "keys": {"p256dh": "A" * 87, "auth": "A" * 22},
        "language": "en",
    }


def test_key_and_device_registration(client, monkeypatch):
    _, elder, helper = connect(client)
    assert client.get("/family/push/key").json() == {"key": "public"}
    assert client.post("/family/push/subscribe", json=device(), headers=elder).status_code == 401
    assert client.post("/family/push/subscribe", json={
        **device(), "endpoint": "https://fcm.googleapis.com@localhost/hidden",
    }, headers=helper).status_code == 422
    for index in range(5):
        assert client.post("/family/push/subscribe", json=device(index), headers=helper).status_code == 200
    assert client.post("/family/push/subscribe", json=device(0), headers=helper).status_code == 200
    assert client.post("/family/push/subscribe", json=device(5), headers=helper).status_code == 409
    assert client.post("/family/push/unsubscribe", json=device(), headers=helper).status_code == 200
    assert client.post("/family/push/subscribe", json=device(5), headers=helper).status_code == 200
    monkeypatch.delenv("NUDI_PUSH_PRIVATE_KEY")
    assert client.get("/family/push/key").json() == {"key": ""}


def test_both_requests_send_only_the_generic_title(client):
    _, elder, helper = connect(client)
    client.post("/family/push/subscribe", json=device(), headers=helper).raise_for_status()
    approval = {"site": "payments.example.com", "amount": "INR 500"}
    question = {"id": "1700000000000-aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", "question": "How do I renew my card?"}
    with patch.object(push, "webpush") as send:
        client.post("/approvals", json=approval, headers=elder).raise_for_status()
        client.post("/family/questions", json=question, headers=elder).raise_for_status()
        client.post("/family/questions", json=question, headers=elder).raise_for_status()
    assert send.call_count == 2
    assert all(json.loads(call.kwargs["data"]) == {"title": "Ajji needs your help"} for call in send.call_args_list)


def test_expired_device_is_removed_without_losing_request(client):
    family_id, elder, helper = connect(client)
    client.post("/family/push/subscribe", json=device(), headers=helper).raise_for_status()
    expired = Response()
    expired.status_code = 410
    with patch.object(push, "webpush", side_effect=WebPushException("gone", response=expired)):
        assert client.post("/approvals", json={"site": "payments.example.com"}, headers=elder).is_success
    assert family.storage().get_family(family_id)["push_devices"] == []
