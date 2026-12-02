"""
Observability: every request the backend serves is measured and shown live at /ops/.

  RequestMetrics   ASGI middleware. For each request it records the time, the route
                   TEMPLATE (e.g. /family/{family_id}/feed, never the real path, so no
                   ids or tokens are stored), method, status, latency and a hashed device id.
  MetricsStore     where those rows live: SQLite locally, DynamoDB on AWS Lambda
                   (Lambda runs several copies at once, so counters in memory would be wrong).
  /ops/api/summary everything the dashboard shows, worked out from the stored rows:
                   requests per minute, failed requests and error rate, average and P95
                   latency, active devices, a per-endpoint table and a live request log.

Nothing here is simulated: the only way a number changes is a real request.
On Lambda each request is also written to the logs in CloudWatch Embedded Metric
Format, so the same numbers appear on the CloudWatch dashboard in template.yaml.
"""

import hashlib
import hmac
import json
import math
import os
import secrets
import sqlite3
import threading
import time
from collections import defaultdict
from pathlib import Path
from typing import Protocol

from fastapi import APIRouter, Header, HTTPException, Query
from starlette.concurrency import run_in_threadpool
from starlette.routing import Match, Mount

KEEP_SECONDS = 2 * 24 * 3600   # rows expire after two days (DynamoDB TTL / SQLite cleanup)
ACTIVE_SECONDS = 5 * 60        # a device counts as active if it was seen in the last 5 minutes
DEVICE_HEADER = "x-nudi-device"
CLIENT_HEADER = "x-nudi-client"
KNOWN_CLIENTS = {"extension", "family-dashboard"}

# Background reads the extension and the family dashboard repeat every few seconds.
# They are real traffic, but the dashboard can hide them so people's actions stand out.
POLL_ROUTES = {
    "GET /health",
    "GET /family/state",
    "GET /family/me",
    "GET /family/questions",
    "GET /family/safety",
    "GET /family/push/key",
    "GET /family/{family_id}/feed",
    "GET /approvals/{approval_id}",
}
# The dashboard's own requests are not counted, so watching it never changes it.
SKIP_PREFIXES = ("/ops",)


# ---------------------------------------------------------------------------
# Storage
# ---------------------------------------------------------------------------


class MetricsStore(Protocol):
    """Where request rows are kept: add one, or read all since a time."""

    def add(self, row: dict) -> None: ...
    def since(self, start: float) -> list[dict]: ...


class SQLiteMetrics:
    """Request rows in the local SQLite file. Rows older than two days are cleaned up now and then."""

    def __init__(self, path: str):
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.Lock()
        self._added = 0
        with self._lock:
            self._db.execute("CREATE TABLE IF NOT EXISTS requests (at REAL NOT NULL, data TEXT NOT NULL)")
            self._db.execute("CREATE INDEX IF NOT EXISTS requests_at ON requests (at)")
            self._db.commit()

    def add(self, row):
        """Saves one request row."""
        with self._lock:
            self._db.execute("INSERT INTO requests (at, data) VALUES (?, ?)", (row["at"], json.dumps(row)))
            self._added += 1
            if self._added % 500 == 0:  # keep the file small
                self._db.execute("DELETE FROM requests WHERE at < ?", (time.time() - KEEP_SECONDS,))
            self._db.commit()

    def since(self, start):
        """Every request row from `start` (a Unix time) until now."""
        with self._lock:
            rows = self._db.execute("SELECT data FROM requests WHERE at >= ? ORDER BY at", (start,)).fetchall()
        return [json.loads(data) for (data,) in rows]


