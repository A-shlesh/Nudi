"""One small AI helper for the repository tools: tries Gemini, then Groq, and returns None when neither answers."""

from __future__ import annotations

import json
import os
import re
import sys

from shared import keys, providers

PROMPT_LIMIT = 16000
DEFAULT_ORDER = "gemini,groq"
_loaded = False


def order() -> list[str]:
    """The AI services that have a key, in the order to try them."""
    global _loaded
    if not _loaded:
        keys.load()
        _loaded = True
    if os.environ.get("TOOLS_AI", "").lower() == "off":
        return []
    names = os.environ.get("TOOLS_AI_ORDER", DEFAULT_ORDER).replace(" ", "").split(",")
    return [name for name in names if name in providers.CALLS and providers.is_ready(name)]


def is_configured() -> bool:
    """True if any AI key is set."""
    return bool(order())


def describe() -> str:
    """Which AI will be used, for messages to the developer."""
    names = order()
    return f"the AI model ({names[0]})" if names else "rules only (no AI key set up)"


def ask(system: str, prompt: str, max_tokens: int = 400, timeout: int = 20) -> str | None:
    """The first good reply from the AI services in order, or None if none answered."""
    for name in order():
        try:
            text = providers.CALLS[name](system, prompt[:PROMPT_LIMIT], max_tokens, timeout)
        # Any failure (network, key, quota) moves on to the next service, then to the offline rules.
        except Exception as error:
            print(f"AI skipped {name}: {reason(error)}.", file=sys.stderr)
            continue
        if text.strip():
            return text
    return None


def reason(error: Exception) -> str:
    """A short reason for a failed AI call ("HTTP 429"), never the error's full text."""
    code = getattr(error, "code", None)
    return f"HTTP {code}" if isinstance(code, int) else type(error).__name__


def ask_json(system: str, prompt: str, max_tokens: int = 400, timeout: int = 20) -> dict | None:
    """Like ask, but returns the JSON object in the reply, or None."""
    text = ask(system, prompt, max_tokens, timeout)
    match = re.search(r"\{.*\}", text or "", re.DOTALL)
    if not match:
        return None
    try:
        value = json.loads(match.group(0))
    except json.JSONDecodeError:
        return None
    return value if isinstance(value, dict) else None
