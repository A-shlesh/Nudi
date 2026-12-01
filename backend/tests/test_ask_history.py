# Tests for "Ask with context": POST /ask with her earlier questions on the same website.

import json

import pytest

from app import config
from app.services import llm

BILL_PAGE = {
    "url": "https://powergrid.example.com/bill",
    "title": "Pay Electricity Bill",
    "text": "Bill amount: ₹1,240. Total to pay: ₹1,339. Due: 28 Nov.",
    "elements": [{"id": "e1", "kind": "button", "label": "Pay now"}],
}
EARLIER = [{"question": "When is it due?", "answer": "It is due on 28 Nov."}]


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


def ask(client, question, history=None, page=BILL_PAGE):
    body = {"question": question, "page": page}
    if history is not None:
        body["history"] = history
    response = client.post("/ask", json=body)
    assert response.status_code == 200
    return response.json()


def test_old_requests_without_history_still_work(client):
    assert "28 Nov" in ask(client, "When is it due?")["answer"]


def test_empty_history_is_fine(client):
    assert "₹1,339" in ask(client, "How much do I pay?", history=[])["answer"]


def test_offline_a_follow_up_uses_the_earlier_question(client):
    assert "Sorry" in ask(client, "Can you say that again?")["answer"]
    assert "28 Nov" in ask(client, "Can you say that again?", history=EARLIER)["answer"]


def test_offline_a_clear_new_question_ignores_the_earlier_one(client):
    assert "₹1,339" in ask(client, "How much do I pay?", history=EARLIER)["answer"]


def test_the_ai_gets_the_history_before_the_new_question(client, ai):
    prompts = ai(json.dumps({"answer": "Click Pay now.", "element_id": "e1", "source": "Total to pay"}))
    body = ask(client, "Actually, where do I pay?", history=EARLIER)
    assert body["element_id"] == "e1"
    prompt = prompts[0]
    assert "Q: When is it due?" in prompt and "A: It is due on 28 Nov." in prompt
    assert prompt.index("Q: When is it due?") < prompt.index("Question: Actually, where do I pay?")


def test_no_history_means_no_history_in_the_prompt(client, ai):
    prompts = ai(json.dumps({"answer": "It is ₹1,339.", "element_id": None, "source": None}))
    ask(client, "How much?")
    assert "earlier questions" not in prompts[0]


def test_private_data_in_the_history_never_reaches_the_ai(client, ai):
    prompts = ai(json.dumps({"answer": "Fine.", "element_id": None, "source": None}))
    history = [{"question": "Is card 4111 1111 1111 1111 safe here?", "answer": "Never share it."}]
    ask(client, "And now?", history=history)
    assert "4111" not in prompts[0]


def test_a_very_long_earlier_answer_is_shortened_not_refused(client, ai):
    prompts = ai(json.dumps({"answer": "Fine.", "element_id": None, "source": None}))
    history = [{"question": "Q" * 400, "answer": "A" * 1500}]
    ask(client, "And now?", history=history)
    assert "A" * 1000 in prompts[0] and "A" * 1001 not in prompts[0]
    assert "Q" * 301 not in prompts[0]


def test_a_long_plain_text_ai_answer_is_shortened(client, ai):
    ai("word " * 300)
    assert len(ask(client, "Tell me about this page")["answer"]) <= 600


def test_more_than_five_earlier_questions_are_refused(client):
    body = {"question": "Hi", "page": BILL_PAGE, "history": EARLIER * 6}
    assert client.post("/ask", json=body).status_code == 422
