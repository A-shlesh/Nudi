# README generator

A GitHub Action that keeps a **Project overview** section in the README up to date with the
code. It reads the problem statement and the repository, works out what kind of project it is,
and writes the section between two markers:

```markdown
<!-- readme-gen:start -->
...refreshed automatically...
<!-- readme-gen:end -->
```

Everything outside the markers is never changed. On the first run the markers are added just
before the `## Team`, `## Licence` or `## Contributing` heading (or at the end).

## How it decides

Rules find the facts; the AI model, when a key is set up, only writes the wording.

1. **Stack** from `requirements.txt`, `package.json`, `template.yaml`, `manifest.json`,
   `Dockerfile` and `.github/workflows/`.
   The repository's main language is always listed first.
2. **Category** by scoring the stack, folder and file names, and words in the problem statement
   (all in [`rules.json`](rules.json)). Every category that scores 3 or more is kept, so a
   project can be several at once. If none reaches 3, the best-scoring one is used.
   With no problem statement, the first paragraphs of the existing README stand in for it.
3. **Sections** for each category, combined without repeats:

| Category | Sections |
|---|---|
| Web app | Features, Architecture, Install, Usage |
| AI / ML | Models, Datasets, Metrics |
| Fintech | Use case, Transaction flow, Security |
| Developer tool | Install, Commands, Integrations |

Nudi is a web app, fintech and AI project at once, so its overview has all three sets.

## Use it in any repository

```yaml
# .github/workflows/readme.yml
name: README
on:
  push:
    branches: [main]
    paths: ["src/**", "docs/PROBLEM.md"]   # never README.md, so the update does not loop
  workflow_dispatch:
permissions:
  contents: write
  pull-requests: write
jobs:
  readme:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: A-shlesh/wHack-Nudi/tools/readme-gen@main
        env:                                  # optional: lets the AI write the wording
          GEMINI_API_KEY: ${{ secrets.GEMINI_API_KEY }}
          GROQ_API_KEY: ${{ secrets.GROQ_API_KEY }}
```

| Input | Default | What it does |
|---|---|---|
| `problem-statement` | `docs/PROBLEM.md` | Problem statement to read |
| `readme` | `README.md` | README to update; created (title, use case, section) when missing |
| `mode` | `pr` | `pr` opens or updates a pull request; `commit` pushes to the current branch |
| `branch` | `readme-gen/update` | Branch for the pull request |
| `token` | `github.token` | Token used to push and open the pull request |

**AI keys (optional).** Add `GEMINI_API_KEY` and/or `GROQ_API_KEY` as repository secrets
(Settings → Secrets and variables → Actions) and pass them as `env`, as above. Gemini is tried
first, then Groq; `GEMINI_MODEL`, `GROQ_MODEL` and `TOOLS_AI_ORDER` can be set the same way.
With no key, or if both fail, the rules-only section is written.

For `mode: pr`, turn on **Settings → Actions → General → Allow GitHub Actions to create and
approve pull requests**. Pull requests opened with the default token do not start other
workflows, so close and reopen the pull request to run CI on it.

## What the AI does

Each section has a short guide (in `sections.py`), for example "the steps a payment goes through,
as a numbered list" for Transaction flow. The model gets the guide, the facts the rules found and
the problem statement, and explains them for a new reader. It must keep every command, table and
file name exactly as found and never invent anything.

**What is sent:** only the problem statement (first 4,000 characters) and those facts: file paths,
stack names, feature names and the rules-only text. No file contents. `.env` files, keys and
certificates, `samconfig.toml`, databases (`nudi.db`) and binary files are left out of the file
list entirely. A reply that does not fit (wrong shape, headings, markers) is thrown away and the
rules-only text is used instead.

## Run it locally

```bash
python tools/readme-gen/generate.py
```

Options: `--root`, `--readme`, `--problem`. Keys come from the environment, or else from `.env`
or `backend/.env` (only the AI key names are read). With no key it writes the rules-only
section, so it works offline.

## Demo page

[`demo/`](demo/) is a plain HTML/CSS/JS dashboard for trying the rules on any public GitHub
repository:

- Paste a repository (or click an example) and, optionally, a problem statement.
- See the project type, file count, technologies and features at a glance.
- **How the type was decided:** the points each type scored against the line of 3.
- The README section side by side as rendered markdown and raw text, with Copy and Download.
- Light and dark themes (follows the system, or the toggle), works on a phone, with loading
  placeholders and plain error messages (bad address, private repo, GitHub's hourly limit, no internet).

It uses the same `rules.json` and runs the rules only, in the browser. Nothing leaves the
browser except the requests to GitHub and the Inter / JetBrains Mono fonts from Google Fonts.

**Improve wording with AI** (optional): sends the problem statement and the rules' draft to the
Nudi backend (`POST /readme/improve`, default `http://127.0.0.1:8787`, or `?backend=<url>` in the
page address). The backend's AI rewords the sections; the type, stack and features stay as the
rules found them, and the AI key never reaches the browser. Tap again to see the rules' version.

On Windows, double-click `tools/readme-gen/open-demo.bat`: it starts the server and opens
the browser (close its window to stop). Anywhere else:

```bash
cd tools/readme-gen
python -m http.server 8799
```

Then open http://localhost:8799/demo/. GitHub allows about 60 requests an hour per network
without signing in; the page says so if the limit is reached.

## Files

| File | Job |
|---|---|
| `action.yml` | The reusable composite action |
| `rules.json` | Stack, category and feature rules (the demo page reads it too) |
| `detect.py` | Category, stack and features from the files |
| `sections.py` | Section templates and their rules-only text |
| `merge.py` | Writes only between the markers |
| `generate.py` | Entry point: detect, write, merge |
| `publish.sh` | Opens the pull request or commits |
| `demo/` | The demo page: `index.html`, `demo.css`, `demo.js` (page), `detect.js` (rules), `markdown.js`, `improve.js` (AI rewording via the Nudi backend) |
