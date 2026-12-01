# Tests for page sections and "which element to highlight" in POST /ask (Stretch 1, C2 start).
# The Ahara e-services page has two "Bangalore Region" links in different sections.

import json

import pytest

from app import config
from app.services import llm

AHARA = {
    "url": "https://ahara.karnataka.gov.in/Home/EServices",
    "title": "e-Services",
    "text": "New/Existing RC Request Status Bangalore Region Other Region "
    "Amendment Requests Status Bangalore Region Other Region",
    "elements": [
        {"id": "e1", "kind": "link", "label": "Bangalore Region", "section": "New/Existing RC Request Status"},
        {"id": "e2", "kind": "link", "label": "Bangalore Region", "section": "Amendment Requests Status"},
    ],
}
QUESTION = "Which link should I open?"  # names no section or region, so the AI decides


@pytest.fixture
def ai(monkeypatch):
    """Turn on a fake AI that gives `reply` and remembers the prompts it got."""

    def turn_on(reply):
        prompts = []

        def fake(system, prompt, max_tokens, want_json):
            prompts.append(prompt)
            return reply

        monkeypatch.setitem(llm._PROVIDERS, "gemini", fake)
        monkeypatch.setattr(config, "ai_providers", lambda: ["gemini"])
        return prompts

    return turn_on


def ask(client, page=AHARA, question=QUESTION):
    response = client.post("/ask", json={"question": question, "page": page})
    assert response.status_code == 200
    return response.json()


def test_two_links_with_the_same_label_in_different_sections_validate(client):
    body = ask(client)
    assert body["mode"] == "mock"
    assert body["element_id"] is None and body["source"] is None


def test_old_snapshot_without_new_fields_still_works(client):
    old = {**AHARA, "elements": [{"id": "e1", "kind": "link", "label": "Bangalore Region"}]}
    assert ask(client, old)["mode"] == "mock"


def test_the_ai_sees_each_elements_section(client, ai):
    prompts = ai(json.dumps({"answer": "Click the first one.", "element_id": "e1", "source": None}))
    ask(client)
    assert '[e1] link "Bangalore Region" (section: New/Existing RC Request Status)' in prompts[0]
    assert '[e2] link "Bangalore Region" (section: Amendment Requests Status)' in prompts[0]


def test_ai_answer_returns_element_and_source(client, ai):
    ai(json.dumps({
        "answer": "Click Bangalore Region under New/Existing RC Request Status.",
        "element_id": "e1",
        "source": "New/Existing RC Request Status",
    }))
    body = ask(client)
    assert body == {
        "answer": "Click Bangalore Region under New/Existing RC Request Status.",
        "mode": "gemini",
        "decided_by": "ai",
        "element_id": "e1",
        "source": "New/Existing RC Request Status",
        "clarify": None,
    }


def test_element_id_in_brackets_is_accepted(client, ai):
    ai(json.dumps({"answer": "Click it.", "element_id": "[e2]", "source": None}))
    assert ask(client)["element_id"] == "e2"


def test_made_up_element_id_becomes_null(client, ai):
    ai(json.dumps({"answer": "Click it.", "element_id": "e99", "source": None}))
    assert ask(client)["element_id"] is None


def test_quote_not_on_the_page_becomes_null(client, ai):
    ai(json.dumps({"answer": "Click it.", "element_id": "e1", "source": "Apply for a new ration card here"}))
    body = ask(client)
    assert body["source"] is None
    assert body["element_id"] == "e1"


def test_json_without_an_answer_falls_back_to_offline(client, ai):
    ai(json.dumps({"element_id": "e1"}))
    body = ask(client)
    assert body["mode"] == "mock"
    assert body["element_id"] is None


def test_private_data_in_section_and_nearby_is_removed(client, ai):
    prompts = ai("ok")
    page = {**AHARA, "elements": [{
        "id": "e1", "kind": "link", "label": "Status",
        "section": "Card 4111 1111 1111 1111", "nearby": "Call 9876543210",
    }]}
    ask(client, page)
    assert "4111" not in prompts[0]


def test_section_too_long_is_rejected(client):
    page = {**AHARA, "elements": [{"id": "e1", "kind": "link", "label": "x", "section": "a" * 201}]}
    response = client.post("/ask", json={"question": QUESTION, "page": page})
    assert response.status_code == 422
