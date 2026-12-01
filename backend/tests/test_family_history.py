"""'What Nudi stopped': Ajji's list is shared with the family dashboard while sharing is on."""

import pytest

from app import family
from app.storage import SQLiteStorage
from tests.family_helpers import connect, join, start


@pytest.fixture(autouse=True)
def fresh_db(tmp_path):
    family.set_storage(SQLiteStorage(str(tmp_path / "family.db")))
    family.reset_rate_limit()


def item(**fields):
    return {
        "at": 1764600000000, "site": "https://www.fake-bescom.in/pay?x=1", "what": "stopped",
        "risk": "danger", "amount": "₹5,000", "reasons": ["This website was made 3 days ago."], **fields,
    }


def test_family_sees_the_shared_list_with_plain_site_names(client):
    family_id, elder, helper = connect(client)
    items = [item(), item(what="scam_site", amount=None), item(site="not a website")]
    assert client.post("/family/history", headers=elder, json={"items": items}).json() == {"stored": 2}
    stopped = client.get(f"/family/{family_id}/feed", headers=helper).json()["stopped"]
    assert [entry["what"] for entry in stopped] == ["stopped", "scam_site"]
    assert stopped[0]["site"] == "fake-bescom.in"
    assert stopped[0]["reasons"] == ["This website was made 3 days ago."]


def test_a_helper_who_joins_later_sees_the_earlier_list(client):
    family_id, elder, first = connect(client)
    client.post("/family/history", headers=elder, json={"items": [item()]})
    later = join(client, elder, "Priya")
    for helper in client.get("/family/state", headers=elder).json()["helpers"]:
        if helper["status"] == "request":
            client.post(f"/family/helpers/{helper['id']}/answer", headers=elder, json={"allow": True})
    assert len(client.get(f"/family/{family_id}/feed", headers=later).json()["stopped"]) == 1


def test_nothing_is_shared_without_a_connected_helper_or_with_sharing_off(client):
    _, elder = start(client)
    assert client.post("/family/history", headers=elder, json={"items": [item()]}).status_code == 409

    family_id, elder, helper = connect(client)
    client.post("/family/history", headers=elder, json={"items": [item()]})
    client.post("/family/sharing", headers=elder, json={"on": False})
    assert client.post("/family/history", headers=elder, json={"items": [item()]}).status_code == 409


def test_private_details_in_reasons_are_hidden(client):
    family_id, elder, helper = connect(client)
    reason = "Card 4111 1111 1111 1111 was asked for."
    client.post("/family/history", headers=elder, json={"items": [item(reasons=[reason])]})
    shared = client.get(f"/family/{family_id}/feed", headers=helper).json()["stopped"][0]["reasons"][0]
    assert "4111" not in shared


def test_the_list_is_limited(client):
    _, elder, _ = connect(client)
    too_many = {"items": [item()] * 31}
    assert client.post("/family/history", headers=elder, json=too_many).status_code == 422
