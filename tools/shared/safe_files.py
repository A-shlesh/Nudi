"""Decides what may be sent to the AI model: no secrets, keys, databases or binary files, and never too much text."""

from __future__ import annotations

import re
from pathlib import PurePosixPath

PRIVATE_NAMES = {"samconfig.toml", "credentials", ".npmrc", ".pypirc", ".netrc", "id_rsa", "id_ed25519"}
PRIVATE_SUFFIXES = (".pem", ".key", ".p12", ".pfx", ".jks", ".keystore", ".db", ".sqlite", ".sqlite3")
BINARY_SUFFIXES = (
    ".png", ".jpg", ".jpeg", ".gif", ".webp", ".ico", ".pdf", ".zip", ".gz", ".tar", ".woff", ".woff2",
    ".ttf", ".otf", ".mp3", ".mp4", ".wav", ".exe", ".dll", ".so", ".dylib", ".pyc", ".bin",
)
KEY_PATTERNS = [
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)"),
    re.compile(r"gh[pousr]_[A-Za-z0-9]{20,}"),
    re.compile(r"\b(sk|gsk|xai)-[A-Za-z0-9_-]{20,}"),
    re.compile(r"AIza[0-9A-Za-z_-]{30,}"),
    re.compile(r"(?i)\b([a-z_]*(api_?key|secret|token|password))['\"]?\s*[:=]\s*['\"]?[^\s'\"]{8,}"),
]


def is_private(path: str) -> bool:
    """True for files that may hold secrets (.env, keys, databases, credentials)."""
    name = PurePosixPath(path).name.lower()
    return (
        name.startswith(".env")
        or name.endswith(".env")
        or name in PRIVATE_NAMES
        or name.endswith(PRIVATE_SUFFIXES)
        or "secret" in name
    )


def is_binary(path: str) -> bool:
    """True for images, fonts, archives and other non-text files."""
    return path.lower().endswith(BINARY_SUFFIXES)


def is_safe(path: str) -> bool:
    """True if the file may be shown to the AI."""
    return not is_private(path) and not is_binary(path)


def redact(text: str) -> str:
    """Hides API keys, tokens and private keys in text."""
    for pattern in KEY_PATTERNS:
        text = pattern.sub("[hidden]", text)
    return text


def cap(text: str, limit: int) -> str:
    """Cuts text to the limit and marks the cut."""
    return text if len(text) <= limit else text[:limit] + "\n[cut]"
