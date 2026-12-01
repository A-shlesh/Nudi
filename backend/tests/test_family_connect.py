# Family Connect: QR / WhatsApp invites work once and expire, the elder must allow
# every helper, any number of helpers can join, the first answer to an approval
# wins, and removing one helper cuts off only that person.

import pytest

from app import family
from app.storage import SQLiteStorage
from tests.family_helpers import allow_all, bearer, connect, invite, join, start


@pytest.fixture(autouse=True)
def fresh_db(tmp_path, monkeypatch):
    family.set_storage(SQLiteStorage(str(tmp_path / "t.db")))
    family.reset_rate_limit()
    monkeypatch.delenv("NUDI_PUBLIC_URL", raising=False)


def helpers(client, elder):
    return client.get("/family/state", headers=elder).json()["helpers"]


def approval(client, elder):
    body = {"site": "shop.example.com", "amount": "₹500"}
    return client.post("/approvals", json=body, headers=elder).json()["approval_id"]


def test_invite_gives_a_link_and_a_qr_code(client):
    family_id, elder = start(client)
    reply = client.post("/family/invite", headers=elder).json()
    assert reply["invite_url"].startswith(f"http://testserver/dashboard/#join={family_id}.")
    assert reply["qr_image"].startswith("data:image/svg+xml")
    assert reply["expires_in_seconds"] == family.INVITE_SECONDS


def test_invite_uses_the_public_url_when_set(client, monkeypatch):
    monkeypatch.setenv("NUDI_PUBLIC_URL", "http://192.168.1.5:8787/")
    _, elder = start(client)
    url = client.post("/family/invite", headers=elder).json()["invite_url"]
    assert url.startswith("http://192.168.1.5:8787/dashboard/#join=")


def test_join_then_allow(client):
    family_id, elder = start(client)
    helper = join(client, elder, "Sushant")
    waiting = helpers(client, elder)
    assert [(h["name"], h["status"]) for h in waiting] == [("Sushant", "request")]
    assert client.get("/family/me", headers=helper).json()["status"] == "request"

    allow_all(client, elder)
    assert helpers(client, elder)[0]["status"] == "connected"
    me = client.get("/family/me", headers=helper).json()
    assert me == {"family_id": family_id, "elder_name": "Ajji", "name": "Sushant", "status": "connected"}


def test_waiting_helper_cannot_read_the_feed(client):
    family_id, _, helper = connect(client, allow=False)
    assert client.get(f"/family/{family_id}/feed", headers=helper).status_code == 403


def test_dont_allow_removes_the_helper(client):
    family_id, elder, helper = connect(client, allow=False)
    helper_id = helpers(client, elder)[0]["id"]
    reply = client.post(f"/family/helpers/{helper_id}/answer", headers=elder, json={"allow": False})
    assert reply.json()["helpers"] == []
    assert client.get("/family/me", headers=helper).status_code == 401


def test_invite_works_only_once(client):
    _, elder = start(client)
    secret = invite(client, elder)
    assert client.post("/family/join", json={"invite": secret, "name": "Sushant"}).status_code == 200
    assert client.post("/family/join", json={"invite": secret, "name": "Stranger"}).status_code == 404


def test_expired_invite_fails(client, monkeypatch):
    _, elder = start(client)
    secret = invite(client, elder)
    later = family._now() + family.INVITE_SECONDS + 1
    monkeypatch.setattr(family, "_now", lambda: later)
    assert client.post("/family/join", json={"invite": secret}).status_code == 404


def test_made_up_invites_fail(client):
    family_id, _ = start(client)
    for made_up in ["nonsense-invite", f"{family_id}.guessedsecret", "nofamily00.guessedsecret"]:
        assert client.post("/family/join", json={"invite": made_up}).status_code == 404


def test_invites_are_limited(client):
    _, elder = start(client)
    for _ in range(family.MAX_INVITES):
        assert client.post("/family/invite", headers=elder).status_code == 200
    assert client.post("/family/invite", headers=elder).status_code == 429


