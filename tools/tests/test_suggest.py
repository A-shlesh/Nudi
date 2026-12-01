"""The prepare-commit-msg hook end to end in a throwaway git repository, with no AI key."""

import os
import subprocess
from pathlib import Path

import pytest

import suggest
from shared.safe_files import is_safe, redact
from staged import Change, safe_diff, staged_changes


def git(repo, *args):
    subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)


@pytest.fixture
def repo(tmp_path, monkeypatch):
    git(tmp_path, "init", "-q")
    git(tmp_path, "config", "user.email", "test@example.com")
    git(tmp_path, "config", "user.name", "Test")
    (tmp_path / "app.py").write_text("print('hi')\n")
    git(tmp_path, "add", ".")
    git(tmp_path, "commit", "-q", "-m", "start")
    monkeypatch.chdir(tmp_path)
    return tmp_path


def run_hook(repo, source="", existing="# Please enter the commit message\n"):
    message = repo / "MSG"
    message.write_text(existing)
    suggest.main(["suggest.py", str(message), source])
    return message.read_text()


def test_docs_only_commit_gets_scribble(repo):
    (repo / "README.md").write_text("# Install\n\nRun it.\n")
    git(repo, "add", "README.md")
    text = run_hook(repo)
    assert text.startswith("scribble: add install to README.md\n")
    assert "# Suggested 'scribble' using the file rules." in text
    assert "# Please enter the commit message" in text


def test_new_function_names_make_the_description(repo):
    (repo / "auth.py").write_text("def google_login():\n    return True\n")
    git(repo, "add", "auth.py")
    text = run_hook(repo)
    assert text.startswith("whack: add google login\n")
    assert "a best guess; no rule covers this code" in text


def test_mixed_commit_lists_others_in_body(repo):
    (repo / "app.py").write_text("print('hello')\nprint('again')\n")
    (repo / "tests").mkdir()
    (repo / "tests" / "test_app.py").write_text("def test_app():\n    assert True\n")
    git(repo, "add", ".")
    text = run_hook(repo)
    assert text.startswith("whack: update app.py and test_app.py\n")
    assert "Also in this commit:\n- checkpoint: test_app.py" in text
    assert "# Other prefixes: unbreak, polish" in text


@pytest.mark.parametrize("source", ["merge", "squash", "commit", "message"])
def test_skips_merge_amend_and_written_messages(repo, source):
    (repo / "README.md").write_text("# Hello\n")
    git(repo, "add", "README.md")
    assert run_hook(repo, source, "") == ""


def test_keeps_a_message_the_developer_already_wrote(repo):
    (repo / "README.md").write_text("# Hello\n")
    git(repo, "add", "README.md")
    assert run_hook(repo, "template", "my own words\n") == "my own words\n"


def test_nothing_staged_leaves_file_alone(repo):
    assert run_hook(repo) == "# Please enter the commit message\n"


def test_hook_never_raises(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    assert suggest.main(["suggest.py", str(tmp_path / "MSG"), ""]) == 0


def test_private_and_binary_files_are_never_sent():
    for path in ("backend/.env", "samconfig.toml", "backend/nudi.db", "keys/server.pem", "docs/images/a.png"):
        assert not is_safe(path)
    assert is_safe("backend/app/main.py")


def test_redacts_key_like_text():
    text = redact('GEMINI_API_KEY = "AIzaSyA1234567890abcdefghijklmnopqrstu"\nkey AKIAABCDEFGHIJKLMNOP')
    assert "AIza" not in text and "AKIA" not in text


def test_redacts_quoted_keys_and_whole_private_keys():
    text = redact('{"api_key": "abcd1234efgh5678"}\n-----BEGIN RSA PRIVATE KEY-----\nMIIEsecretbody\n-----END RSA PRIVATE KEY-----')
    assert "abcd1234" not in text and "MIIEsecretbody" not in text


def test_env_files_with_a_name_are_private():
    assert not is_safe("config/prod.env")


def test_file_renamed_from_a_private_one_is_never_sent(repo):
    (repo / ".env").write_text("TOKEN=abcdefgh12345678\n")
    git(repo, "add", ".env")
    git(repo, "commit", "-q", "-m", "env")
    git(repo, "mv", ".env", "notes.txt")
    changes = staged_changes()
    assert changes[0].old_path == ".env"
    assert safe_diff(changes) == ""


def test_model_text_naming_a_tool_is_dropped():
    assert suggest.clean_description("tidy code with Copilot") is None


def test_offline_description_names_the_shared_folder():
    changes = [Change("tools/shared/ai.py", "A"), Change("tools/commit-hook/suggest.py", "A"), Change("tools/x.py", "A")]
    assert suggest.offline_description(changes) == "add 3 files in tools"


def test_installs_into_another_repository(repo):
    install = Path(suggest.__file__).with_name("install.sh")
    subprocess.run(["bash", str(install), str(repo)], check=True, capture_output=True)
    (repo / "style.css").write_text(".save-button {\n  color: green;\n}\n")
    git(repo, "add", "style.css")
    subprocess.run(["git", "commit", "-q"], cwd=repo, check=True, env={**os.environ, "GIT_EDITOR": "true"})
    subject = subprocess.run(["git", "log", "-1", "--format=%B"], cwd=repo, capture_output=True, text=True).stdout
    assert subject.strip() == "polish: improve save button styles"


def test_long_subject_is_cut_at_a_word():
    long = "checkpoint: update generation tests for missing readme and folder handling in the generator"
    assert suggest.fit(long) == "checkpoint: update generation tests for missing readme and folder"
    assert suggest.fit("whack: add google login") == "whack: add google login"
