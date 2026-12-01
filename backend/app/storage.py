"""
Storage for Family Link: ONE interface, two versions.

  SQLiteStorage    a file on this computer (backend/nudi.db). Used by default.
  DynamoStorage    AWS DynamoDB. Used automatically when the configured table names
                   are set and
                   AWS credentials exist (or we are running on AWS Lambda).

What is stored (and nothing else):
  families   one record per paired family + short-lived pairing codes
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
from typing import Protocol


class Storage(Protocol):
    def get_family(self, family_id: str) -> dict | None: ...
    def put_family(self, family: dict) -> None: ...
    def replace_family(self, family: dict, previous: dict | None) -> bool: ...
    def put_code(self, code: str, family_id: str, expires_at: float) -> None: ...
    def get_code(self, code: str) -> dict | None: ...
    def delete_code(self, code: str) -> None: ...
    def add_event(self, family_id: str, event: dict) -> None: ...
    def list_events(self, family_id: str, limit: int = 100) -> list[dict]: ...
    def put_approval(self, family_id: str, approval: dict) -> None: ...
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
    def __init__(self, path: str):
        # check_same_thread=False + a lock: FastAPI may call us from several threads.
        self._db = sqlite3.connect(path, check_same_thread=False)
        self._lock = threading.Lock()
        with self._lock:
            self._db.executescript(
                """
                CREATE TABLE IF NOT EXISTS families (id TEXT PRIMARY KEY, data TEXT NOT NULL);
                CREATE TABLE IF NOT EXISTS codes (code TEXT PRIMARY KEY, family_id TEXT NOT NULL, expires_at REAL NOT NULL);
                CREATE TABLE IF NOT EXISTS events (family_id TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (family_id, id));
                CREATE TABLE IF NOT EXISTS approvals (family_id TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (family_id, id));
                CREATE TABLE IF NOT EXISTS questions (family_id TEXT, id TEXT, data TEXT NOT NULL, PRIMARY KEY (family_id, id));
                CREATE INDEX IF NOT EXISTS questions_sent_at ON questions (family_id, json_extract(data, '$.at'));
                """
            )

    def _one(self, sql: str, args: tuple) -> tuple | None:
        with self._lock:
            return self._db.execute(sql, args).fetchone()

    def _all(self, sql: str, args: tuple) -> list[tuple]:
        with self._lock:
            return self._db.execute(sql, args).fetchall()

    def _write(self, sql: str, args: tuple) -> int:
        with self._lock:
            cursor = self._db.execute(sql, args)
            self._db.commit()
            return cursor.rowcount

    def get_family(self, family_id):
        row = self._one("SELECT data FROM families WHERE id = ?", (family_id,))
        return json.loads(row[0]) if row else None

    def put_family(self, family):
        self._write("INSERT OR REPLACE INTO families (id, data) VALUES (?, ?)", (family["family_id"], json.dumps(family)))

    def replace_family(self, family, previous):
        data = json.dumps(family)
        if previous is None:
            return self._write("INSERT OR IGNORE INTO families VALUES (?, ?)", (family["family_id"], data)) == 1
        return self._write(
            "UPDATE families SET data = ? WHERE id = ? AND data = ?",
            (data, family["family_id"], json.dumps(previous)),
        ) == 1

    def put_code(self, code, family_id, expires_at):
        self._write("INSERT OR REPLACE INTO codes VALUES (?, ?, ?)", (code, family_id, expires_at))

    def get_code(self, code):
        row = self._one("SELECT family_id, expires_at FROM codes WHERE code = ?", (code,))
        return {"family_id": row[0], "expires_at": row[1]} if row else None

    def delete_code(self, code):
        self._write("DELETE FROM codes WHERE code = ?", (code,))

    def add_event(self, family_id, event):
        self._write("INSERT INTO events VALUES (?, ?, ?)", (family_id, event["id"], json.dumps(event)))

    def list_events(self, family_id, limit=100):
        rows = self._all("SELECT data FROM events WHERE family_id = ? ORDER BY id DESC LIMIT ?", (family_id, limit))
        return [json.loads(r[0]) for r in rows]

    def put_approval(self, family_id, approval):
        self._write("INSERT OR REPLACE INTO approvals VALUES (?, ?, ?)", (family_id, approval["id"], json.dumps(approval)))

    def get_approval(self, family_id, approval_id):
        row = self._one("SELECT data FROM approvals WHERE family_id = ? AND id = ?", (family_id, approval_id))
        return json.loads(row[0]) if row else None

    def list_approvals(self, family_id, limit=20):
        rows = self._all("SELECT data FROM approvals WHERE family_id = ? ORDER BY id DESC LIMIT ?", (family_id, limit))
        return [json.loads(r[0]) for r in rows]

    def add_question(self, family_id, question, *, since, limit):
        return self._write(
            """INSERT OR IGNORE INTO questions (family_id, id, data)
               SELECT ?, ?, ?
               WHERE (SELECT count(*) FROM questions WHERE family_id = ? AND json_extract(data, '$.at') > ?) < ?""",
            (family_id, question["id"], json.dumps(question), family_id, since, limit),
        ) == 1

    def get_question(self, family_id, question_id):
        row = self._one("SELECT data FROM questions WHERE family_id = ? AND id = ?", (family_id, question_id))
        return json.loads(row[0]) if row else None

    def list_questions(self, family_id, limit=30):
        rows = self._all("SELECT data FROM questions WHERE family_id = ? ORDER BY id DESC LIMIT ?", (family_id, limit))
        return [json.loads(row[0]) for row in rows]

    def reply_to_question(self, family_id, question):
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
    families  : partition key "family_id" (pairing codes are stored here too, as "code#123456")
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
        item = self._families.get_item(Key={"family_id": family_id}, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def put_family(self, family):
        self._families.put_item(Item={"family_id": family["family_id"], "data": json.dumps(family)})

    def replace_family(self, family, previous):
        from botocore.exceptions import ClientError

        condition = {"ConditionExpression": "attribute_not_exists(family_id)"}
        if previous is not None:
            condition = {
                "ConditionExpression": "#data = :previous",
                "ExpressionAttributeNames": {"#data": "data"},
                "ExpressionAttributeValues": {":previous": json.dumps(previous)},
            }
        try:
            self._families.put_item(
                Item={"family_id": family["family_id"], "data": json.dumps(family)}, **condition,
            )
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def put_code(self, code, family_id, expires_at):
        data = json.dumps({"family_id": family_id, "expires_at": expires_at})
        self._families.put_item(Item={"family_id": f"code#{code}", "data": data})

    def get_code(self, code):
        item = self._families.get_item(Key={"family_id": f"code#{code}"}, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def delete_code(self, code):
        self._families.delete_item(Key={"family_id": f"code#{code}"})

    def _newest(self, table, family_id, limit):
        from boto3.dynamodb.conditions import Key

        result = table.query(
            KeyConditionExpression=Key("family_id").eq(family_id),
            ScanIndexForward=False,
            Limit=limit,
            ConsistentRead=True,
        )
        return [json.loads(item["data"]) for item in result.get("Items", [])]

    def add_event(self, family_id, event):
        self._events.put_item(Item={"family_id": family_id, "id": event["id"], "data": json.dumps(event)})

    def list_events(self, family_id, limit=100):
        return self._newest(self._events, family_id, limit)

    def put_approval(self, family_id, approval):
        self._approvals.put_item(Item={"family_id": family_id, "id": approval["id"], "data": json.dumps(approval)})

    def get_approval(self, family_id, approval_id):
        item = self._approvals.get_item(Key={"family_id": family_id, "id": approval_id}, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def list_approvals(self, family_id, limit=20):
        return self._newest(self._approvals, family_id, limit)


    def _write_question(self, item, condition):
        from botocore.exceptions import ClientError

        try:
            self._questions.put_item(Item=item, ConditionExpression=condition)
        except ClientError as error:
            if error.response["Error"]["Code"] == "ConditionalCheckFailedException":
                return False
            raise
        return True

    def add_question(self, family_id, question, *, since, limit):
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
        key = {"family_id": self._question_prefix + family_id, "id": question_id}
        item = self._questions.get_item(Key=key, ConsistentRead=True).get("Item")
        return json.loads(item["data"]) if item else None

    def list_questions(self, family_id, limit=30):
        return self._newest(self._questions, self._question_prefix + family_id, limit)

    def reply_to_question(self, family_id, question):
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
    families = os.getenv("FAMILIES_TABLE")
    events = os.getenv("EVENTS_TABLE")
    approvals = os.getenv("APPROVALS_TABLE")
    questions = os.getenv("QUESTIONS_TABLE")
    on_lambda = bool(os.getenv("AWS_LAMBDA_FUNCTION_NAME"))
    has_aws = on_lambda or bool(os.getenv("AWS_ACCESS_KEY_ID"))
    if families and events and approvals and has_aws:
        return DynamoStorage(families, events, approvals, questions)
    return SQLiteStorage(os.getenv("NUDI_DB_PATH", str(_DEFAULT_DB)))
