"""
Storage for Family Connect: ONE interface, two versions.

  SQLiteStorage    a file on this computer (backend/nudi.db). Used by default.
  DynamoStorage    AWS DynamoDB. Used automatically when the configured table names
                   are set and
                   AWS credentials exist (or we are running on AWS Lambda).

What is stored (and nothing else):
  families   one record per family: its helpers and short-lived invites
  events     small Nudi events (see family.py for the allowed kinds)
  approvals  payment and website checks
  questions  questions and replies explicitly shared with family

Every record is a plain dict. Events and approvals are keyed by
(family_id, item_id), and item ids start with a timestamp so they sort by time.
"""

import json
import os
import sqlite3
import threading
import time
from pathlib import Path
from typing import Callable, Protocol


class Storage(Protocol):
    """What Family Connect needs from a database. SQLiteStorage and DynamoStorage both do all of this."""

    def get_family(self, family_id: str) -> dict | None: ...
    def put_family(self, family: dict, *, if_missing: bool = False) -> None: ...
    def update_family(self, family_id: str, change: Callable[[dict], None]) -> dict | None: ...
    def add_event(self, family_id: str, event: dict) -> None: ...
    def list_events(self, family_id: str, limit: int = 100) -> list[dict]: ...
    def put_approval(self, family_id: str, approval: dict) -> None: ...
    def decide_approval(self, family_id: str, pending: dict, update: dict) -> bool: ...
    def get_approval(self, family_id: str, approval_id: str) -> dict | None: ...
    def list_approvals(self, family_id: str, limit: int = 20) -> list[dict]: ...
    def add_question(self, family_id: str, question: dict, *, since: float, limit: int) -> bool: ...
    def get_question(self, family_id: str, question_id: str) -> dict | None: ...
    def list_questions(self, family_id: str, limit: int = 30) -> list[dict]: ...
    def reply_to_question(self, family_id: str, question: dict) -> bool: ...


# ---------------------------------------------------------------------------
# SQLite (local)
# ---------------------------------------------------------------------------


class SQLiteStorage:
    """Family Connect in a local SQLite file. One lock keeps threads from writing at the same time."""

    def __init__(self, path: str):
        # check_same_thread=False + a lock: FastAPI may call us from several threads.
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.Lock()
        with self._lock:
            self._db.executescript(
                """
                CREATE TABLE IF NOT EXISTS families (id TEXT PRIMARY KEY, data TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS events (family_id TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (family_id, id));
                CREATE TABLE IF NOT EXISTS approvals (family_id TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (family_id, id));
                CREATE TABLE IF NOT EXISTS questions (family_id TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (family_id, id));
                CREATE INDEX IF NOT EXISTS questions_sent_at ON questions (family_id, json_extract(data, '$.at'));
                """
            )

    def _one(self, sql: str, args: tuple) -> tuple | None:
        """One row of a query, or None."""
        with self._lock:
            return self._db.execute(sql, args).fetchone()

    def _all(self, sql: str, args: tuple) -> list[tuple]:
        """Every row of a query."""
        with self._lock:
            return self._db.execute(sql, args).fetchall()

    def _write(self, sql: str, args: tuple) -> int:
        """Runs one write and returns how many rows it changed."""
        with self._lock:
            cursor = self._db.execute(sql, args)
            self._db.commit()
            return cursor.rowcount

    def get_family(self, family_id):
        """One family record, or None."""
        row = self._one("SELECT data FROM families WHERE id = ?", (family_id,))
        return json.loads(row[0]) if row else None

    def put_family(self, family, *, if_missing=False):
        """Saves a family record (if_missing=True: only if it does not exist yet)."""
        conflict = "IGNORE" if if_missing else "REPLACE"
        self._write(f"INSERT OR {conflict} INTO families (id, data) VALUES (?, ?)", (family["family_id"], json.dumps(family)))

    def update_family(self, family_id, change):
        """Read, change and save in one step, so two requests at once cannot undo each other.
        If change() raises, nothing is saved."""
        with self._lock:
            row = self._db.execute("SELECT data FROM families WHERE id = ?", (family_id,)).fetchone()
            if not row:
                return None
            family = json.loads(row[0])
            change(family)
            self._db.execute("UPDATE families SET data = ? WHERE id = ?", (json.dumps(family), family_id))
            self._db.commit()
            return family

    def add_event(self, family_id, event):
        """Saves one activity event."""
        self._write("INSERT INTO events VALUES (?, ?, ?)", (family_id, event["id"], json.dumps(event)))

    def list_events(self, family_id, limit=100):
        """The newest events, newest first."""
        rows = self._all("SELECT data FROM events WHERE family_id = ? ORDER BY id DESC LIMIT ?", (family_id, limit))
        return [json.loads(r[0]) for r in rows]

    def put_approval(self, family_id, approval):
        """Saves an approval request."""
        self._write("INSERT OR REPLACE INTO approvals VALUES (?, ?, ?)", (family_id, approval["id"], json.dumps(approval)))

    def decide_approval(self, family_id, pending, update):
        """Saves the decision only if the approval is still pending. False if someone answered first."""
        return self._write(
            "UPDATE approvals SET data = ? WHERE family_id = ? AND id = ? AND json_extract(data, '$.status') = 'pending'",
            (json.dumps(update), family_id, pending["id"]),
        ) == 1

    def get_approval(self, family_id, approval_id):
        """One approval, or None."""
        row = self._one("SELECT data FROM approvals WHERE family_id = ? AND id = ?", (family_id, approval_id))
        return json.loads(row[0]) if row else None

    def list_approvals(self, family_id, limit=20):
        """The newest approvals, newest first."""
        rows = self._all("SELECT data FROM approvals WHERE family_id = ? ORDER BY id DESC LIMIT ?", (family_id, limit))
        return [json.loads(r[0]) for r in rows]

    def add_question(self, family_id, question, *, since, limit):
        """Saves a question unless `limit` were already sent since `since`. False = rate limited or a repeat."""
        return self._write(
            """INSERT OR IGNORE INTO questions (family_id, id, data)
               SELECT ?, ?, ?
               WHERE (SELECT count(*) FROM questions WHERE family_id = ? AND json_extract(data, '$.at') > ?) < ?""",
            (family_id, question["id"], json.dumps(question), family_id, since, limit),
        ) == 1

    def get_question(self, family_id, question_id):
        """One question, or None."""
        row = self._one("SELECT data FROM questions WHERE family_id = ? AND id = ?", (family_id, question_id))
        return json.loads(row[0]) if row else None

    def list_questions(self, family_id, limit=30):
        """The newest questions, newest first."""
        rows = self._all("SELECT data FROM questions WHERE family_id = ? ORDER BY id DESC LIMIT ?", (family_id, limit))
        return [json.loads(row[0]) for row in rows]

    def reply_to_question(self, family_id, question):
        """Saves the reply only if there is none yet. False if someone replied first."""
        return self._write(
            """UPDATE questions SET data = ?
               WHERE family_id = ? AND id = ? AND json_extract(data, '$.reply') IS NULL""",
            (json.dumps(question), family_id, question["id"]),
        ) == 1