def test_many_helpers_can_join(client):
    family_id, elder, sushant = connect(client, "Sushant")
    priya = join(client, elder, "Priya")
    meena = join(client, elder, "Meena")
    allow_all(client, elder)
    assert [h["name"] for h in helpers(client, elder)] == ["Sushant", "Priya", "Meena"]
    for helper in (sushant, priya, meena):
        feed = client.get(f"/family/{family_id}/feed", headers=helper).json()
        assert feed["helpers"] == ["Sushant", "Priya", "Meena"]


def test_first_answer_wins_and_others_see_who(client):
    family_id, elder, sushant = connect(client, "Sushant")
    priya = join(client, elder, "Priya")
    allow_all(client, elder)
    approval_id = approval(client, elder)

    first = client.post(f"/approvals/{approval_id}/decision", json={"decision": "approved"}, headers=priya)
    assert first.json() == {"status": "approved", "decided_by": "Priya"}
    second = client.post(f"/approvals/{approval_id}/decision", json={"decision": "blocked"}, headers=sushant)
    assert second.status_code == 409
    assert client.get(f"/approvals/{approval_id}", headers=elder).json() == {"status": "approved", "decided_by": "Priya"}
    decisions = client.get(f"/family/{family_id}/feed", headers=sushant).json()["decisions"]
    assert decisions[0]["decided_by"] == "Priya"


def test_removing_one_helper_keeps_the_others(client):
    family_id, elder, sushant = connect(client, "Sushant")
    priya = join(client, elder, "Priya")
    allow_all(client, elder)
    sushant_id = helpers(client, elder)[0]["id"]
    left = client.delete(f"/family/helpers/{sushant_id}", headers=elder).json()["helpers"]
    assert [h["name"] for h in left] == ["Priya"]
    assert client.get(f"/family/{family_id}/feed", headers=sushant).status_code == 401
    feed = client.get(f"/family/{family_id}/feed", headers=priya).json()
    assert feed["events"][0]["kind"] == "helper_removed"


def test_call_numbers_put_the_latest_answer_first(client):
    family_id, elder, sushant = connect(client, "Sushant")
    priya = join(client, elder, "Priya")
    allow_all(client, elder)
    client.post("/family/call-number", headers=sushant, json={"number": "+919000000001"})
    client.post("/family/call-number", headers=priya, json={"number": "+919000000002"})
    approval_id = approval(client, elder)
    client.post(f"/approvals/{approval_id}/decision", json={"decision": "approved"}, headers=priya)
    calls = client.get("/family/questions", headers=elder).json()["calls"]
    assert [c["name"] for c in calls] == ["Priya", "Sushant"]


def test_missing_or_bad_token_is_401(client):
    assert client.get("/family/state").status_code == 401
    assert client.get("/family/state", headers=bearer("nonsense")).status_code == 401
    assert client.get("/family/state", headers=bearer("abc.elder.wrong")).status_code == 401
    assert client.get("/family/me", headers=bearer("abc.helper.h_1.wrong")).status_code == 401


def test_elder_token_cannot_read_feed_and_helper_token_cannot_post_events(client):
    family_id, elder, helper = connect(client)
    feed_url = f"/family/{family_id}/feed"
    assert client.get(feed_url, headers=elder).status_code == 401
    assert client.get(feed_url, headers=helper).status_code == 200
    event = {"kind": "task_started"}
    assert client.post("/events", json=event, headers=helper).status_code == 401
    assert client.post("/events", json=event, headers=elder).status_code == 200


def test_helper_cannot_see_another_family(client):
    _, _, helper = connect(client)
    other_id, _, _ = connect(client)
    assert client.get(f"/family/{other_id}/feed", headers=helper).status_code == 403


