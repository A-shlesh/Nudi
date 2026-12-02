"""Works out a project's category, tech stack and key features from its files, using the rules in rules.json."""

from __future__ import annotations

import json
import re
import subprocess
import sys
from dataclasses import dataclass, field
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from shared.safe_files import is_safe  # noqa: E402

RULES = json.loads((Path(__file__).with_name("rules.json")).read_text(encoding="utf-8"))
CATEGORY_THRESHOLD = 3


@dataclass
class Project:
    """What the generator knows about a repository: files, stack, categories, features and the problem statement."""
    root: Path
    name: str
    files: list[str]
    categories: list[str] = field(default_factory=list)
    stack: list[str] = field(default_factory=list)
    features: list[str] = field(default_factory=list)
    model_settings: list[str] = field(default_factory=list)
    problem: str = ""

    def read(self, path: str) -> str:
        """A file's text inside this project."""
        return read_text(self.root, path)


def list_files(root: Path) -> list[str]:
    """The files git tracks (so ignored and secret files are never read)."""
    try:
        output = subprocess.run(
            ["git", "ls-files"], cwd=root, capture_output=True, text=True, check=True
        ).stdout.splitlines()
    except (OSError, subprocess.CalledProcessError):
        output = [path.relative_to(root).as_posix() for path in root.rglob("*") if path.is_file()]
    skip = set(RULES["skip_folders"])
    return sorted(path for path in output if is_safe(path) and not skip & set(path.split("/")[:-1]))


def read_text(root: Path, path: str) -> str:
    """A file's text, or "" if it cannot be read."""
    try:
        return (root / path).read_text(encoding="utf-8")
    except (OSError, UnicodeDecodeError):
        return ""


def python_packages(text: str) -> set[str]:
    """Package names from a requirements.txt."""
    names = (re.split(r"[<>=!~\[; ]", line.strip(), maxsplit=1)[0] for line in text.splitlines())
    return {name.lower() for name in names if name and not name.startswith(("#", "-"))}


def node_packages(text: str) -> set[str]:
    """Package names from a package.json (dependencies and devDependencies)."""
    try:
        data = json.loads(text)
    except json.JSONDecodeError:
        return set()
    return set(data.get("dependencies", {})) | set(data.get("devDependencies", {}))


def known(packages: set[str], table: dict[str, str]) -> list[str]:
    """The display names of the packages the rules know about."""
    return [table[name] for name in sorted(packages) if name in table]


def detect_stack(files: list[str], read) -> list[str]:
    """The tools and frameworks used, from file names and package lists."""
    found: list[str] = []
    for path in files:
        name = path.rsplit("/", 1)[-1]
        label = RULES["files"].get(name)
        if label == "Chrome extension" and '"manifest_version"' not in read(path):
            label = None
        if label:
            found.append(label)
        if name.startswith("requirements") and name.endswith(".txt"):
            found += known(python_packages(read(path)), RULES["python_packages"])
        if name == "package.json":
            found += known(node_packages(read(path)), RULES["node_packages"])
    if any(path.startswith(".github/workflows/") for path in files):
        found.append("GitHub Actions")
    language = main_language(files)
    return list(dict.fromkeys(([language] if language else []) + found))


def main_language(files: list[str]) -> str | None:
    """The language with the most files."""
    counts: dict[str, int] = {}
    for path in files:
        label = RULES["languages"].get(Path(path).suffix.lower())
        if label:
            counts[label] = counts.get(label, 0) + 1
    return max(sorted(counts), key=counts.get) if counts else None


def category_score(rule: dict, files: list[str], stack: list[str], problem: str) -> int:
    """How well the project fits one category (AI, fintech...), from files, stack and problem words."""
    lowered = [path.lower() for path in files]
    stack_hits = sum(2 for name in rule["stack"] if name in stack)
    path_hits = sum(1 for pattern in rule["paths"] if any(pattern in path for path in lowered))
    word_hits = sum(1 for word in rule["words"] if re.search(rf"\b{re.escape(word)}\b", problem.lower()))
    return stack_hits + path_hits + word_hits


def detect_categories(files: list[str], stack: list[str], problem: str) -> list[str]:
    """The categories that fit best, used to pick which README sections to write."""
    scores = {name: category_score(rule, files, stack, problem) for name, rule in RULES["categories"].items()}
    chosen = [name for name, score in scores.items() if score >= CATEGORY_THRESHOLD]
    if chosen:
        return sorted(chosen, key=lambda name: -scores[name])
    # Nothing is clear: take the best guess, or call it a web app when there is no signal at all.
    best = max(scores, key=scores.get)
    return [best] if scores[best] > 0 else ["web_app"]


def detect_features(files: list[str]) -> list[str]:
    """Feature names found from file names (rules.json maps words to features)."""
    lowered = [path.lower() for path in files]
    found = [label for key, label in RULES["features"].items() if any(key in path for path in lowered)]
    return list(dict.fromkeys(found))


def detect_model_settings(root: Path) -> list[str]:
    # Only variable names are read from example env files; values are never kept.
    """AI model setting names from .env.example files (names only, never values)."""
    names = set()
    for example in root.rglob(".env.example"):
        if not set(RULES["skip_folders"]) & set(example.relative_to(root).parts):
            names |= set(re.findall(r"^\s*([A-Z_]*MODEL[A-Z_]*)\s*=", read_text(root, str(example.relative_to(root))), re.M))
    return sorted(names)


def detect(root: Path, problem: str = "") -> Project:
    """Looks at a repository and returns everything the README sections need."""
    files = list_files(root)
    stack = detect_stack(files, lambda path: read_text(root, path))
    return Project(
        root=root,
        name=root.resolve().name,
        files=files,
        categories=detect_categories(files, stack, problem),
        stack=stack,
        features=detect_features(files),
        model_settings=detect_model_settings(root),
        problem=problem,
    )
