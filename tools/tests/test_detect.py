"""Category, stack and feature detection on small example projects."""

import json

from detect import detect
from sections import rules_sections, section_titles


def make(root, files):
    for path, text in files.items():
        target = root / path
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text(text)
    return root


def test_ml_project(tmp_path):
    make(tmp_path, {
        "requirements.txt": "torch==2.5\npandas\n",
        "notebooks/train.ipynb": "{}",
        "data/train.csv": "a,b\n",
        "models/predict.py": "",
    })
    project = detect(tmp_path, "We train a machine learning model for crop prediction.")
    assert project.categories[0] == "ai_ml"
    assert "PyTorch" in project.stack
    assert "Datasets" in rules_sections(project)
    assert "`data/train.csv`" in rules_sections(project)["Datasets"]


def test_fintech_project(tmp_path):
    make(tmp_path, {"requirements.txt": "flask\nrazorpay\n", "app/payment.py": "", "app/ledger.py": ""})
    project = detect(tmp_path, "UPI payment app with fraud alerts for small shops.")
    assert "fintech" in project.categories
    assert "`app/payment.py`" in rules_sections(project)["Transaction flow"]


def test_web_app_project(tmp_path):
    package = {"dependencies": {"react": "19"}, "scripts": {"dev": "vite", "build": "vite build"}}
    make(tmp_path, {"package.json": json.dumps(package), "public/index.html": "<html></html>"})
    project = detect(tmp_path, "A website for booking rooms.")
    assert project.categories == ["web_app"]
    assert section_titles(project.categories) == ["Features", "Architecture", "Install", "Usage"]
    assert "npm run dev" in rules_sections(project)["Usage"]


def test_dev_tool_project(tmp_path):
    make(tmp_path, {"cli.py": "", "bin/run": "", "README.md": ""})
    project = detect(tmp_path, "A command line tool for developers.")
    assert project.categories == ["dev_tool"]
    assert set(rules_sections(project)) == {"Install", "Commands", "Integrations"}


def test_mixed_project_combines_sections_once(tmp_path):
    make(tmp_path, {
        "extension/manifest.json": '{"manifest_version": 3}',
        "backend/requirements.txt": "fastapi\nboto3\n",
        "backend/app/services/llm.py": "",
        "backend/app/services/providers/bedrock.py": "",
        "extension/src/paymentGuard.ts": "",
    })
    project = detect(tmp_path, "A browser helper that uses AI to stop scam payments on websites.")
    assert set(project.categories) == {"web_app", "ai_ml", "fintech"}
    titles = section_titles(project.categories)
    assert len(titles) == len(set(titles))
    assert {"Features", "Models", "Security"} <= set(titles)
    assert "Chrome extension" in project.stack


def test_manifest_without_manifest_version_is_not_an_extension(tmp_path):
    make(tmp_path, {"manifest.json": '{"name": "pwa"}'})
    assert "Chrome extension" not in detect(tmp_path).stack


def test_private_files_are_left_out(tmp_path):
    make(tmp_path, {"app.py": "", ".env": "KEY=1", "samconfig.toml": "", "backend/nudi.db": "", "logo.png": ""})
    assert detect(tmp_path).files == ["app.py"]


def test_model_settings_keep_names_only(tmp_path):
    make(tmp_path, {"backend/.env.example": "GEMINI_MODEL=fast-model\nGEMINI_API_KEY=\n"})
    assert detect(tmp_path).model_settings == ["GEMINI_MODEL"]


def test_ml_repo_without_manifests_or_problem(tmp_path):
    make(tmp_path, {"train.py": "", "model.py": "", "sample.py": "", "data/shakespeare/prepare.py": "", "scaling.ipynb": "{}"})
    project = detect(tmp_path)
    assert project.categories == ["ai_ml"]
    assert project.stack[0] == "Python"


def test_weak_signals_pick_the_best_guess(tmp_path):
    make(tmp_path, {"src/tool.py": ""})
    assert detect(tmp_path, "A small library for parsing dates.").categories == ["dev_tool"]


def test_no_signal_at_all_is_a_web_app(tmp_path):
    make(tmp_path, {"notes.txt": ""})
    assert detect(tmp_path).categories == ["web_app"]


def test_python_package_installs_with_pip(tmp_path):
    make(tmp_path, {"pyproject.toml": "[project]\nname = 'tool'\n", "src/tool/cli.py": ""})
    assert "pip install ." in rules_sections(detect(tmp_path, "A command line tool."))["Install"]
