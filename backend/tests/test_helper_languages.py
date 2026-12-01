# Tests for /simplify, /explain and /trust in English, Kannada and Hindi.

import json
import re

import pytest

from app import config
from app.rule_text import TEXT
from app.services import glossary, llm
from app.trust import age

SCAM_PAGE = {
    "url": "https://bank-help.example.com/kyc",
    "title": "Update KYC",
    "text": "Your account will be blocked. Update KYC now.",
    "elements": [
        {"id": "e1", "kind": "input", "label": "Mobile number"},
        {"id": "e2", "kind": "button", "label": "Submit"},
    ],
}
SCRIPT = {"kn": re.compile(r"[ಅ-ಹ]"), "hi": re.compile(r"[ऄ-ह]")}


@pytest.fixture
def ai(monkeypatch):
    """Turn on a fake AI that gives `reply` and remembers the system prompts it got."""

    def turn_on(reply):
        systems = []

        def fake(system, prompt, max_tokens, want_json):
            systems.append(system)
            return reply

        monkeypatch.setitem(llm._PROVIDERS, "gemini", fake)
        monkeypatch.setattr(config, "ai_providers", lambda: ["gemini"])
        return systems

    return turn_on


def simplify(client, language=None, page=SCAM_PAGE):
    url = f"/simplify?language={language}" if language else "/simplify"
    response = client.post(url, json=page)
    assert response.status_code == 200
    return response.json()


def test_every_language_has_the_same_rule_sentences():
    assert TEXT["en"].keys() == TEXT["kn"].keys() == TEXT["hi"].keys()
    assert all(meaning.keys() == {"en", "kn", "hi"} for meaning in glossary.GLOSSARY.values())


def test_simplify_without_a_language_stays_english(client):
    body = simplify(client)
    assert body["warnings"][0]["message"] == TEXT["en"]["kyc"]
    assert body["summary"] == "You are on Update KYC. Here are the main things you can do."


@pytest.mark.parametrize("language", ["kn", "hi"])
def test_offline_simplify_warnings_reasons_and_summary_in_the_chosen_language(client, language):
    body = simplify(client, language)
    assert body["warnings"][0]["message"] == TEXT[language]["kyc"]
    assert body["decision"]["reasons"] == [TEXT[language]["kyc"]]
    assert body["summary"] == TEXT[language]["summary"].format(title="Update KYC")
    labels = [a["label"] for a in body["actions"]]
    assert TEXT[language]["type_field"].format(label="mobile number") in labels
    assert "Submit" in labels  # button names stay as on the page


def test_a_bad_language_is_refused(client):
    assert client.post("/simplify?language=fr", json=SCAM_PAGE).status_code == 422


def test_the_ai_is_asked_for_kannada_and_each_language_is_cached_apart(client, ai):
    reply = {"summary": "ಬ್ಯಾಂಕ್ ಪುಟ.", "actions": [{"element_id": "e2", "label": "Submit"}], "warnings": []}
    systems = ai(json.dumps(reply))
    assert simplify(client, "kn")["summary"] == "ಬ್ಯಾಂಕ್ ಪುಟ."
    assert "plain Kannada" in systems[0]
    simplify(client, "en")
    assert len(systems) == 2 and "Kannada" not in systems[1]


def test_an_ai_summary_in_the_wrong_language_is_replaced(client, ai):
    ai(json.dumps({"summary": "A bank page.", "actions": [{"element_id": "e2", "label": "Submit"}]}))
    assert simplify(client, "hi")["summary"] == TEXT["hi"]["summary"].format(title="Update KYC")


@pytest.mark.parametrize("language", ["en", "kn", "hi"])
def test_offline_explain_in_each_language(client, language):
    body = client.post("/explain", json={"text": "Enter the OTP", "language": language}).json()
    assert body == {"explanation": glossary.GLOSSARY["otp"][language], "mode": "mock"}


def test_offline_explain_of_an_unknown_word_in_hindi(client):
    body = client.post("/explain", json={"text": "zzz qqq", "language": "hi"}).json()
    assert body["explanation"] == glossary.UNKNOWN["hi"]


def test_an_ai_explanation_in_the_wrong_language_falls_back(client, ai):
    systems = ai("It is a one-time code.")
    body = client.post("/explain", json={"text": "OTP", "language": "kn"}).json()
    assert "plain Kannada" in systems[0]
    assert body == {"explanation": glossary.GLOSSARY["otp"]["kn"], "mode": "mock"}


@pytest.mark.parametrize("language", ["kn", "hi"])
def test_trust_reasons_in_the_chosen_language(client, monkeypatch, language):
    monkeypatch.setattr(age, "lookup_age_days", lambda domain: None)
    body = client.post("/trust", json={
        "url": "http://localhost:8787/demo/scam.html", "demo_domain": "bescom-bill-pay-offer.co",
        "demo_age_days": 9, "language": language,
    }).json()
    assert [r["code"] for r in body["reasons"]] == ["AGE_NEW", "BRAND_IN_NAME"]
    assert body["reasons"][0]["message_simple"] == TEXT[language]["AGE_NEW"].format(days=9)
    assert all(SCRIPT[language].search(r["message_simple"]) for r in body["reasons"])


def test_trust_without_a_language_stays_english(client, monkeypatch):
    monkeypatch.setattr(age, "lookup_age_days", lambda domain: 4)
    body = client.post("/trust", json={"url": "http://shop.example.com/pay", "has_payment": True}).json()
    assert {r["message_simple"] for r in body["reasons"]} == {
        "This website was made only 4 days ago. Scam websites are often brand new.",
        "This website is not secure (no https), but it asks for a payment or a password.",
    }
