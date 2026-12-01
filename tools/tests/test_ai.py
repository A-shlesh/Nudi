"""The shared AI helper: Gemini then Groq, keys from an env file, and a clean fallback when nothing answers."""

import io
import json

from shared import ai, keys, providers


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *args):
        return False


def fake_urlopen(replies, seen):
    def urlopen(request, timeout):
        seen.append(request.full_url)
        reply = replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return FakeResponse(json.dumps(reply).encode())

    return urlopen


GEMINI_REPLY = {"candidates": [{"content": {"parts": [{"text": '{"ok": "gemini"}'}]}}]}
GROQ_REPLY = {"choices": [{"message": {"content": '{"ok": "groq"}'}}]}


def test_no_keys_means_rules_only():
    assert ai.order() == []
    assert ai.ask("system", "prompt") is None
    assert ai.describe() == "rules only (no AI key set up)"


def test_gemini_answers_first(monkeypatch):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    seen = []
    monkeypatch.setattr(providers.urllib.request, "urlopen", fake_urlopen([GEMINI_REPLY], seen))
    assert ai.ask_json("system", "prompt") == {"ok": "gemini"}
    assert "generativelanguage.googleapis.com" in seen[0]


def test_groq_is_used_when_gemini_fails(monkeypatch, capsys):
    monkeypatch.setenv("GEMINI_API_KEY", "test-key")
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    seen = []
    monkeypatch.setattr(providers.urllib.request, "urlopen", fake_urlopen([TimeoutError(), GROQ_REPLY], seen))
    assert ai.ask_json("system", "prompt") == {"ok": "groq"}
    assert "api.groq.com" in seen[1]
    assert "AI skipped gemini: TimeoutError." in capsys.readouterr().err


def test_all_failing_falls_back_to_none(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    monkeypatch.setattr(providers.urllib.request, "urlopen", fake_urlopen([OSError()], []))
    assert ai.ask("system", "prompt") is None


def test_tools_ai_off_turns_the_model_off(monkeypatch):
    monkeypatch.setenv("GROQ_API_KEY", "test-key")
    monkeypatch.setenv("TOOLS_AI", "off")
    assert ai.is_configured() is False


def test_env_file_supplies_only_known_names(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text("GROQ_API_KEY='from-file'  # comment\nDATABASE_PASSWORD=nope\nGEMINI_API_KEY=your-gemini-key-here\n")
    monkeypatch.setenv("TOOLS_ENV_FILE", str(env))
    monkeypatch.delenv("DATABASE_PASSWORD", raising=False)
    keys.load()
    assert ai.os.environ["GROQ_API_KEY"] == "from-file"
    assert "DATABASE_PASSWORD" not in ai.os.environ
    assert "GEMINI_API_KEY" not in ai.os.environ


def test_environment_wins_over_env_file(tmp_path, monkeypatch):
    env = tmp_path / ".env"
    env.write_text("GROQ_API_KEY=from-file\n")
    monkeypatch.setenv("TOOLS_ENV_FILE", str(env))
    monkeypatch.setenv("GROQ_API_KEY", "from-secret")
    keys.load()
    assert ai.os.environ["GROQ_API_KEY"] == "from-secret"
