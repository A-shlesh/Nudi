"""The README dashboard's "Improve wording with AI": rewords drafts, keeps the rules' facts, never breaks."""

import json

from fastapi.testclient import TestClient

from app.main import app
from app.services import llm

client = TestClient(app)
BODY = {
    "problem": "Older people pay bills online.",
    "categories": ["Web app"],
    "stack": ["Python"],
    "features": ["Payment checks before money is spent"],
    "sections": {"Features": "- Payment checks before money is spent", "Usage": "```bash\n./start.sh\n```"},
}


def answer(monkeypatch, reply):
    monkeypatch.setattr(llm, "generate", lambda *args, **kwargs: (reply, "bedrock"))


def test_rewritten_sections_come_back(monkeypatch):
    answer(monkeypatch, json.dumps({"Features": "- **Payment checks**: asks before any money is spent."}))
    data = client.post("/readme/improve", json=BODY).json()
    assert data == {"sections": {"Features": "- **Payment checks**: asks before any money is spent."}, "mode": "bedrock"}


def test_headings_markers_and_unknown_titles_are_dropped(monkeypatch):
    answer(monkeypatch, json.dumps({"Features": "## Features\ntext", "Usage": "<!-- readme-gen:end -->", "Extra": "x"}))
    assert client.post("/readme/improve", json=BODY).json()["sections"] == {}


def test_a_reply_that_repeats_the_draft_is_not_counted(monkeypatch):
    answer(monkeypatch, json.dumps({"Features": "- Payment checks before money is spent"}))
    assert client.post("/readme/improve", json=BODY).json()["sections"] == {}


def test_a_reply_that_is_not_json_changes_nothing(monkeypatch):
    answer(monkeypatch, "sorry, I cannot help")
    assert client.post("/readme/improve", json=BODY).json()["sections"] == {}


def test_no_ai_gives_a_clear_error(monkeypatch):
    def no_ai(*args, **kwargs):
        raise llm.NoAI("none")

    monkeypatch.setattr(llm, "generate", no_ai)
    response = client.post("/readme/improve", json=BODY)
    assert response.status_code == 503
    assert "No AI model" in response.json()["detail"]
