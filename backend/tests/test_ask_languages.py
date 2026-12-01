# Tests for Ask in English, Kannada and Hindi: offline answers and clarifying questions.

import json
import re
from pathlib import Path

import pytest

from app.services import llm
from app.services.offline_text import TEXT

BILL_PAGE = {
    "url": "https://powergrid.example.com/bill",
    "title": "Pay Electricity Bill",
    "text": "Bill amount: ₹1,240. Total to pay: ₹1,339. Due: 28 Nov.",
    "elements": [],
}
SCAM_PAGE = {**BILL_PAGE, "text": "Your account will be blocked. Update KYC now."}
AHARA = json.loads((Path(__file__).parents[2] / "docs/samples/ahara-snapshot.json").read_text(encoding="utf-8"))
SCRIPT = {"en": re.compile(r"[a-z]"), "kn": re.compile(r"[ಅ-ಹ]"), "hi": re.compile(r"[ऄ-ह]")}


def ask(client, question, language, page=BILL_PAGE, history=()):
    body = {"question": question, "page": page, "language": language, "history": list(history)}
    response = client.post("/ask", json=body)
    assert response.status_code == 200
    return response.json()


def test_every_language_has_the_same_sentences():
    assert TEXT["kn"].keys() == TEXT["en"].keys() == TEXT["hi"].keys()


@pytest.mark.parametrize("language,question", [
    ("en", "How much do I pay?"),
    ("kn", "ಎಷ್ಟು ಕಟ್ಟಬೇಕು?"),
    ("hi", "कितना देना है?"),
])
def test_offline_amount_in_each_language(client, language, question):
    body = ask(client, question, language)
    assert body["mode"] == "mock"
    assert body["answer"] == TEXT[language]["total"].format(amount="₹1,339")


@pytest.mark.parametrize("language,question", [
    ("en", "When is it due?"),
    ("kn", "ಕೊನೆಯ ದಿನಾಂಕ ಯಾವಾಗ?"),
    ("hi", "आखिरी तारीख कब है?"),
])
def test_offline_due_date_in_each_language(client, language, question):
    assert ask(client, question, language)["answer"] == TEXT[language]["due"].format(date="28 Nov")


@pytest.mark.parametrize("language,question", [
    ("en", "Should I tell them my OTP?"),
    ("kn", "ಅವರಿಗೆ ನನ್ನ ಒಟಿಪಿ ಹೇಳಲೇ?"),
    ("hi", "क्या मैं उन्हें ओटीपी बताऊँ?"),
])
def test_offline_otp_warning_in_each_language(client, language, question):
    assert ask(client, question, language)["answer"] == TEXT[language]["otp"]


@pytest.mark.parametrize("language,question", [
    ("en", "When is the payment due?"),
    ("kn", "ಪಾವತಿಸಲು ಕೊನೆಯ ದಿನ ಯಾವುದು?"),
    ("hi", "भुगतान की आख़िरी तारीख़ क्या है?"),
])
def test_due_date_questions_that_mention_paying_get_the_date(client, language, question):
    assert ask(client, question, language)["answer"] == TEXT[language]["due"].format(date="28 Nov")


@pytest.mark.parametrize("language,question", [
    ("kn", "ನಾನು ಎಷ್ಟು ಪಾವತಿಸಬೇಕು?"),
    ("hi", "मुझे कितने पैसे देने हैं?"),
])
def test_the_side_panel_amount_chips_get_the_amount(client, language, question):
    assert ask(client, question, language)["answer"] == TEXT[language]["total"].format(amount="₹1,339")


def test_pin_inside_another_word_is_not_a_secret(client):
    assert "₹1,339" in ask(client, "What is the total in my shopping cart?", "en")["answer"]
    assert ask(client, "Should I share my PINs?", "en")["answer"] == TEXT["en"]["otp"]


@pytest.mark.parametrize("language,question", [
    ("en", "Is this page safe?"),
    ("kn", "ಈ ಪುಟ ಸುರಕ್ಷಿತವೇ?"),
    ("hi", "क्या यह पेज सुरक्षित है?"),
])
def test_offline_scam_warning_in_each_language(client, language, question):
    answer = ask(client, question, language, SCAM_PAGE)["answer"]
    assert answer.startswith(TEXT[language]["danger"].split("{")[0])
    assert SCRIPT[language].search(answer)


