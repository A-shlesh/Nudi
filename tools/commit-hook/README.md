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

Both set `core.hooksPath`. Turn it off with `git config --unset core.hooksPath`.
Needs Python 3.9+ (it uses `backend/.venv` or `.venv` when present).

**Any other repository:** pass its folder, and the hook runs from this one:

```bash
./tools/commit-hook/install.sh ~/code/other-project
```

```powershell
.\tools\commit-hook\install.ps1 C:\code\other-project
```

## What you see

```
whack: add google login

Also in this commit:
- checkpoint: test_auth.py

# Suggested 'whack' using a best guess; no rule covers this code. Edit anything above, or empty it to cancel.
# Other prefixes: unbreak, polish, brainwave, experiment, blueprint, scribble, tune, checkpoint
```

The `#` lines say how the prefix was chosen (file rules, the AI model, or a best guess) and list
the other prefixes, so an unsure guess is easy to fix. Git removes them when you save.

## Prefixes

| Prefix | Meaning | Chosen by rule when |
|---|---|---|
| `whack` | new feature | new code files (or the AI says so) |
| `unbreak` | bug fix | the AI says so; offline: "fix", "bug", "crash" in added lines |
| `polish` | UI / UX | only CSS, fonts, icons, `styles.ts` |
| `brainwave` | AI / ML | `backend/app/services/ai*`, `llm.py`, `providers/`, `prompts/`, `ml/`, `training/`, `train*.py`, `predict*.py`, notebooks |
| `experiment` | prototype | `demo/`, `prototypes/`, `experiments/`, `playground/` |
| `blueprint` | architecture, build, refactoring | `.github/`, `package.json`, `requirements*.txt`, `template.yaml`, pure renames, code only removed |
| `scribble` | docs | only `.md` / `.txt` files or `docs/` |
| `tune` | performance | the AI says so; offline: "cache", "debounce", "faster" in added lines |
| `checkpoint` | tests | only test files (`tests/`, `test_*.py`, `*.test.ts`) |

**Mixed commits:** code that no rule covers decides the prefix; tests and docs lead only when
they are all that changed. Otherwise the category with the most changed lines wins. The other
categories are listed in the message body.

## The description

Written from what the diff actually changed, even with no AI key:

| Change | Description |
|---|---|
| New `googleLogin()` or `def google_login` | `add google login` |
| Edit inside `def fetch_bill` (fix / performance) | `fix fetch bill` / `speed up fetch bill` |
| New `## Installation guide` heading | `add installation guide to README.md` |
| Edit under `## Usage` | `update usage in USAGE.md` |
| New `.dashboard-header { }` | `improve dashboard header styles` |
| New `test_scam_payment_is_blocked` | `test scam payment is blocked` |
| Nothing recognisable | file names: `update main.py and api.py` |

## The AI model (optional)

Rules always pick the prefix when they can. With an API key, the model picks the prefix only for
code the rules do not cover, and writes the description from the real diff. It tries **Gemini**
first, then **Groq**; if neither answers, the offline description above is used.

| Setting | What it does |
|---|---|
| `GEMINI_API_KEY`, optional `GEMINI_MODEL` | Google Gemini (default `gemini-3.5-flash-lite`) |
| `GROQ_API_KEY`, optional `GROQ_MODEL` | Groq (default `qwen/qwen3.8-27b`) |
| `TOOLS_AI_ORDER` | Order to try, default `gemini,groq` |
| `TOOLS_AI=off` | Turns the model off |
| `TOOLS_ENV_FILE` | File to read these from |

The keys come from the environment, or else from `.env` or `backend/.env` in the repository
(the same keys Nudi uses). Only the names above are read from that file; nothing else in it is
touched.

**What is sent:** only the diff of text files, with key-like strings replaced by `[hidden]`,
at most 3,000 characters per file and 12,000 in all. `.env` files, keys and certificates,
`samconfig.toml`, databases and binary files are never sent. On Gemini's free tier, Google may
use what is sent to improve its products.

## Files

| File | Job |
|---|---|
| `hooks/prepare-commit-msg` | Finds Python and runs `suggest.py`; always lets the commit go through |
| `staged.py` | Reads the staged files, line counts and a safe, capped diff |
| `classify.py` | The prefix rules |
| `describe.py` | The description from the diff |
| `suggest.py` | Builds and writes the message, with the `#` note |
| `../shared/ai.py`, `providers.py`, `keys.py` | Gemini then Groq, keys from the environment or `.env`, offline fallback |
| `../shared/safe_files.py` | What may be sent |

Tests: `python -m pytest -q tools/tests`
