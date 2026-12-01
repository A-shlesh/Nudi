# Shared steps for the Family Connect tests: start a family, invite, join, allow.


def bearer(token):
    return {"Authorization": f"Bearer {token}"}


def start(client, elder_name="Ajji"):
    """Returns (family_id, elder headers)."""
    started = client.post("/family/start", json={"elder_name": elder_name}).json()
    return started["family_id"], bearer(started["elder_token"])


def invite(client, elder):
    """The <family_id>.<secret> part of a fresh invite link."""
    url = client.post("/family/invite", headers=elder).json()["invite_url"]
    return url.split("#join=", 1)[1]


def join(client, elder, name="Sushant"):
    """Scans the QR and joins. Returns helper headers (still waiting for Allow)."""
    joined = client.post("/family/join", json={"invite": invite(client, elder), "name": name}).json()
    return bearer(joined["helper_token"])


def allow_all(client, elder):
    for helper in client.get("/family/state", headers=elder).json()["helpers"]:
        if helper["status"] == "request":
            client.post(f"/family/helpers/{helper['id']}/answer", headers=elder, json={"allow": True})


def connect(client, name="Sushant", allow=True):
    """A new family with one helper. Returns (family_id, elder headers, helper headers)."""
    family_id, elder = start(client)
    helper = join(client, elder, name)
    if allow:
        allow_all(client, elder)
    return family_id, elder, helper