# ---------------------------------------------------------------------------
# DynamoDB (AWS)
# ---------------------------------------------------------------------------


class DynamoStorage:
    """
    families  : partition key "family_id"
    events    : partition key "family_id", sort key "id"
    approvals and questions : partition key "family_id", sort key "id"
    Records are stored as one JSON string in "data", so numbers need no special handling.
    """

    def __init__(self, families: str, events: str, approvals: str, questions: str | None = None):
        import boto3  # only needed on AWS

        dynamo = boto3.resource("dynamodb")
        self._families = dynamo.Table(families)
        self._events = dynamo.Table(events)
        self._approvals = dynamo.Table(approvals)
        self._questions = dynamo.Table(questions) if questions else self._approvals
        self._question_prefix = "" if questions else "question#"

    def get_family(self, family_id):
        """One family record, or None."""
        item = self._families.get_item(Key={"family_id": family_id}, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def put_family(self, family, *, if_missing=False):
        """Saves a family record (if_missing=True: only if it does not exist yet)."""
        from botocore.exceptions import ClientError

        item = {"family_id": family["family_id"], "data": json.dumps(family)}
        if not if_missing:
            self._families.put_item(Item=item)
            return
        try:
            self._families.put_item(Item=item, ConditionExpression="attribute_not_exists(family_id)")
        except ClientError as error:
            if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
                raise

    def update_family(self, family_id, change):
        """Read, change and save only if nobody saved in between; otherwise read again and retry."""
        from botocore.exceptions import ClientError

        for attempt in range(5):
            item = self._families.get_item(Key={"family_id": family_id}, ConsistentRead=True).get("Item")
            if not item:
                return None
            family = json.loads(item["data"])
            change(family)
            try:
                self._families.put_item(
                    Item={"family_id": family_id, "data": json.dumps(family)},
                    ConditionExpression="#data = :previous",
                    ExpressionAttributeNames={"#data": "data"},
                    ExpressionAttributeValues={":previous": item["data"]},
                )
                return family
            except ClientError as error:
                if error.response["Error"]["Code"] != "ConditionalCheckFailedException":
                    raise
                time.sleep(0.01 * (attempt + 1))
        raise RuntimeError("The family record is busy. Please try again.")

    def _newest(self, table, family_id, limit):
        """The newest `limit` items of one family in a table, newest first."""
        from boto3.dynamodb.conditions import Key

        result = table.query(
            KeyConditionExpression=Key("family_id").eq(family_id),
            ScanIndexForward=False,
            Limit=limit,
            ConsistentRead=True,
        )
        return [json.loads(item["data"]) for item in result.get("Items", [])]

    def add_event(self, family_id, event):
        """Saves one activity event."""
        self._events.put_item(Item={"family_id": family_id, "id": event["id"], "data": json.dumps(event)})

    def list_events(self, family_id, limit=100):
        """The newest events, newest first."""
        return self._newest(self._events, family_id, limit)

    def put_approval(self, family_id, approval):
        """Saves an approval request."""
        self._approvals.put_item(Item={"family_id": family_id, "id": approval["id"], "data": json.dumps(approval)})

    def decide_approval(self, family_id, pending, update):
        """Saves the decision only if the approval is still pending. False if someone answered first."""
        from botocore.exceptions import ClientError

        try:
            self._approvals.put_item(
                Item={"family_id": family_id, "id": pending["id"], "data": json.dumps(update)},
                ConditionExpression="#data = :pending",
                ExpressionAttributeNames={"#data": "data"},
                ExpressionAttributeValues={":pending": json.dumps(pending)},
            )
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def get_approval(self, family_id, approval_id):
        """One approval, or None."""
        item = self._approvals.get_item(Key={"family_id": family_id, "id": approval_id}, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def list_approvals(self, family_id, limit=20):
        """The newest approvals, newest first."""
        return self._newest(self._approvals, family_id, limit)

    def _write_question(self, item, condition):
        """Writes a question item only if `condition` holds. False if it does not."""
        from botocore.exceptions import ClientError

        try:
            self._questions.put_item(Item=item, ConditionExpression=condition)
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def add_question(self, family_id, question, *, since, limit):
        """Saves a question unless `limit` were already sent since `since`. False = rate limited or a repeat."""
        from botocore.exceptions import ClientError

        table = self._questions
        key = {"family_id": "rate#" + family_id, "id": "send-window"}
        item = {"family_id": self._question_prefix + family_id, "id": question["id"], "data": json.dumps(question)}
        # Update the rolling window and insert the question together so retries use no quota.
        for attempt in range(limit + 1):
            current = table.get_item(Key=key, ConsistentRead=True).get("Item")
            previous = current["data"] if current else "[]"
            recent = [sent for sent in json.loads(previous) if sent > since]
            if len(recent) >= limit:
                return False
            window = {
                "TableName": table.name,
                "Item": {**key, "data": json.dumps([*recent, question["at"]])},
                "ConditionExpression": "attribute_not_exists(id)",
            }
            if current:
                window["ConditionExpression"] = "#data = :previous"
                window["ExpressionAttributeNames"] = {"#data": "data"}
                window["ExpressionAttributeValues"] = {":previous": previous}
            try:
                table.meta.client.transact_write_items(TransactItems=[
                    {"Put": window},
                    {"Put": {"TableName": table.name, "Item": item, "ConditionExpression": "attribute_not_exists(id)"}},
                ])
                return True
            except ClientError as error:
                reasons = [reason.get("Code") for reason in error.response.get("CancellationReasons", [])]
                if error.response["Error"]["Code"] != "TransactionCanceledException":
                    raise
                if reasons[1:] == ["ConditionalCheckFailed"] or (not reasons and self.get_question(family_id, question["id"])):
                    return False
                if attempt == limit or any(
                    code not in (None, "None", "ConditionalCheckFailed", "TransactionConflict") for code in reasons
                ):
                    raise
                time.sleep(0.01 * (attempt + 1))

    def get_question(self, family_id, question_id):
        """One question, or None."""
        key = {"family_id": self._question_prefix + family_id, "id": question_id}
        item = self._questions.get_item(Key=key, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def list_questions(self, family_id, limit=30):
        """The newest questions, newest first."""
        return self._newest(self._questions, self._question_prefix + family_id, limit)

    def reply_to_question(self, family_id, question):
        """Saves the reply only if there is none yet. False if someone replied first."""
        item = {
            "family_id": self._question_prefix + family_id,
            "id": question["id"],
            "data": json.dumps(question),
            "replied": True,
        }
        return self._write_question(item, "attribute_exists(id) AND attribute_not_exists(replied)")


# ---------------------------------------------------------------------------
# Choosing one
# ---------------------------------------------------------------------------

_DEFAULT_DB = Path(__file__).resolve().parents[1] / "nudi.db"


def make_storage() -> Storage:
    """DynamoDB when the table names are set and we are on AWS, else the local SQLite file."""
    families = os.getenv("FAMILIES_TABLE")
    events = os.getenv("EVENTS_TABLE")
    approvals = os.getenv("APPROVALS_TABLE")
    questions = os.getenv("QUESTIONS_TABLE")
    on_lambda = bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
    has_aws = on_lambda or bool(os.getenv("AWS_ACCESS_KEY_ID"))
    if families and events and approvals and has_aws:
        return DynamoStorage(families, events, approvals, questions)
    return SQLiteStorage(os.getenv("NUDI_DB_PATH", str(_DEFAULT_DB)))
