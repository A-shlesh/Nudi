"""Stage the Lambda source and web assets before running `sam build`."""

import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BACKEND = ROOT / "backend"
TARGET = ROOT / ".aws-sam" / "source"


def stage_lambda_source() -> None:
    """Copies the backend code and the web folders into .aws-sam/source for `sam build`.
    Secrets (.env) and the local database are never copied.
    """
    if TARGET.resolve() != TARGET:
        raise RuntimeError(f"Lambda staging path is redirected: {TARGET}")
    if TARGET.exists():
        shutil.rmtree(TARGET)
    TARGET.mkdir(parents=True)

    # Stage the deployable files only. Backend .env, virtualenvs and nudi.db
    # belong to the local development environment.
    shutil.copytree(BACKEND / "app", TARGET / "app", ignore=shutil.ignore_patterns("__pycache__", ".env"))
    shutil.copy2(BACKEND / "requirements.txt", TARGET)
    for folder in ("demo", "family-dashboard", "ops-dashboard"):
        shutil.copytree(ROOT / folder, TARGET / "static" / folder, ignore=shutil.ignore_patterns("_tmp", ".env"))
    print(f"Staged Lambda source in {TARGET}")


if __name__ == "__main__":
    stage_lambda_source()