class DynamoMetrics:
    """
    Partition key "hour" (e.g. "2026-12-02T15"), sort key "id" ("<timestamp>#<random>").
    One partition per hour keeps the "last N minutes" read to one or two queries.
    "expires" is the table's TTL attribute, so old rows delete themselves.
    """

    def __init__(self, table: str):
        import boto3  # only needed on AWS

        self._table = boto3.resource("dynamodb").Table(table)

    @staticmethod
    def _hour(at: float) -> str:
        return time.strftime("%Y-%m-%dT%H", time.gmtime(at))

    def add(self, row):
        """Saves one request row."""
        self._table.put_item(Item={
            "hour": self._hour(row["at"]),
            "id": f"{row['at']:.6f}#{secrets.token_hex(3)}",
            "data": json.dumps(row),
            "expires": int(row["at"] + KEEP_SECONDS),
        })

    def since(self, start):
        """Every request row from `start` (a Unix time) until now."""
        from boto3.dynamodb.conditions import Key

        rows: list[dict] = []
        hour = start - start % 3600
        while hour <= time.time():
            query = {"KeyConditionExpression": Key("hour").eq(self._hour(hour)) & Key("id").gte(f"{start:.6f}")}
            while True:
                page = self._table.query(**query)
                rows.extend(json.loads(item["data"]) for item in page.get("Items", []))
                if "LastEvaluatedKey" not in page:
                    break
                query["ExclusiveStartKey"] = page["LastEvaluatedKey"]
            hour += 3600
        return rows


_DEFAULT_DB = Path(__file__).resolve().parents[1] / "nudi.db"
_store: MetricsStore | None = None
_store_lock = threading.Lock()


def store() -> MetricsStore:
    """The metrics store, created on first use: DynamoDB on AWS, else SQLite."""
    global _store
    with _store_lock:
        if _store is None:
            table = os.getenv("METRICS_TABLE")
            on_aws = bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME") or os.getenv("AWS_ACCESS_KEY_ID"))
            if table and on_aws:
                _store = DynamoMetrics(table)
            else:
                _store = SQLiteMetrics(os.getenv("NUDI_DB_PATH", str(_DEFAULT_DB)))
        return _store


def set_store(new: MetricsStore | None) -> None:
    """Tests use this to give each test its own empty store."""
    global _store
    with _store_lock:
        _store = new


def storage_name() -> str:
    """"DynamoDB" or "SQLite", shown on the dashboard."""
    return "DynamoDB" if isinstance(store(), DynamoMetrics) else "SQLite"


# ---------------------------------------------------------------------------
# Measuring each request
# ---------------------------------------------------------------------------


def _hash(value: str) -> str:
    """A short one-way hash, so device ids and IP addresses are never stored as they are."""
    return hashlib.sha256(("nudi-metrics:" + value).encode()).hexdigest()[:10]


def _header(scope, name: str) -> str:
    """One request header from the raw ASGI scope ("" if missing)."""
    for key, value in scope.get("headers", []):
        if key.decode("latin-1").lower() == name:
            return value.decode("latin-1")
    return ""


def _client_ip(scope) -> str:
    """The caller's IP address (the first X-Forwarded-For entry behind API Gateway)."""
    forwarded = _header(scope, "x-forwarded-for").split(",")[0].strip()
    if forwarded:
        return forwarded
    client = scope.get("client")
    return client[0] if client else ""


def static_folder(app, scope) -> str | None:
    """"/demo/*" for a file in a static folder. Call before the app runs: it changes the scope."""
    for route in getattr(app, "routes", []):
        if isinstance(route, Mount) and route.matches(scope)[0] == Match.FULL:
            return route.path + "/*"
    return None


def route_template(scope, folder: str | None = None) -> str:
    """The matching route's pattern, never the real path (it may hold ids or tokens)."""
    route = scope.get("route")  # FastAPI leaves the matched API route here
    if getattr(route, "path", None):
        return route.path
    return folder or "(no route)"


def traffic_kind(method: str, route: str) -> str:
    """"page" (static files), "poll" (automatic refreshes) or "action" (something a person did)."""
    if route.endswith("/*") or route in ("/", "/favicon.ico"):
        return "page"
    return "poll" if f"{method} {route}" in POLL_ROUTES else "action"


def device_of(scope) -> tuple[str, str]:
    """(hashed device id, client type). The extension and family dashboard send a random
    install id; anything else is counted by a hash of its IP address and browser."""
    client = _header(scope, CLIENT_HEADER).strip().lower()
    client = client if client in KNOWN_CLIENTS else "browser"
    device = _header(scope, DEVICE_HEADER).strip()[:64]
    if not device:
        device = _client_ip(scope) + "|" + _header(scope, "user-agent")
    return _hash(device), client


