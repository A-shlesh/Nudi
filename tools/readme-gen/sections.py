"""Section templates for each project type, with plain text written from the files alone (no AI needed)."""

from __future__ import annotations

import re
from collections import Counter
from pathlib import PurePosixPath

from detect import RULES, Project
from shared.safe_files import is_private

LANGUAGES = {
    ".py": "Python", ".ts": "TypeScript", ".js": "JavaScript", ".mjs": "JavaScript", ".html": "HTML",
    ".css": "CSS", ".md": "Markdown", ".yml": "YAML", ".yaml": "YAML", ".go": "Go", ".rs": "Rust",
}
DATA_FOLDERS = {"data", "datasets", "samples", "fixtures"}
DATA_SUFFIXES = (".csv", ".json", ".jsonl", ".parquet", ".tsv")
FLOW_WORDS = re.compile(r"payment|transaction|checkout|approval|wallet|ledger")
SECURITY_WORDS = re.compile(r"privacy|sanitize|auth|security|trust|lookalike|https")
TEST_FILE = re.compile(r"(^|/)(tests?/|test_[^/]*\.py$|[^/]*\.(test|spec)\.[jt]s$)")


def section_titles(categories: list[str]) -> list[str]:
    """The README sections to write for these categories, without repeats."""
    titles = [title for category in categories for title in RULES["sections"][category]]
    return list(dict.fromkeys(titles))


def bullets(items: list[str], empty: str) -> str:
    """A markdown bullet list, or the `empty` text."""
    return "\n".join(f"- {item}" for item in items) if items else empty


def code_block(lines: list[str], empty: str) -> str:
    """A bash code block, or the `empty` text."""
    return "```bash\n" + "\n".join(lines) + "\n```" if lines else empty


def is_test(path: str) -> bool:
    """True for a test file."""
    return bool(TEST_FILE.search(path))


def named(files: list[str], pattern: re.Pattern) -> list[str]:
    """Non-test files whose name matches the pattern."""
    return [path for path in files if pattern.search(PurePosixPath(path).stem.lower()) and not is_test(path)]


def features(project: Project) -> str:
    """The Features section."""
    return bullets(project.features, "No features found from the file names yet.")


def architecture(project: Project) -> str:
    """The Architecture section: each top folder and its main languages."""
    folders: dict[str, Counter] = {}
    for path in project.files:
        if "/" in path:
            top = path.split("/", 1)[0]
            folders.setdefault(top, Counter())[PurePosixPath(path).suffix] += 1
    rows = [
        f"| `{folder}/` | {sum(counts.values())} | {main_languages(counts)} |"
        for folder, counts in sorted(folders.items())
    ]
    return "| Folder | Files | Mostly |\n|---|---|---|\n" + "\n".join(rows) if rows else "A single-folder project."


def main_languages(counts: Counter) -> str:
    """"Python and TypeScript" from file counts per extension."""
    names = Counter()
    for suffix, count in counts.items():
        if suffix in LANGUAGES:
            names[LANGUAGES[suffix]] += count
    return ", ".join(name for name, _ in names.most_common(2)) or "other files"


def install(project: Project) -> str:
    """The Install section: the commands found in requirements and package files."""
    lines = [f"pip install -r {path}" for path in project.files if PurePosixPath(path).name == "requirements.txt"]
    if not lines and ("pyproject.toml" in project.files or "setup.py" in project.files):
        lines.append("pip install .")
    for path in project.files:
        if PurePosixPath(path).name == "package.json":
            folder = str(PurePosixPath(path).parent)
            lines.append("npm install" if folder == "." else f"(cd {folder} && npm install)")
    lines += [f"./{path}" for path in project.files if re.search(r"(^|/)install\.sh$", path)]
    return code_block(lines, "No install files found.")


def usage(project: Project) -> str:
    """The Usage section: start scripts and npm scripts."""
    lines = [f"./{path}" for path in project.files if "/" not in path and path.endswith(".sh")]
    for path in project.files:
        if PurePosixPath(path).name == "package.json":
            lines += npm_scripts(project, path)
    return code_block(lines, "No start scripts found.")


