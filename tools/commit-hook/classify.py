"""Rules that turn staged files into a commit prefix: the main one, plus the others for a mixed commit."""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import PurePosixPath

PREFIXES = {
    "whack": "new feature",
    "unbreak": "bug fix",
    "polish": "UI or UX change",
    "brainwave": "AI or ML change",
    "experiment": "prototype or demo",
    "blueprint": "architecture, build or refactoring",
    "scribble": "documentation",
    "tune": "performance",
    "checkpoint": "tests",
}
SUPPORTING = {"scribble", "checkpoint"}

DOC_SUFFIXES = (".md", ".txt", ".rst")
STYLE_SUFFIXES = (".css", ".scss", ".sass", ".less", ".woff", ".woff2", ".ttf", ".svg")
STYLE_NAMES = {"styles.ts", "styles.js", "fonts.ts", "icons.ts", "theme.ts"}
TEST_NAME = re.compile(r"^(test_.*\.py|.*_test\.py|conftest\.py|.*\.(test|spec)\.[jt]sx?)$")
AI_PATH = re.compile(
    r"(^|/)(services/ai[^/]*|services/llm\.py|services/providers/|prompts?/|ml/|training/"
    r"|(train|predict|inference|embedding)s?[^/]*\.py$|[^/]*\.ipynb$)"
)
EXPERIMENT_PATH = re.compile(r"(^|/)(demo|demos|prototypes?|experiments?|playground)/")
CONFIG_PATH = re.compile(r"(^|/)\.github/")
CONFIG_NAMES = {
    "package.json", "package-lock.json", "tsconfig.json", "build.mjs", "template.yaml", "manifest.json",
    "requirements.txt", "requirements-dev.txt", "pyproject.toml", "dockerfile", ".gitignore", ".gitattributes",
}

TUNE_WORDS = re.compile(r"(?i)\b(cache|cached|debounce|throttle|lazy|faster|speed up|performance|memo)")
FIX_WORDS = re.compile(r"(?i)\b(fix|fixes|bug|crash|broken|wrong|regression)")


@dataclass
class Classification:
    """The commit prefix the file rules chose (None = let the code decide), the files per prefix, and the main files."""
    prefix: str | None
    others: dict[str, list[str]] = field(default_factory=dict)
    main_files: list[str] = field(default_factory=list)


def prefix_for_path(path: str) -> str | None:
    """The prefix a file's path alone decides (tests, docs, config...), or None for code files."""
    lower = path.lower()
    name = PurePosixPath(lower).name
    if TEST_NAME.match(name) or "/tests/" in f"/{lower}":
        return "checkpoint"
    if name.endswith(DOC_SUFFIXES) or lower.startswith("docs/"):
        return "scribble"
    if name.endswith(STYLE_SUFFIXES) or name in STYLE_NAMES:
        return "polish"
    if AI_PATH.search(lower):
        return "brainwave"
    if EXPERIMENT_PATH.search(lower):
        return "experiment"
    if CONFIG_PATH.search(lower) or name in CONFIG_NAMES:
        return "blueprint"
    return None


def prefix_for_change(change) -> str | None:
    """Like prefix_for_path, but a pure rename (no changed lines) is a "blueprint" change."""
    if change.status.startswith("R") and change.lines == 0:
        return "blueprint"
    return prefix_for_path(change.path)


def classify(changes) -> Classification:
    """Groups the staged files by prefix, weighted by changed lines, and picks the main one."""
    weights: dict[str | None, int] = {}
    files: dict[str | None, list[str]] = {}
    for change in changes:
        prefix = prefix_for_change(change)
        weights[prefix] = weights.get(prefix, 0) + max(change.lines, 1)
        files.setdefault(prefix, []).append(change.path)
    main = pick_main(weights)
    others = {prefix: paths for prefix, paths in files.items() if prefix and prefix != main}
    return Classification(main, others, files.get(main, []))


def pick_main(weights: dict[str | None, int]) -> str | None:
    # Code decides first; tests and docs lead only when nothing else changed.
    """The prefix with the most changed lines. Code wins over tests and docs."""
    if None in weights:
        return None
    leading = {prefix: weight for prefix, weight in weights.items() if prefix not in SUPPORTING} or weights
    return max(sorted(leading), key=lambda prefix: leading[prefix])


def guess_code_prefix(changes, diff: str) -> str:
    """A prefix for code changes without AI: all new files, only deletions, tuning words, fix words, or a normal change."""
    if all(change.status.startswith("A") for change in changes):
        return "whack"
    if all(change.added == 0 for change in changes):
        return "blueprint"
    added = "\n".join(line for line in diff.splitlines() if line.startswith("+"))
    if TUNE_WORDS.search(added):
        return "tune"
    if FIX_WORDS.search(added):
        return "unbreak"
    return "whack"