def _emit_cloudwatch(row: dict) -> None:
    """One log line in CloudWatch Embedded Metric Format: CloudWatch turns it into metrics."""
    print(json.dumps({
        "_aws": {
            "Timestamp": int(row["at"] * 1000),
            "CloudWatchMetrics": [{
                "Namespace": "Nudi",
                "Dimensions": [["Service"]],
                "Metrics": [
                    {"Name": "Requests", "Unit": "Count"},
                    {"Name": "Errors", "Unit": "Count"},
                    {"Name": "Latency", "Unit": "Milliseconds"},
                ],
            }],
        },
        "Service": "nudi-api",
        "Requests": 1,
        "Errors": 1 if row["status"] >= 400 else 0,
        "Latency": row["ms"],
        "route": row["route"],
        "method": row["method"],
        "status": row["status"],
        "kind": row["kind"],
        "client": row["client"],
        "device": row["device"],
    }), flush=True)


class RequestMetrics:
    """Pure ASGI middleware, so it sees the real status of every response, including crashes."""

    def __init__(self, app):
        self.app = app
        self.on_lambda = bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))

    async def __call__(self, scope, receive, send):
        path = scope.get("path", "")
        if scope["type"] != "http" or scope.get("method") == "OPTIONS" or path.startswith(SKIP_PREFIXES):
            await self.app(scope, receive, send)
            return

        folder = static_folder(scope.get("app"), scope)
        started = time.perf_counter()
        status = 500  # if the app crashes before answering, it counts as a server error

        async def send_and_watch(message):
            nonlocal status
            if message["type"] == "http.response.start":
                status = message["status"]
            await send(message)

        try:
            await self.app(scope, receive, send_and_watch)
        except Exception:
            status = 500
            raise
        finally:
            await self._record(scope, folder, status, (time.perf_counter() - started) * 1000)

    async def _record(self, scope, folder: str | None, status: int, ms: float) -> None:
        try:
            method = scope["method"]
            route = route_template(scope, folder)
            device, client = device_of(scope)
            row = {
                "at": time.time(),
                "method": method,
                "route": route,
                "status": status,
                "ms": round(ms, 1),
                "kind": traffic_kind(method, route),
                "client": client,
                "device": device,
            }
            await run_in_threadpool(store().add, row)
            if self.on_lambda:
                _emit_cloudwatch(row)
        except Exception as error:  # monitoring must never break the app
            print(f"metrics: could not record a request: {error}", flush=True)


# ---------------------------------------------------------------------------
# Summary for the dashboard
# ---------------------------------------------------------------------------


def percentile(values: list[float], share: float) -> float:
    """Nearest-rank percentile (P95 = share 0.95). Empty list -> 0."""
    if not values:
        return 0.0
    ordered = sorted(values)
    return float(ordered[max(0, math.ceil(share * len(ordered)) - 1)])


def _latency(values: list[float]) -> dict:
    """Average and P95 latency in milliseconds."""
    return {
        "avg": round(sum(values) / len(values), 1) if values else 0.0,
        "p95": round(percentile(values, 0.95), 1),
    }


def _health(recent: list[dict]) -> dict:
    """Overall status from the last 5 minutes: error rate first, then P95 latency."""
    if not recent:
        return {"status": "idle", "reason": "No requests in the last 5 minutes"}
    failed = sum(1 for row in recent if row["status"] >= 500)
    rate = failed / len(recent)
    p95 = percentile([row["ms"] for row in recent], 0.95)
    if rate >= 0.25:
        return {"status": "down", "reason": f"{rate:.0%} of requests failed with a server error"}
    if rate >= 0.05 or p95 >= 5000:
        reason = f"{rate:.0%} server errors" if rate >= 0.05 else f"P95 latency {p95 / 1000:.1f}s"
        return {"status": "degraded", "reason": reason}
    return {"status": "healthy", "reason": "Server errors under 5% and P95 under 5s"}