def npm_scripts(project: Project, path: str) -> list[str]:
    """The script names in a package.json."""
    match = re.search(r'"scripts"\s*:\s*\{([^}]*)\}', project.read(path))
    names = re.findall(r'"([\w:-]+)"\s*:', match.group(1)) if match else []
    folder = str(PurePosixPath(path).parent)
    prefix = "" if folder == "." else f"(cd {folder} && "
    suffix = "" if folder == "." else ")"
    return [f"{prefix}npm run {name}{suffix}" for name in names]


def models(project: Project) -> str:
    """The AI models section: the provider files and the settings that choose a model."""
    providers = [
        PurePosixPath(path).stem.capitalize()
        for path in project.files
        if "/providers/" in path and path.endswith(".py") and not path.endswith("__init__.py")
    ]
    items = [f"Providers: {', '.join(providers)}"] if providers else []
    settings = ", ".join(f"`{name}`" for name in project.model_settings)
    items += [f"Chosen with: {settings}"] if settings else []
    return bullets(items, "No model files or settings found.")


def datasets(project: Project) -> str:
    """The data files section."""
    found = [
        f"`{path}`"
        for path in project.files
        if path.endswith(DATA_SUFFIXES) and DATA_FOLDERS & set(path.lower().split("/")[:-1])
    ]
    return bullets(found, "No dataset files in the repository.")


def metrics(project: Project) -> str:
    """The testing section: how many tests and which CI workflows."""
    counts = [test_count(project, path) for path in project.files if is_test(path)]
    tests, count = sum(1 for n in counts if n), sum(counts)
    workflows = [PurePosixPath(path).name for path in project.files if path.startswith(".github/workflows/")]
    items = [f"{count} automated tests in {tests} files"] if tests else []
    items += [f"Checked on every change by: {', '.join(workflows)}"] if workflows else []
    return bullets(items, "No tests found yet.")


def test_count(project: Project, path: str) -> int:
    """How many tests one file defines."""
    return len(re.findall(r"^\s*(def test_|it\(|test\()", project.read(path), re.MULTILINE))


def use_case(project: Project) -> str:
    """The use case, from the first plain paragraph of the problem statement."""
    paragraphs = [part.strip() for part in project.problem.split("\n\n") if part.strip()]
    text = next((part for part in paragraphs if not part.startswith("#")), "")
    return " ".join(text.split()) or "Add a problem statement (docs/PROBLEM.md) to describe the use case."


def transaction_flow(project: Project) -> str:
    """Files that handle payments."""
    return bullets([f"`{path}`" for path in named(project.files, FLOW_WORDS)], "No payment code found.")


def security(project: Project) -> str:
    """Files about security and privacy, and the secret files .gitignore keeps out."""
    items = [f"`{path}`" for path in named(project.files, SECURITY_WORDS)]
    ignored = [line.strip() for line in project.read(".gitignore").splitlines() if is_secret_entry(line.strip())]
    items += [f"Kept out of git: {', '.join(f'`{name}`' for name in ignored)}"] if ignored else []
    return bullets(items, "No security-related files found.")


def is_secret_entry(line: str) -> bool:
    # A bare "*.db" style name is usually an OS file (Thumbs.db); project databases have a folder.
    """True for a .gitignore line that keeps out secrets (env files, keys, project databases)."""
    database = line.lower().endswith((".db", ".sqlite", ".sqlite3"))
    return not line.startswith("#") and is_private(line) and ("/" in line or not database)


def integrations(project: Project) -> str:
    """CI workflows, GitHub Actions and git hooks."""
    items = [f"`{path}`" for path in project.files if path.startswith(".github/workflows/")]
    items += [f"`{path}`" for path in project.files if PurePosixPath(path).name in ("action.yml", "action.yaml")]
    items += sorted({f"`{PurePosixPath(path).parent}/`" for path in project.files if "/hooks/" in f"/{path}"})
    return bullets(items, "No integrations found.")


WRITERS = {
    "Features": features,
    "Architecture": architecture,
    "Install": install,
    "Usage": usage,
    "Models": models,
    "Datasets": datasets,
    "Metrics": metrics,
    "Use case": use_case,
    "Transaction flow": transaction_flow,
    "Security": security,
    "Commands": usage,
    "Integrations": integrations,
}


GUIDES = RULES["guides"]  # what the AI should write in each section; shared with the demo page


def rules_sections(project: Project) -> dict[str, str]:
    """Every section written by the rules alone (the AI may reword them later)."""
    return {title: WRITERS[title](project) for title in section_titles(project.categories)}
