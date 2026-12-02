# Observability: real requests in, live numbers out at /ops/api/summary.

import time

import pytest

from app import family, metrics
from app.storage import SQLiteStorage

DEVICE_A = {"X-Nudi-Device": "install-a", "X-Nudi-Client": "extension"}
DEVICE_B = {"X-Nudi-Device": "install-b", "X-Nudi-Client": "family-dashboard"}


@pytest.fixture(autouse=True)
def fresh_family(tmp_path):
    family.set_storage(SQLiteStorage(str(tmp_path / "family.db")))


def summary(client, **params):
    response = client.get("/ops/api/summary", params={"polls": "true", **params})
    assert response.status_code == 200
    return response.json()


def test_every_action_is_recorded_with_status_and_latency(client):
    client.post("/trust", json={"url": "https://bescom.co.in"}, headers=DEVICE_A)
    client.post("/explain", json={"text": "KYC update", "page_title": "Bank"}, headers=DEVICE_A)
    client.get("/health", headers=DEVICE_A)

    data = summary(client)
    endpoints = {row["endpoint"]: row for row in data["endpoints"]}
    assert endpoints["POST /trust"]["requests"] == 1
    assert endpoints["POST /explain"]["requests"] == 1
    assert endpoints["GET /health"]["kind"] == "poll"
    assert data["totals"]["requests"] == 3
    assert data["totals"]["requests_last_minute"] == 3
    assert data["series"][-1]["requests"] == 3
    assert all(row["ms"] >= 0 for row in data["recent"])
    assert data["totals"]["latency"]["p95"] >= 0


def test_failed_requests_count_as_errors(client):
    client.get("/family/state", headers={**DEVICE_A, "Authorization": "Bearer nope"})  # 401
    client.post("/trust", json={}, headers=DEVICE_A)  # 422
    client.post("/trust", json={"url": "https://example.com"}, headers=DEVICE_A)  # 200

    totals = summary(client)["totals"]
    assert totals["requests"] == 3
    assert totals["failed"] == 2
    assert totals["client_errors"] == 2
    assert totals["server_errors"] == 0
    assert totals["error_rate"] == round(2 / 3, 4)


def test_a_crash_is_recorded_as_a_server_error(client, monkeypatch):
    from fastapi.testclient import TestClient

    from app import main

    def broken(*_args, **_kwargs):
        raise RuntimeError("boom")

    monkeypatch.setattr(main, "check_trust", broken)
    TestClient(main.app, raise_server_exceptions=False).post("/trust", json={"url": "https://example.com"})

    data = summary(client)
    assert data["totals"]["server_errors"] == 1
    assert data["recent"][0]["status"] == 500


def test_routes_are_stored_as_patterns_never_real_ids(client):
    client.get("/family/fam_secret123/feed", headers=DEVICE_B)
    client.get("/approvals/appr_secret456", headers=DEVICE_B)

    routes = {row["route"] for row in summary(client)["recent"]}
    assert routes == {"/family/{family_id}/feed", "/approvals/{approval_id}"}
    assert "secret" not in str(metrics.store().since(0))


def test_active_devices_are_distinct_and_hashed(client):
    for _ in range(3):
        client.get("/health", headers=DEVICE_A)
    client.get("/health", headers=DEVICE_B)

    active = summary(client)["active"]
    assert active["devices"] == 2
    assert active["by_client"] == {"extension": 1, "family-dashboard": 1}
    assert "install-a" not in str(metrics.store().since(0))


def test_polling_can_be_hidden(client):
    client.get("/health", headers=DEVICE_A)
    client.post("/trust", json={"url": "https://example.com"}, headers=DEVICE_A)

    data = summary(client, polls="false")
    assert [row["endpoint"] for row in data["endpoints"]] == ["POST /trust"]
    assert data["active"]["devices"] == 1  # devices still count, whatever the filter


def test_dashboard_requests_are_not_counted(client):
    client.get("/ops/")
    summary(client)
    summary(client)
    assert summary(client)["totals"]["requests"] == 0


def test_static_pages_are_grouped(client):
    client.get("/demo/")
    row = summary(client)["recent"][0]
    assert (row["route"], row["kind"]) == ("/demo/*", "page")


def test_favicon_is_served_and_counted_as_a_page(client):
    assert client.get("/favicon.ico").status_code == 200
    row = summary(client)["recent"][0]
    assert (row["route"], row["kind"], row["status"]) == ("/favicon.ico", "page", 200)


def test_the_bare_address_opens_the_dashboard(client):
    response = client.get("/", follow_redirects=False)
    assert (response.status_code, response.headers["location"]) == (307, "/ops/")
    assert summary(client, polls="false")["totals"]["failed"] == 0


def test_access_key_when_set(client, monkeypatch):
    monkeypatch.setenv("NUDI_OPS_KEY", "let-me-in")
    assert client.get("/ops/api/summary").status_code == 401
    assert client.get("/ops/api/summary", headers={"X-Ops-Key": "wrong"}).status_code == 401
    assert client.get("/ops/api/summary", headers={"X-Ops-Key": "let-me-in"}).status_code == 200


def test_the_dashboard_page_is_served(client):
    page = client.get("/ops/")
    assert page.status_code == 200
    assert "Nudi Ops" in page.text


# ---------- the maths, on hand-made rows (tests only) ----------


def row(at, status=200, ms=10.0, device="d1", kind="action", route="/trust", method="POST", client="extension"):
    return {"at": at, "status": status, "ms": ms, "device": device, "kind": kind, "route": route, "method": method, "client": client}


def test_percentile_nearest_rank():
    values = list(range(1, 101))
    assert metrics.percentile(values, 0.95) == 95
    assert metrics.percentile([7.0], 0.95) == 7
    assert metrics.percentile([], 0.95) == 0


def test_summary_per_minute_series_and_latency():
    now = 1_800_000_000.0 - (1_800_000_000.0 % 60) + 30  # 30s into a minute
    rows = [row(now - 5, ms=100), row(now - 6, ms=300, status=500), row(now - 70, ms=50)]
    data = metrics.summarize(rows, now, 5, include_polls=True)

    assert [point["requests"] for point in data["series"]] == [0, 0, 0, 1, 2]
    assert data["series"][-1]["errors"] == 1
    assert data["series"][-1]["avg_ms"] == 200
    assert data["series"][-1]["p95_ms"] == 300
    assert data["totals"]["requests_last_minute"] == 2
    assert data["totals"]["latency"] == {"avg": 150.0, "p95": 300.0}
    assert data["health"]["status"] == "down"  # 1 of 3 recent requests was a 5xx


def test_devices_seen_more_than_five_minutes_ago_are_not_active():
    now = time.time()
    rows = [row(now - 10, device="new"), row(now - 6 * 60, device="old")]
    assert metrics.summarize(rows, now, 30, include_polls=True)["active"]["devices"] == 1


def test_health_states():
    now = time.time()
    assert metrics.summarize([], now, 15, True)["health"]["status"] == "idle"
    ok = [row(now - i) for i in range(1, 40)]
    assert metrics.summarize(ok, now, 15, True)["health"]["status"] == "healthy"
    slow = [row(now - i, ms=6000) for i in range(1, 40)]
    assert metrics.summarize(slow, now, 15, True)["health"]["status"] == "degraded"
