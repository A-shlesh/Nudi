"""Puts the tool folders on the import path and makes sure no test ever reaches a real AI model."""

import sys
from pathlib import Path

import pytest

TOOLS = Path(__file__).resolve().parents[1]
for folder in (TOOLS, TOOLS / "commit-hook", TOOLS / "readme-gen"):
    sys.path.insert(0, str(folder))


@pytest.fixture(autouse=True)
def offline(monkeypatch):
    for key in ("BEDROCK_MODEL_ID", "AWS_ACCESS_KEY_ID", "AWS_BEARER_TOKEN_BEDROCK", "AWS_PROFILE"):
        monkeypatch.delenv(key, raising=False)
