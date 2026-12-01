# Commit message hook

Before the editor opens, the hook looks at what you staged and pre-fills a message like
`scribble: update the roadmap`. Edit it or keep it. If you already wrote a message
(`git commit -m "..."`), or it is a merge, squash or amend, the hook does nothing.

## Install (once per clone)

macOS / Linux / Git Bash:

```bash
./tools/commit-hook/install.sh
```

Windows PowerShell:

```powershell
.\tools\commit-hook\install.ps1
```

Both just run `git config core.hooksPath tools/commit-hook/hooks`. Turn it off with
`git config --unset core.hooksPath`. Needs Python 3.9+ (it uses `backend/.venv` when present).

## Prefixes

| Prefix | Meaning | Chosen by rule when |
|---|---|---|
| `whack` | new feature | new code files (or the AI says so) |
| `unbreak` | bug fix | the AI says so; offline: "fix", "bug", "crash" in added lines |
| `polish` | UI / UX | only CSS, fonts, icons, `styles.ts` |
| `brainwave` | AI / ML | `backend/app/services/ai*`, `llm.py`, `providers/`, prompts |
| `experiment` | prototype | `demo/`, `prototypes/`, `experiments/`, notebooks |
| `blueprint` | architecture, build, refactoring | `.github/`, `package.json`, `requirements*.txt`, `template.yaml`, pure renames, code only removed |
| `scribble` | docs | only `.md` / `.txt` files or `docs/` |
| `tune` | performance | the AI says so; offline: "cache", "debounce", "faster" in added lines |
| `checkpoint` | tests | only test files (`tests/`, `test_*.py`, `*.test.ts`) |

**Mixed commits:** code that no rule covers decides the prefix; tests and docs lead only when
they are all that changed. Otherwise the category with the most changed lines wins. The other
categories are listed in the message body:

```
whack: let the family reply with a voice note

Also in this commit:
- checkpoint: test_family_questions.py
- scribble: README.md
```

## The AI model (optional)

Rules always pick the prefix when they can. The model is asked only to pick a prefix for code
the rules do not cover, and to write the description from the real diff. It uses AWS Bedrock,
like Nudi, set through environment variables:

| Variable | Example |
|---|---|
| `BEDROCK_MODEL_ID` | `amazon.nova-lite-v1:0` |
| `AWS_REGION` | `ap-southeast-2` |
| `AWS_BEARER_TOKEN_BEDROCK`, or `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`, or `AWS_PROFILE` | your credentials |
| `TOOLS_AI=off` | turns the model off |

With no key, no `boto3` or no internet, the hook still works: rules pick the prefix and the
description comes from the file names (`update main.py and test_api.py`).

**What is sent:** only the diff of text files, with key-like strings replaced by `[hidden]`,
at most 3,000 characters per file and 12,000 in all. `.env` files, keys and certificates,
`samconfig.toml`, databases and binary files are never sent.

## Files

| File | Job |
|---|---|
| `hooks/prepare-commit-msg` | Finds Python and runs `suggest.py`; always lets the commit go through |
| `staged.py` | Reads the staged files, line counts and a safe, capped diff |
| `classify.py` | The rules above |
| `suggest.py` | Builds and writes the message |
| `../shared/ai.py`, `../shared/safe_files.py` | Bedrock call with offline fallback; what may be sent |

Tests: `python -m pytest -q tools/tests`
