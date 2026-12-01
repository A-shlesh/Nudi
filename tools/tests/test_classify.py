"""Commit prefix rules: each prefix, mixed commits and the offline guess for code."""

import pytest

from classify import classify, guess_code_prefix, prefix_for_path
from staged import Change


@pytest.mark.parametrize(
    "path, prefix",
    [
        ("README.md", "scribble"),
        ("docs/images/nudi-why.png", "scribble"),
        ("backend/tests/test_api.py", "checkpoint"),
        ("extension/src/lib/api.test.ts", "checkpoint"),
        ("family-dashboard/style.css", "polish"),
        ("extension/src/lib/styles.ts", "polish"),
        ("backend/app/services/ai_features.py", "brainwave"),
        ("backend/app/services/providers/bedrock.py", "brainwave"),
        ("demo/bescom-scam.html", "experiment"),
        ("notebooks/explore.ipynb", "brainwave"),
        ("src/train_model.py", "brainwave"),
        ("ml/features.py", "brainwave"),
        ("src/models/user.js", None),
        (".github/workflows/ci.yml", "blueprint"),
        ("extension/package.json", "blueprint"),
        ("backend/app/main.py", None),
    ],
)
def test_prefix_for_path(path, prefix):
    assert prefix_for_path(path) == prefix


def test_only_docs_is_scribble():
    result = classify([Change("README.md", "M", 5, 1), Change("docs/ROADMAP.md", "M", 2, 0)])
    assert result.prefix == "scribble"
    assert result.others == {}


def test_only_tests_is_checkpoint():
    assert classify([Change("backend/tests/test_api.py", "M", 10, 2)]).prefix == "checkpoint"


def test_pure_rename_is_blueprint():
    assert classify([Change("backend/app/new_name.py", "R100", 0, 0)]).prefix == "blueprint"


def test_mixed_code_leads_and_lists_others():
    result = classify([
        Change("backend/app/main.py", "M", 10, 0),
        Change("backend/tests/test_api.py", "M", 80, 0),
        Change("README.md", "M", 3, 0),
    ])
    assert result.prefix is None
    assert result.main_files == ["backend/app/main.py"]
    assert result.others == {"checkpoint": ["backend/tests/test_api.py"], "scribble": ["README.md"]}


def test_mixed_without_code_picks_main_by_lines():
    result = classify([
        Change("family-dashboard/style.css", "M", 40, 10),
        Change("backend/app/services/llm.py", "M", 5, 0),
        Change("backend/tests/test_ai_llm.py", "M", 90, 0),
    ])
    assert result.prefix == "polish"
    assert set(result.others) == {"brainwave", "checkpoint"}


@pytest.mark.parametrize(
    "changes, diff, prefix",
    [
        ([Change("backend/app/voice.py", "A", 30, 0)], "", "whack"),
        ([Change("backend/app/old.py", "M", 0, 30)], "", "blueprint"),
        ([Change("backend/app/main.py", "M", 3, 1)], "+    cached = lru_cache(maxsize=64)", "tune"),
        ([Change("backend/app/main.py", "M", 3, 1)], "+    # fix crash when the page is empty", "unbreak"),
        ([Change("backend/app/main.py", "M", 3, 1)], "+    return reply", "whack"),
    ],
)
def test_guess_code_prefix(changes, diff, prefix):
    assert guess_code_prefix(changes, diff) == prefix
