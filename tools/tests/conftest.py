"""Puts the tool folders on the import path and makes sure no test ever reaches a real AI model."""

import sys
from pathlib import Path

import pytest

TOOLS = Path(__file__).resolve().parents[1]
for folder in (TOOLS, TOOLS / "commit-hook", TOOLS / "readme-gen"):
    sys.path.insert(0, str(folder))


@pytest.fixture(autouse=True)
def offline(monkeypatch, tmp_path):
    for key in ("GEMINI_API_KEY", "GROQ_API_KEY", "TOOLS_AI", "TOOLS_AI_ORDER"):
        monkeypatch.delenv(key, raising=False)
    # Never read a real env file (with real keys) during tests.
    monkeypatch.setenv("TOOLS_ENV_FILE", str(tmp_path / "no-such.env"))
    monkeypatch.setattr("shared.ai._loaded", False)
