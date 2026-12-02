"""Reads the staged changes: which files changed, how many lines, and a safe, capped diff for the AI model."""

from __future__ import annotations

import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from shared.safe_files import cap, is_safe, redact  # noqa: E402

FILE_LIMIT = 3000
DIFF_LIMIT = 12000


@dataclass
class Change:
    """One staged file: its path, git status letter and how many lines were added and removed."""
    path: str
    status: str
    added: int = 0
    removed: int = 0
    old_path: str = ""  # where a renamed or copied file came from

    @property
    def lines(self) -> int:
        """Lines added plus lines removed."""
        return self.added + self.removed


def git(*args: str) -> str:
    """Runs a git command and returns its output."""
    result = subprocess.run(
        ["git", *args], capture_output=True, text=True, encoding="utf-8", errors="replace", check=True
    )
    return result.stdout


def parse_name_status(output: str) -> dict[str, tuple[str, str]]:
    """Each new path with its status and, for renames and copies, the old path."""
    tokens = [token for token in output.split("\0") if token]
    statuses: dict[str, tuple[str, str]] = {}
    index = 0
    while index < len(tokens):
        status = tokens[index]
        # Renames and copies list the old path and then the new one.
        if status[0] in "RC":
            statuses[tokens[index + 2]] = (status, tokens[index + 1])
            index += 3
        else:
            statuses[tokens[index + 1]] = (status, "")
            index += 2
    return statuses


def parse_numstat(output: str) -> dict[str, tuple[int, int]]:
    """Added and removed line counts per file, from `git diff --numstat -z`."""
    tokens = output.split("\0")
    counts: dict[str, tuple[int, int]] = {}
    index = 0
    while index < len(tokens) and tokens[index]:
        added, removed, path = tokens[index].split("\t", 2)
        if not path:
            path = tokens[index + 2]
            index += 2
        counts[path] = (to_int(added), to_int(removed))
        index += 1
    return counts


def to_int(value: str) -> int:
    """A count from numstat ("-" for binary files becomes 0)."""
    return int(value) if value.isdigit() else 0


def staged_changes() -> list[Change]:
    """Every staged file with its status and line counts."""
    statuses = parse_name_status(git("diff", "--cached", "-M", "--name-status", "-z"))
    counts = parse_numstat(git("diff", "--cached", "-M", "--numstat", "-z"))
    return [
        Change(path, status, *counts.get(path, (0, 0)), old_path=old_path)
        for path, (status, old_path) in statuses.items()
    ]


def safe_diff(changes: list[Change], limit: int = DIFF_LIMIT) -> str:
    """The staged diff that may be shown to the AI: private and binary files left out, keys hidden, size capped."""
    parts = []
    for change in changes:
        # A file renamed from a private one (.env -> notes.txt) still holds private content.
        private_source = change.old_path and not is_safe(change.old_path)
        if not is_safe(change.path) or private_source or change.status.startswith("D"):
            continue
        text = git("diff", "--cached", "-M", "--", change.path)
        parts.append(cap(redact(text), FILE_LIMIT))
    return cap("\n".join(parts), limit)