@pytest.mark.parametrize("language", ["en", "kn", "hi"])
def test_offline_not_sure_in_each_language(client, language):
    assert ask(client, "What is the weather?", language)["answer"] == TEXT[language]["not_sure"]


def test_an_english_question_gets_a_kannada_answer_when_kannada_is_chosen(client):
    assert ask(client, "How much do I pay?", "kn")["answer"] == TEXT["kn"]["total"].format(amount="₹1,339")


def test_a_follow_up_uses_the_earlier_question_in_hindi(client):
    history = [{"question": "आखिरी तारीख कब है?", "answer": "आखिरी तारीख 28 Nov है।"}]
    assert "28 Nov" in ask(client, "फिर से बताइए", "hi", history=history)["answer"]


def test_the_ai_answering_in_the_wrong_script_falls_back_to_kannada(client, monkeypatch):
    monkeypatch.setattr(llm, "generate", lambda *args, **kwargs: ("The total is ₹1,339.", "gemini"))
    body = ask(client, "ಎಷ್ಟು ಕಟ್ಟಬೇಕು?", "kn")
    assert body["mode"] == "mock" and SCRIPT["kn"].search(body["answer"])


def test_kannada_question_with_no_request_type_asks_back(client):
    body = ask(client, "ನನ್ನ ಅರ್ಜಿಯ ಸ್ಥಿತಿ ಎಲ್ಲಿ ನೋಡಬೇಕು?", "kn", AHARA)
    assert body["element_id"] is None
    assert [c["label"] for c in body["clarify"]["choices"]] == ["New/Existing RC Request Status", "Amendment Requests Status"]
    assert SCRIPT["kn"].search(body["clarify"]["question"])


def test_hindi_question_with_section_and_region_points_with_page_labels(client):
    body = ask(client, "मैसूर में नए राशन कार्ड की स्थिति कहाँ देखूँ?", "hi", AHARA)
    assert body["element_id"] == "n40"
    assert '"Mysore Region"' in body["answer"] and '"New/Existing RC Request Status"' in body["answer"]
    assert SCRIPT["hi"].search(body["answer"])


def test_kannada_correction_follow_up_asks_which_region_in_amendment(client):
    history = [{"question": "ಹೊಸ ಪಡಿತರ ಚೀಟಿ ಸ್ಥಿತಿ", "answer": "ನಿಮ್ಮದು ಯಾವುದು?"}]
    body = ask(client, "ಇಲ್ಲ, ನಾನು ತಿದ್ದುಪಡಿ ಅರ್ಜಿ ಹಾಕಿದ್ದೆ", "kn", AHARA, history)
    assert [c["element_id"] for c in body["clarify"]["choices"]] == ["n43", "n44", "n45"]


@pytest.mark.parametrize("loses_section", [False, True])
def test_search_translation_and_localized_answer_keep_the_page_target(client, monkeypatch, loses_section):
    question = "ಕಂಪನಿ ಪಾಲಿಸಿ ಎಲ್ಲಿ?"
    english = "Where are the company policies?"
    translated = "Introduction ಅಡಿಯಲ್ಲಿ Company Policies ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ."
    if loses_section:
        translated = translated.replace("Introduction", "ಪರಿಚಯ")
    page = {**BILL_PAGE, "elements": [
        {"id": "n173", "kind": "link", "label": "Company Policies", "section": "Introduction"},
    ]}
    replies = iter([
        (english, "gemini"),
        (json.dumps({"answer": 'Click "Company Policies" under "Introduction".',
                     "element_id": "n173", "source": "Company Policies"}), "gemini"),
        (translated, "gemini"),
    ])
    calls = []

    def generate(system, prompt, **kwargs):
        calls.append(prompt)
        return next(replies)

    monkeypatch.setattr(llm, "generate", generate)
    search = client.post("/ask/search-question", json={"question": question})
    assert search.json() == {"text": english}
    result = client.post("/ask", json={
        "question": question, "english_question": english, "page": page, "language": "kn",
    }).json()
    assert english in calls[1] and question in calls[1]
    assert "Introduction" in result["answer"] and "Company Policies" in result["answer"]
    assert SCRIPT["kn"].search(result["answer"])
    assert result["element_id"] == "n173"
    assert result["source"] == "Company Policies"