def test_demo_family_has_sushant_connected(client, monkeypatch):
    monkeypatch.setenv("NUDI_DEMO_FAMILY", "1")
    link = family.setup_demo("http://localhost:8787")
    token = link.split("#helper=", 1)[1]
    elder_token = client.post("/family/start", json={"elder_name": "Ajji"}).json()["elder_token"]
    assert [h["name"] for h in helpers(client, bearer(elder_token))] == ["Sushant"]
    assert client.get("/family/me", headers=bearer(token)).json()["status"] == "connected"


# --- Requests that arrive at the same moment (review on PR #37) ---


def test_an_answer_that_started_before_remove_does_not_bring_the_helper_back(client):
    family_id, elder, helper = connect(client)
    stale = family.helper_family(family._any_helper(helper["Authorization"]))  # read before Remove
    helper_id = helpers(client, elder)[0]["id"]
    client.delete(f"/family/helpers/{helper_id}", headers=elder)
    family._touch(stale)  # what decide() / reply do when they finish
    assert helpers(client, elder) == []
    assert client.get(f"/family/{family_id}/feed", headers=helper).status_code == 401


def test_saving_a_call_number_after_remove_is_refused(client):
    _, elder, helper = connect(client)
    stale = family.helper_family(family._any_helper(helper["Authorization"]))
    client.delete(f"/family/helpers/{helpers(client, elder)[0]['id']}", headers=elder)
    with pytest.raises(family.HTTPException) as error:
        family.set_call_number(family.CallNumberIn(number="+919000000001"), stale)
    assert error.value.status_code == 401
    assert helpers(client, elder) == []


def test_pause_is_not_undone_by_an_answer_in_flight(client):
    _, elder, helper = connect(client)
    stale = family.helper_family(family._any_helper(helper["Authorization"]))
    client.post("/family/sharing", headers=elder, json={"on": False})
    family._touch(stale)
    assert client.get("/family/state", headers=elder).json()["sharing_on"] is False


def test_people_joining_at_the_same_moment_are_all_kept(client):
    from concurrent.futures import ThreadPoolExecutor

    _, elder = start(client)
    invites = [invite(client, elder) for _ in range(8)]
    with ThreadPoolExecutor(8) as pool:
        list(pool.map(lambda pair: family.join(family.JoinRequest(invite=pair[1], name=f"P{pair[0]}")), enumerate(invites)))
    assert sorted(h["name"] for h in helpers(client, elder)) == [f"P{i}" for i in range(8)]


def test_one_invite_used_twice_at_once_lets_only_one_in(client):
    from concurrent.futures import ThreadPoolExecutor

    _, elder = start(client)
    secret = invite(client, elder)

    def try_join(name):
        try:
            family.join(family.JoinRequest(invite=secret, name=name))
            return True
        except family.HTTPException:
            return False

    with ThreadPoolExecutor(6) as pool:
        joined = list(pool.map(try_join, [f"P{i}" for i in range(6)]))
    assert joined.count(True) == 1
    assert len(helpers(client, elder)) == 1


def test_join_after_a_retried_save_gives_the_saved_token(client, monkeypatch):
    # DynamoDB runs change() again after a conflict; the token returned must be the one saved.
    _, elder = start(client)
    secret = invite(client, elder)
    db = family.storage()
    save = db.update_family

    def retry_once(family_id, change):
        change(db.get_family(family_id))  # a first try that loses the conflict and is thrown away
        return save(family_id, change)

    monkeypatch.setattr(db, "update_family", retry_once)
    token = client.post("/family/join", json={"invite": secret, "name": "Priya"}).json()["helper_token"]
    assert client.get("/family/me", headers=bearer(token)).status_code == 200


def test_demo_family_is_not_made_on_lambda(monkeypatch):
    import importlib

    from app import main

    monkeypatch.setenv("NUDI_DEMO_FAMILY", "1")
    monkeypatch.setenv("AWS_LAMBDA_FUNCTION_NAME", "nudi")
    calls = []
    monkeypatch.setattr(family, "setup_demo", lambda url: calls.append(url) or "")
    importlib.reload(main)
    assert calls == []
