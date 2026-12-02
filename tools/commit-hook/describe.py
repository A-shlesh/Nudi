"""Writes a short commit description from what the diff actually changed: new functions, edited sections or styles."""

from __future__ import annotations

import re
from pathlib import PurePosixPath

DEFINITION = re.compile(
    r"^\+\s*(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:def|class|function|const|let|interface|type|enum)\s+([A-Za-z_$][\w$]*)"
)
# Git puts the enclosing function after the second @@ of each hunk header.
HUNK_CONTEXT = re.compile(r"^@@[^@]*@@\s*.*?(?:def|class|function|const)\s+([A-Za-z_$][\w$]*)")
HEADING = re.compile(r"^[+ ]#{1,6}\s+(.+?)\s*#*$")
SELECTOR = re.compile(r"^\+\s*([.#]?[A-Za-z][\w-]*)[^{;]*\{\s*$")
FILE_HEADER = re.compile(r"^diff --git a/.* b/(.+)$", re.MULTILINE)
CHANGE_VERBS = {
    "whack": "update", "unbreak": "fix", "polish": "improve", "brainwave": "improve", "experiment": "try",
    "blueprint": "refactor", "scribble": "update", "tune": "speed up", "checkpoint": "test",
}
LIMIT = 60


def words(name: str) -> str:
    """A code name in plain words: "test_payment_guard" or "paymentGuard" -> "payment guard"."""
    name = re.sub(r"^(test_?|_+)", "", name)
    spaced = re.sub(r"(?<=[a-z0-9])(?=[A-Z])", " ", name).replace("_", " ").replace("-", " ")
    return " ".join(spaced.lower().split())


def split_files(diff: str) -> dict[str, str]:
    """A diff split into {file path: that file's part of the diff}."""
    parts = FILE_HEADER.split(diff)
    return {parts[i]: parts[i + 1] for i in range(1, len(parts) - 1, 2)}


def unique(items: list[str]) -> list[str]:
    """The items without repeats or empty ones, in their first order."""
    return [item for item in dict.fromkeys(items) if item]


def join(items: list[str], limit: int = 2) -> str:
    """"a and b", or "a, b and 3 more" for long lists."""
    if len(items) > limit:
        return ", ".join(items[:limit]) + f" and {len(items) - limit} more"
    return " and ".join(items)


def added_names(text: str) -> list[str]:
    """Functions and classes added in a file's diff, in plain words."""
    return unique([words(match.group(1)) for line in text.splitlines() if (match := DEFINITION.match(line))])


def changed_names(text: str) -> list[str]:
    """Functions whose code changed (from the diff's @@ headers), in plain words."""
    return unique([words(match.group(1)) for line in text.splitlines() if (match := HUNK_CONTEXT.match(line))])


def doc_description(path: str, text: str) -> str | None:
    """A short description for a docs change, from the headings it added or touched."""
    added = unique([m.group(1) for line in text.splitlines() if line.startswith("+") and (m := HEADING.match(line))])
    seen = unique([m.group(1) for line in text.splitlines() if (m := HEADING.match(line))])
    name = PurePosixPath(path).name
    headings = [h.lower() for h in added]
    if headings == [words(PurePosixPath(path).stem)]:
        return f"add {name}"  # a heading that only repeats the file name says nothing new
    if added:
        return f"add {join(headings)} to {name}"
    if seen:
        return f"update {join([h.lower() for h in seen], 1)} in {name}"
    return None


def style_description(text: str) -> str | None:
    """A short description for a CSS change, from the selectors it touched."""
    selectors = unique([words(m.group(1).lstrip(".#")) for line in text.splitlines() if (m := SELECTOR.match(line))])
    return f"improve {join(selectors)} styles" if selectors else None


def describe(prefix: str, paths: list[str], diff: str) -> str | None:
    """A short offline description of the change (no AI), or None if nothing good can be said."""
    files = {path: text for path, text in split_files(diff).items() if path in paths}
    if not files:
        return None
    joined = "\n".join(files.values())
    if prefix == "scribble":
        description = next((d for p, t in files.items() if (d := doc_description(p, t))), None)
    elif prefix == "polish":
        description = style_description(joined)
    elif prefix == "checkpoint":
        names = added_names(joined) or changed_names(joined)
        description = f"test {join(names)}" if names else None
    else:
        description = code_description(prefix, joined)
    return description if description and len(description) <= LIMIT else None


def lead(verb: str, names: list[str]) -> str | None:
    """Put the verb in front, unless the name already starts with it (add_login -> "add login", not "add add login")."""
    phrase = join(names)
    if phrase.split()[0] != verb:
        return f"{verb} {phrase}"
    # A name that is only the verb ("fix") says nothing; let the caller fall back to file names.
    return phrase if " " in phrase else None


def code_description(prefix: str, text: str) -> str | None:
    """A short description for a code change, from the functions it added or changed."""
    added = added_names(text)
    if added and prefix in ("whack", "brainwave", "experiment", "blueprint"):
        return lead("add", added)
    changed = changed_names(text) or added
    return lead(CHANGE_VERBS.get(prefix, "update"), changed) if changed else None
