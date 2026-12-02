"""Loads the AI settings the tools use from a local env file, so developers can reuse the keys they already have."""

from __future__ import annotations

import os
from pathlib import Path

NAMES = {"TOOLS_AI", "TOOLS_AI_ORDER", "GEMINI_API_KEY", "GEMINI_MODEL", "GROQ_API_KEY", "GROQ_MODEL"}
DEFAULT_FILES = (".env", "backend/.env")


def parse(text: str) -> dict[str, str]:
    """The AI settings from an env file's text (other names are ignored)."""
    values = {}
    for line in text.splitlines():
        name, sep, value = line.strip().partition("=")
        if sep and name.strip() in NAMES:
            values[name.strip()] = value.split(" #", 1)[0].strip().strip("'\"")
    return values


def load(root: Path = Path(".")) -> None:
    # Values already in the environment (GitHub Secrets, a shell export) always win.
    """Loads AI keys from .env or backend/.env (or TOOLS_ENV_FILE) without overriding real environment values."""
    chosen = os.environ.get("TOOLS_ENV_FILE")
    files = [Path(chosen)] if chosen else [root / name for name in DEFAULT_FILES]
    for path in files:
        if path.is_file():
            for name, value in parse(path.read_text(encoding="utf-8", errors="replace")).items():
                # The "your-...-here" placeholders from .env.example count as no key, as in Nudi's backend.
                if value and not value.startswith("your-"):
                    os.environ.setdefault(name, value)
