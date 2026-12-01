# Tests for "How Nudi decided" (C7): every answer, warning and decision says where it came from.

import json
from pathlib import Path

import pytest

from app import config
from app.schemas import Decision, PageWarning
from app.services import llm

BILL_PAGE = {
    "url": "https://powergrid.example.com/bill",
    "title": "Pay Electricity Bill",
    "text": "Total to pay: ₹1,339. Your account will be blocked. Update KYC now.",
    "elements": [{"id": "e1", "kind": "button", "label": "Pay now"}],
}
AHARA = json.loads((Path(__file__).parents[2] / "docs/samples/ahara-snapshot.json").read_text(encoding="utf-8"))


@pytest.fixture
def ai(monkeypatch):
    """Turn on a fake AI that always gives `reply`."""

    def turn_on(reply):
        monkeypatch.setitem(llm._PROVIDERS, "gemini", lambda *args, **kwargs: reply)
        monkeypatch.setattr(config, "ai_providers", lambda: ["gemini"])

    return turn_on


def ask(client, question, page=BILL_PAGE):
    return client.post("/ask", json={"question": question, "page": page}).json()


def test_offline_answer_is_decided_by_rules(client):
    assert ask(client, "How much do I pay?")["decided_by"] == "rules"


def test_clarifying_question_is_decided_by_rules(client):
    assert ask(client, "Where do I check my request?", AHARA)["decided_by"] == "rules"


def test_ai_answer_is_decided_by_ai(client, ai):
    ai(json.dumps({"answer": "Click Pay now.", "element_id": "e1", "source": "Total to pay"}))
    assert ask(client, "Where do I pay?")["decided_by"] == "ai"


def test_ai_plain_text_answer_is_decided_by_ai(client, ai):
    ai("It is ₹1,339.")
    assert ask(client, "How much?")["decided_by"] == "ai"


def test_a_broken_ai_answer_falls_back_to_rules(client, ai):
    ai(json.dumps({"element_id": "e1"}))
    assert ask(client, "How much do I pay?")["decided_by"] == "rules"


def test_page_warnings_and_decision_say_rules(client):
    body = client.post("/simplify", json=BILL_PAGE).json()
    assert body["warnings"] and all(w["source"] == "rules" for w in body["warnings"])
    assert body["decision"]["source"] == "rules"


def test_family_is_a_valid_source_and_rules_keeps_its_spelling():
    assert PageWarning(level="info", message="Your family checked this page.", source="family").source == "family"
    assert Decision(action="block", reasons=["Family said no."], source="family").source == "family"
    assert Decision().source == "rules"