def summarize(rows: list[dict], now: float, window_minutes: int, include_polls: bool) -> dict:
    # Every device seen counts as active, whatever the filter.
    """Turns raw request rows into everything the /ops/ dashboard shows: totals, error rate,
    latency, active devices, a per-minute series, a per-endpoint table and the latest requests.
    """
    active_rows = [row for row in rows if row["at"] >= now - ACTIVE_SECONDS]
    by_client: dict[str, set] = defaultdict(set)
    for row in active_rows:
        by_client[row["client"]].add(row["device"])
    active_devices = set().union(*by_client.values()) if by_client else set()

    if not include_polls:
        rows = [row for row in rows if row["kind"] == "action"]
    start = now - window_minutes * 60
    rows = [row for row in rows if start <= row["at"] <= now]

    # Per-minute series, oldest first, ending with the current minute.
    first_minute = int(now // 60) - window_minutes + 1
    minutes = [first_minute + i for i in range(window_minutes)]
    buckets: dict[int, list[dict]] = defaultdict(list)
    for row in rows:
        buckets[int(row["at"] // 60)].append(row)
    series = []
    for minute in minutes:
        bucket = buckets.get(minute, [])
        latency = _latency([row["ms"] for row in bucket])
        series.append({
            "minute": minute * 60,
            "requests": len(bucket),
            "errors": sum(1 for row in bucket if row["status"] >= 400),
            "avg_ms": latency["avg"],
            "p95_ms": latency["p95"],
        })

    last_minute = [row for row in rows if row["at"] >= now - 60]
    failed = [row for row in rows if row["status"] >= 400]
    endpoints: dict[str, list[dict]] = defaultdict(list)
    for row in rows:
        endpoints[f"{row['method']} {row['route']}"].append(row)
    endpoint_table = []
    for name, group in endpoints.items():
        latency = _latency([row["ms"] for row in group])
        errors = sum(1 for row in group if row["status"] >= 400)
        endpoint_table.append({
            "endpoint": name,
            "kind": group[0]["kind"],
            "requests": len(group),
            "errors": errors,
            "error_rate": round(errors / len(group), 4),
            "avg_ms": latency["avg"],
            "p95_ms": latency["p95"],
            "last_at": max(row["at"] for row in group),
        })
    endpoint_table.sort(key=lambda item: (-item["requests"], item["endpoint"]))

    return {
        "generated_at": now,
        "window_minutes": window_minutes,
        "include_polls": include_polls,
        "storage": storage_name(),
        "health": _health([row for row in rows if row["at"] >= now - ACTIVE_SECONDS]),
        "totals": {
            "requests": len(rows),
            "requests_last_minute": len(last_minute),
            "requests_per_minute": round(len(rows) / window_minutes, 2),
            "failed": len(failed),
            "client_errors": sum(1 for row in failed if row["status"] < 500),
            "server_errors": sum(1 for row in failed if row["status"] >= 500),
            "error_rate": round(len(failed) / len(rows), 4) if rows else 0.0,
            "latency": _latency([row["ms"] for row in rows]),
            "last_request_at": max((row["at"] for row in rows), default=None),
        },
        "active": {
            "devices": len(active_devices),
            "by_client": {client: len(devices) for client, devices in sorted(by_client.items())},
            "window_seconds": ACTIVE_SECONDS,
        },
        "series": series,
        "endpoints": endpoint_table,
        "recent": [
            {key: row[key] for key in ("at", "method", "route", "status", "ms", "kind", "client", "device")}
            for row in sorted(rows, key=lambda row: row["at"], reverse=True)[:40]
        ],
    }


# ---------------------------------------------------------------------------
# API for the dashboard
# ---------------------------------------------------------------------------

router = APIRouter(prefix="/ops/api")


def _check_key(given: str | None) -> None:
    """If NUDI_OPS_KEY is set (it is on AWS), the dashboard needs it: /ops/#key=..."""
    expected = os.getenv("NUDI_OPS_KEY", "")
    if expected and not hmac.compare_digest((given or "").encode(), expected.encode()):
        raise HTTPException(401, "This dashboard needs its access key")


@router.get("/summary")
def summary(
    window: int = Query(30, ge=5, le=120),
    polls: bool = Query(True),
    x_ops_key: str | None = Header(default=None),
):
    """The /ops/ dashboard's data. Needs the X-Ops-Key header when NUDI_OPS_KEY is set."""
    _check_key(x_ops_key)
    now = time.time()
    rows = store().since(now - max(window * 60, ACTIVE_SECONDS) - 60)
    return summarize(rows, now, window, polls)
