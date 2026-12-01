# Check that speech and Ask accept the selected language without calling external services.

import json

import httpx
import pytest

from app import config
from app.services import llm
from app.services.offline_text import TEXT


@pytest.mark.parametrize(
    "language,choice,voice_id",
    [
        ("kn", "female", "rtcmOPBIMycbYDKGYA35"),
        ("kn", "male", "rtcmOPBIMycbYDKGYA35"),
        ("hi", "female", "1qEiC6qsybMkmnNdVMbK"),
        ("hi", "male", "1qEiC6qsybMkmnNdVMbK"),
    ],
)
def test_speak_uses_one_voice_per_language_even_for_legacy_clients(client, monkeypatch, language, choice, voice_id):
    def fake_post(url, *, json, **kwargs):
        assert url.endswith(f"/{voice_id}")
        assert json == {"text": "Sample", "language_code": language, "model_id": "eleven_v4_turbo"}
        request = httpx.Request("POST", url)
        return httpx.Response(200, headers={"Content-Type": "audio/mpeg"}, content=b"fixture", request=request)

    monkeypatch.setattr(config, "USE_REAL_ELEVENLABS", True)
    monkeypatch.setattr(config, "ELEVENLABS_API_KEY", "test-key")
    monkeypatch.setattr(config, "ELEVENLABS_MODEL_ID", "english-only-model")
    monkeypatch.setattr(httpx, "post", fake_post)
    result = client.post("/speak", json={"text": "Sample", "language": language, "voice": choice})
    assert result.status_code == 200
    assert result.headers["content-type"] == "audio/mpeg"
    assert result.content == b"fixture"


def test_speak_keeps_the_existing_english_voice(client, monkeypatch):
    def fake_post(url, *, json, **kwargs):
        assert url.endswith("/existing-voice")
        assert json == {"text": "Sample", "model_id": "existing-model"}
        raise httpx.ConnectError("offline")

    monkeypatch.setattr(config, "USE_REAL_ELEVENLABS", True)
    monkeypatch.setattr(config, "ELEVENLABS_API_KEY", "test-key")
    monkeypatch.setattr(config, "ELEVENLABS_VOICE_ID", "existing-voice")
    monkeypatch.setattr(config, "ELEVENLABS_MODEL_ID", "existing-model")
    monkeypatch.setattr(httpx, "post", fake_post)
    assert client.post("/speak", json={"text": "Sample"}).status_code == 204


def test_transcribe_uses_scribe_with_the_selected_language(client, monkeypatch):
    def fake_post(url, *, files, data, **kwargs):
        assert url.endswith("/v1/speech-to-text")
        assert files["file"] == ("speech.webm", b"recording", "audio/webm")
        assert data["model_id"] == "scribe_v2"
        assert data["language_code"] == "kn"
        return httpx.Response(200, json={"text": "ಕಂಪನಿ ಪಾಲಿಸಿ ಎಲ್ಲಿ?"},
                              request=httpx.Request("POST", url))

    monkeypatch.setattr(config, "USE_REAL_ELEVENLABS", True)
    monkeypatch.setattr(httpx, "post", fake_post)
    result = client.post("/transcribe?language=kn", content=b"recording", headers={"content-type": "audio/webm"})
    assert result.json() == {"text": "ಕಂಪನಿ ಪಾಲಿಸಿ ಎಲ್ಲಿ?"}


def test_transcribe_without_elevenlabs_allows_browser_fallback(client):
    assert client.post("/transcribe", content=b"recording", headers={"content-type": "audio/webm"}).status_code == 204


@pytest.mark.parametrize("language,script_sample", [("kn", "ಕನ್ನಡ"), ("hi", "हिंदी")])
def test_native_speech_and_ask_fall_back_without_cloud(client, language, script_sample):
    assert client.post("/speak", json={"text": script_sample, "language": language}).status_code == 204
    result = client.post("/ask", json={
        "language": language, "question": "What is this page for?", "page": {"url": "https://example.com"},
    })
    assert result.json()["mode"] == "mock"
    assert result.json()["answer"] == TEXT[language]["not_sure"]


def test_ask_requests_the_selected_language_and_keeps_page_labels(client, monkeypatch):
    def fake_generate(system, prompt, **kwargs):
        assert "Answer in plain Kannada" in system
        assert "exactly as shown" in system
        assert kwargs["want_json"] is True
        assert '[new] link "Bangalore Region" (section: New/Existing RC Request Status)' in prompt
        assert '[amend] link "Bangalore Region" (section: Amendment Requests Status)' in prompt
        return json.dumps({
            "answer": "Amendment Requests Status ಅಡಿಯಲ್ಲಿ Bangalore Region ಆಯ್ಕೆ ಮಾಡಿ.",
            "element_id": "amend",
            "source": "Amendment Requests Status",
        }), "gemini"

    monkeypatch.setattr(llm, "generate", fake_generate)
    result = client.post("/ask", json={
        "language": "kn", "question": "Which link should I open?",
        "page": {"url": "https://example.com", "elements": [
            {"id": "new", "kind": "link", "label": "Bangalore Region", "section": "New/Existing RC Request Status"},
            {"id": "amend", "kind": "link", "label": "Bangalore Region", "section": "Amendment Requests Status"},
        ]},
    })
    assert result.json() == {
        "answer": "Amendment Requests Status ಅಡಿಯಲ್ಲಿ Bangalore Region ಆಯ್ಕೆ ಮಾಡಿ.",
        "mode": "gemini", "decided_by": "ai", "element_id": "amend", "source": "Amendment Requests Status", "clarify": None,
    }


def test_speak_rejects_an_arbitrary_voice_id(client):
    result = client.post("/speak", json={"text": "Sample", "language": "kn", "voice": "another-id"})
    assert result.status_code == 422


def test_ask_falls_back_when_the_response_uses_the_wrong_script(client, monkeypatch):
    monkeypatch.setattr(llm, "generate", lambda *args, **kwargs: ("An English answer", "gemini"))
    result = client.post("/ask", json={
        "language": "hi", "question": "What is this page for?", "page": {"url": "https://example.com"},
    })
    assert result.json()["mode"] == "mock"
    assert result.json()["answer"] == TEXT["hi"]["not_sure"]
