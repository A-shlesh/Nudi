# Tests for clarifying questions (C3) on the real Ahara e-services page snapshot.

import json
from pathlib import Path

import pytest

from app import config
from app.services import llm

AHARA = json.loads((Path(__file__).parents[2] / "docs/samples/ahara-snapshot.json").read_text(encoding="utf-8"))
LABELS = {e["id"]: e["label"] for e in AHARA["elements"]}


def ask(client, question, history=(), language="en"):
    body = {"question": question, "page": AHARA, "language": language, "history": list(history)}
    response = client.post("/ask", json=body)
    assert response.status_code == 200
    return response.json()


def choices(body):
    return [(c["label"], c["element_id"]) for c in body["clarify"]["choices"]]


def asked_back(body):
    return body["clarify"] is not None and body["element_id"] is None and body["source"] is None


def test_where_do_i_check_my_request_asks_before_pointing(client):
    body = ask(client, "Where do I check my request?")
    assert asked_back(body)
    assert choices(body) == [("New/Existing RC Request Status", "n38"), ("Amendment Requests Status", "n42")]
    assert "New/Existing RC Request Status" in body["answer"]


def test_new_ration_card_status_asks_which_region_in_the_right_section(client):
    body = ask(client, "new ration card status")
    assert asked_back(body)
    assert choices(body) == [("Bangalore Region", "n39"), ("Mysore Region", "n40"), ("Kalaburagi Region", "n41")]


def test_a_correction_follow_up_moves_to_the_amendment_section(client):
    history = [{"question": "new ration card status", "answer": "Which one is yours?"}]
    body = ask(client, "Actually, I requested a correction", history)
    assert asked_back(body)
    assert [element_id for _, element_id in choices(body)] == ["n43", "n44", "n45"]


def test_tapping_a_choice_points_at_one_link_with_a_quote(client):
    history = [
        {"question": "Where do I check my request?", "answer": "Which of these do you mean?"},
        {"question": "Amendment Requests Status", "answer": "Which one is yours?"},
    ]
    body = ask(client, "Mysore Region", history)
    assert body["element_id"] == "n44" and body["clarify"] is None
    assert body["source"] == "Amendment Requests Status"
    assert "Mysore Region" in body["answer"]


def test_section_and_region_in_one_question_points_straight_away(client):
    body = ask(client, "Where do I check my new ration card status in Mysuru?")
    assert body["element_id"] == "n40" and body["source"] == "New/Existing RC Request Status"


def test_choice_labels_are_exactly_as_on_the_page(client):
    for label, element_id in choices(ask(client, "Where do I check my request?")):
        assert LABELS[element_id] == label


def test_an_unrelated_question_is_not_pulled_into_an_earlier_one(client):
    history = [{"question": "new ration card status", "answer": "Which one is yours?"}]
    body = ask(client, "Is this page safe?", history)
    assert body["clarify"] is None and body["element_id"] is None


def test_an_otp_question_gets_the_warning_not_a_region_question(client):
    body = ask(client, "Someone on the phone wants my OTP for my ration card status")
    assert body["clarify"] is None and "Never share" in body["answer"]


def test_one_common_word_is_left_to_the_ai(client):
    assert ask(client, "What is the status of my Aadhaar update?")["clarify"] is None


def test_one_word_found_in_only_one_heading_is_enough(client):
    assert [e for _, e in choices(ask(client, "Where is my DBT money?"))] == ["n47", "n48", "n49"]


def test_an_old_region_does_not_answer_without_asking(client):
    history = [
        {"question": "DBT status in Bangalore", "answer": "Click Bangalore Region."},
        {"question": "How much do I pay?", "answer": "I cannot see any amount."},
        {"question": "When is it due?", "answer": "I cannot find a due date."},
    ]
    assert asked_back(ask(client, "new ration card status", history))


def test_a_region_alone_with_no_section_is_left_to_the_ai(client):
    assert ask(client, "Bangalore Region")["clarify"] is None


def test_other_word_forms_are_understood(client):
    body = ask(client, "I asked for corrections, where is the status?")
    assert [e for _, e in choices(body)] == ["n43", "n44", "n45"]


def test_news_is_not_read_as_new(client):
    assert ask(client, "Where is the news about status?")["clarify"] is None


def twin_page(menu_first):
    def link(id, label, section):
        return {"id": id, "kind": "link", "label": label, "section": section}

    menu = [link("m1", "Request Status", "Menu")] if menu_first else []
    return {"url": "https://example.gov.in", "title": "Status", "text": "Request Status", "elements": menu + [
        link("h1", "Request Status", "e-Status"),
        link("a", "North Region", "e-Status › Request Status"),
        link("b", "South Region", "e-Status › Request Status"),
        link("h2", "Request Status", "Archive"),
        link("c", "North Region", "Archive › Request Status"),
        link("d", "South Region", "Archive › Request Status"),
    ]}


def test_two_sections_with_the_same_heading_get_different_buttons(client):
    body = client.post("/ask", json={"question": "Where is my request status?", "page": twin_page(False)}).json()
    assert choices(body) == [("e-Status › Request Status", "h1"), ("Archive › Request Status", "h2")]


def test_a_menu_link_with_the_heading_words_is_not_chosen(client):
    body = client.post("/ask", json={"question": "Where is my request status?", "page": twin_page(True)}).json()
    assert [e for _, e in choices(body)] == ["h1", "h2"]


def test_kannada_question_back_keeps_page_labels(client):
    body = ask(client, "Where do I check my request?", language="kn")
    assert "ಯಾವುದು" in body["clarify"]["question"]
    assert choices(body)[1] == ("Amendment Requests Status", "n42")


def test_the_rules_ask_back_without_calling_the_ai(client, monkeypatch):
    called = []
    monkeypatch.setitem(llm._PROVIDERS, "gemini", lambda *args, **kwargs: called.append(1))
    monkeypatch.setattr(config, "ai_providers", lambda: ["gemini"])
    assert asked_back(ask(client, "Where do I check my request?"))
    assert not called


@pytest.mark.parametrize("question", ["Where do I check my request?", "new ration card status", "Where is my DBT money?"])
def test_never_more_than_four_choices(client, question):
    assert 2 <= len(ask(client, question)["clarify"]["choices"]) <= 4
