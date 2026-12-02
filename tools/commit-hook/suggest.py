"""prepare-commit-msg hook: pre-fills '<prefix>: <description>' from the staged changes. Never stops a commit."""

from __future__ import annotations

import sys
from pathlib import Path, PurePosixPath

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from classify import PREFIXES, SUPPORTING, classify, guess_code_prefix  # noqa: E402
from describe import describe  # noqa: E402
from shared import ai  # noqa: E402
from shared.safe_files import is_safe  # noqa: E402
from staged import safe_diff, staged_changes  # noqa: E402

SKIP_SOURCES = {"message", "merge", "squash", "commit"}
VERBS = {"A": "add", "D": "remove", "R": "move"}
SUBJECT_LIMIT = 72
AI_TIMEOUT = 12
SYSTEM = (
    "You write the summary line of a git commit. Reply with JSON only: "
    '{"prefix": "<prefix>", "description": "<summary>"}. '
    "The summary says what the change does for the project, in plain words, imperative mood, lower case "
    "first word, no full stop, at most 60 characters, like 'add google login' or 'resolve API timeout issue'. "
    "Prefixes: " + "; ".join(f"{name} = {meaning}" for name, meaning in PREFIXES.items())
)


def has_message(text: str) -> bool:
    """True if the message file already holds a message (not only # comments)."""
    return any(line.strip() and not line.startswith("#") for line in text.splitlines())


def should_skip(source: str, current: str) -> bool:
    """True for -m messages, merges, squashes and amends: the hook leaves those alone."""
    return source in SKIP_SOURCES or has_message(current)


def short_list(paths: list[str], limit: int = 3) -> str:
    """Up to three file names, then "and N more"."""
    names = [PurePosixPath(path).name for path in paths]
    if len(names) <= limit:
        return ", ".join(names)
    return ", ".join(names[:limit]) + f" and {len(names) - limit} more"


def offline_description(changes) -> str:
    """A plain description without AI, from the git statuses and file names."""
    statuses = {change.status[0] for change in changes}
    verb = VERBS.get(statuses.pop(), "update") if len(statuses) == 1 else "update"
    paths = [change.path for change in changes]
    if len(paths) == 1:
        return f"{verb} {paths[0] if len(paths[0]) <= 40 else PurePosixPath(paths[0]).name}"
    if len(paths) == 2:
        return f"{verb} {PurePosixPath(paths[0]).name} and {PurePosixPath(paths[1]).name}"
    folder = common_folder(paths)
    where = f" in {folder}" if folder else ""
    return f"{verb} {len(paths)} files{where}"


def common_folder(paths: list[str]) -> str:
    """The folder all paths share, always written with "/", or "" if none."""
    shared = []
    for parts in zip(*(PurePosixPath(path).parent.parts for path in paths)):
        if len(set(parts)) != 1:
            break
        shared.append(parts[0])
    return "/".join(shared)


def ai_prompt(changes, diff: str, prefix: str | None) -> str:
    """The prompt for the AI: the changed files, the safe diff and the prefix rules."""
    files = "\n".join(f"{c.status[0]} {c.path} (+{c.added} -{c.removed})" for c in changes if is_safe(c.path))
    chosen = f"The prefix is already chosen: {prefix}. Keep it.\n" if prefix else ""
    return f"{chosen}Changed files:\n{files}\n\nDiff:\n{diff}"


def clean_description(value) -> str | None:
    """The AI's description as one short lower-case line, or None if unusable."""
    if not isinstance(value, str) or not value.strip():
        return None
    text = value.strip().splitlines()[0].strip().rstrip(".")
    lowered = text.lower()
    if not text or "co-author" in lowered or "generated" in lowered:
        return None
    return text


def ask_model(changes, diff: str, prefix: str | None) -> tuple[str | None, str | None]:
    """(prefix, description) from the AI, or (None, None) if it gave nothing usable."""
    reply = ai.ask_json(SYSTEM, ai_prompt(changes, diff, prefix), max_tokens=200, timeout=AI_TIMEOUT)
    if not reply:
        return None, None
    suggested = reply.get("prefix") if reply.get("prefix") in PREFIXES else None
    return suggested, clean_description(reply.get("description"))


def choose_prefix(result, changes, diff: str, model_prefix: str | None) -> tuple[str, str]:
    """The final prefix and why: file rules first, then the AI, then the offline guess."""
    if result.prefix:
        return result.prefix, "the file rules"
    # Docs and tests only lead when they are all that changed, so the model may not pick them for code.
    if model_prefix and model_prefix not in SUPPORTING:
        return model_prefix, "the AI model, from the diff"
    unclear = [change for change in changes if change.path in result.main_files]
    return guess_code_prefix(unclear, diff), "a best guess; no rule covers this code"


def build_message(changes, diff: str) -> str:
    """The full suggested commit message: "prefix: description", other prefixes in the body, and a help note."""
    result = classify(changes)
    model_prefix, description = ask_model(changes, diff, result.prefix) if ai.is_configured() else (None, None)
    prefix, reason = choose_prefix(result, changes, diff, model_prefix)
    description = description or describe(prefix, result.main_files, diff) or offline_description(changes)
    subject = fit(f"{prefix}: {description}")
    return subject + body(result.others, prefix) + note(prefix, reason)


def fit(subject: str) -> str:
    """Shortens the subject line to the limit at a word boundary."""
    if len(subject) <= SUBJECT_LIMIT:
        return subject
    return subject[: SUBJECT_LIMIT + 1].rsplit(" ", 1)[0].rstrip(",;:-")


def body(others: dict[str, list[str]], main: str) -> str:
    """"Also in this commit" lines for the files under other prefixes."""
    lines = [f"- {prefix}: {short_list(paths)}" for prefix, paths in sorted(others.items()) if prefix != main]
    return "\n\nAlso in this commit:\n" + "\n".join(lines) if lines else ""


def note(prefix: str, reason: str) -> str:
    # Lines starting with # are removed by git, so this help never ends up in the commit.
    """A # comment (removed by git) saying why this prefix was chosen and which others exist."""
    alternatives = ", ".join(name for name in PREFIXES if name != prefix)
    return (
        f"\n\n# Suggested '{prefix}' using {reason}. Edit anything above, or empty it to cancel."
        f"\n# Other prefixes: {alternatives}\n"
    )


def run(message_file: str, source: str) -> None:
    """Writes the suggested message into git's message file, unless the hook should stay out of the way."""
    path = Path(message_file)
    current = path.read_text(encoding="utf-8") if path.exists() else ""
    if should_skip(source, current):
        return
    changes = staged_changes()
    if not changes:
        return
    message = build_message(changes, safe_diff(changes))
    path.write_text(f"{message}{current}", encoding="utf-8")


def main(argv: list[str]) -> int:
    """Entry point for the prepare-commit-msg hook."""
    if len(argv) < 2:
        print("Usage: suggest.py <message-file> [source] [sha]", file=sys.stderr)
        return 0
    try:
        run(argv[1], argv[2] if len(argv) > 2 else "")
    # The hook must never block a commit; explain briefly and carry on.
    except Exception as error:
        print(f"commit-hook: no suggestion this time ({type(error).__name__}: {error})", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
