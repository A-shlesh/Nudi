"""The README generator end to end: rules-only with no key, AI text when it fits, nothing private in the prompt."""

import generate
from merge import END, START
from shared import ai

PROBLEM = "# Problem\n\nShop owners lose money to fake payment screenshots.\n"


def make_repo(root):
    (root / "docs").mkdir()
    (root / "docs" / "PROBLEM.md").write_text(PROBLEM)
    (root / "README.md").write_text("# Shop\n\nHand-written.\n\n## Licence\n\nMIT\n")
    (root / "requirements.txt").write_text("fastapi\nrazorpay\n")
    (root / "payment.py").write_text("def pay():\n    pass\n")
    (root / ".env").write_text("RAZORPAY_SECRET=do-not-send-this\n")
    return root


def test_no_key_writes_rules_only_section(tmp_path):
    root = make_repo(tmp_path)
    assert generate.main(["--root", str(root)]) == 0
    readme = (root / "README.md").read_text()
    assert readme.startswith("# Shop\n\nHand-written.\n\n" + START)
    assert readme.endswith(END + "\n\n## Licence\n\nMIT\n")
    assert "### Use case\n\nShop owners lose money to fake payment screenshots." in readme
    assert "**Built with:** Python, FastAPI, Razorpay" in readme


def test_second_run_changes_nothing(tmp_path):
    root = make_repo(tmp_path)
    generate.main(["--root", str(root)])
    first = (root / "README.md").read_text()
    generate.main(["--root", str(root)])
    assert (root / "README.md").read_text() == first


def test_ai_text_is_used_when_it_fits(tmp_path, monkeypatch):
    root = make_repo(tmp_path)
    prompts = []

    def fake_ask_json(system, prompt, **kwargs):
        prompts.append(prompt)
        return {"Use case": "Small shops check payments before handing over goods.", "Security": "# bad heading"}

    monkeypatch.setattr(ai, "ask_json", fake_ask_json)
    generate.main(["--root", str(root)])
    readme = (root / "README.md").read_text()
    assert "Small shops check payments before handing over goods." in readme
    assert "# bad heading" not in readme
    assert "do-not-send-this" not in prompts[0]
    assert ".env" not in prompts[0].replace(".env.example", "")


def test_missing_readme_is_created(tmp_path, capsys):
    root = make_repo(tmp_path)
    (root / "README.md").unlink()
    assert generate.main(["--root", str(root)]) == 0
    readme = (root / "README.md").read_text()
    assert readme.startswith(f"# {root.name}\n\nShop owners lose money to fake payment screenshots.\n\n{START}")
    assert "creating one" in capsys.readouterr().out


def test_missing_folder_is_a_clear_error(tmp_path, capsys):
    assert generate.main(["--root", str(tmp_path / "nowhere")]) == 1
    assert "Repository folder not found" in capsys.readouterr().out


def test_broken_markers_are_a_clear_error(tmp_path, capsys):
    root = make_repo(tmp_path)
    (root / "README.md").write_text(f"# Shop\n{START}\n")
    assert generate.main(["--root", str(root)]) == 1
    assert "exactly one" in capsys.readouterr().out


def test_without_a_key_the_model_is_not_called(tmp_path, capsys):
    root = make_repo(tmp_path)
    generate.main(["--root", str(root)])
    assert "rules only (no AI key set up)" in capsys.readouterr().out


def test_readme_intro_stands_in_for_a_missing_problem_statement(tmp_path, capsys):
    root = make_repo(tmp_path)
    (root / "docs" / "PROBLEM.md").unlink()
    (root / "README.md").write_text("# Shop\n\n![badge](b.svg)\n\nA till for small shops that checks UPI payments.\n")
    generate.main(["--root", str(root)])
    assert "using the README intro" in capsys.readouterr().out
    assert "### Use case\n\nA till for small shops that checks UPI payments." in (root / "README.md").read_text()
