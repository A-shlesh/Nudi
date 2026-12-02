"""The AI services the tools can call: Google Gemini and Groq. Each takes a prompt and returns text."""

from __future__ import annotations

import json
import os
import urllib.request

GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_MODELS = {"gemini": "gemini-3.5-flash-lite", "groq": "qwen/qwen3.8-27b"}


def post_json(url: str, headers: dict, body: dict, timeout: int) -> dict:
    """POST JSON and return the JSON reply (standard library only, so the tools need no install)."""
    request = urllib.request.Request(
        url, data=json.dumps(body).encode("utf-8"), headers={"Content-Type": "application/json", "User-Agent": "repo-tools/1.0", **headers}
    )
    with urllib.request.urlopen(request, timeout=timeout) as response:
        return json.loads(response.read().decode("utf-8"))


def gemini(system: str, prompt: str, max_tokens: int, timeout: int) -> str:
    """Asks Gemini and returns its text."""
    model = os.environ.get("GEMINI_MODEL") or DEFAULT_MODELS["gemini"]
    reply = post_json(
        GEMINI_URL.format(model=model),
        {"x-goog-api-key": os.environ["GEMINI_API_KEY"]},
        {
            "systemInstruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": [{"text": prompt}]}],
            "generationConfig": {"maxOutputTokens": max_tokens, "temperature": 0.2, "responseMimeType": "application/json"},
        },
        timeout,
    )
    return "".join(part.get("text", "") for part in reply["candidates"][0]["content"]["parts"])


def groq(system: str, prompt: str, max_tokens: int, timeout: int) -> str:
    """Asks Groq and returns its text."""
    reply = post_json(
        GROQ_URL,
        {"Authorization": f"Bearer {os.environ['GROQ_API_KEY']}"},
        {
            "model": os.environ.get("GROQ_MODEL") or DEFAULT_MODELS["groq"],
            "messages": [{"role": "system", "content": system}, {"role": "user", "content": prompt}],
            "max_completion_tokens": max_tokens,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
        },
        timeout,
    )
    return reply["choices"][0]["message"]["content"] or ""


CALLS = {"gemini": gemini, "groq": groq}
KEYS = {"gemini": "GEMINI_API_KEY", "groq": "GROQ_API_KEY"}


def is_ready(name: str) -> bool:
    """True if this AI's key is set."""
    return bool(os.environ.get(KEYS[name]))
