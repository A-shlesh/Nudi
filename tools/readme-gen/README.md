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

Rules find the facts; the AI model, when set up, only writes the wording.

1. **Stack** from `requirements.txt`, `package.json`, `template.yaml`, `manifest.json`,
   `Dockerfile` and `.github/workflows/`.
2. **Category** by scoring the stack, folder and file names, and words in the problem statement
   (all in [`rules.json`](rules.json)). Every category that scores 3 or more is kept, so a
   project can be several at once.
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
```

| Input | Default | What it does |
|---|---|---|
| `problem-statement` | `docs/PROBLEM.md` | Problem statement to read |
| `readme` | `README.md` | README to update |
| `model` | empty | AWS Bedrock model ID; empty means rules only |
| `aws-region` | `us-east-1` | Region for Bedrock |
| `mode` | `pr` | `pr` opens or updates a pull request; `commit` pushes to the current branch |
| `branch` | `readme-gen/update` | Branch for the pull request |
| `token` | `github.token` | Token used to push and open the pull request |

To use the model, pass the AWS credentials as step `env` from GitHub Secrets
(`AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`, or `AWS_BEARER_TOKEN_BEDROCK`). In this repo the
model ID and region come from the repository variables `BEDROCK_MODEL_ID` and `AWS_REGION`.

For `mode: pr`, turn on **Settings → Actions → General → Allow GitHub Actions to create and
approve pull requests**. Pull requests opened with the default token do not start other
workflows, so close and reopen the pull request to run CI on it.

## What is sent to the model

Only the problem statement (first 4,000 characters) and the facts the rules found: file paths,
stack names, feature names and the rules-only text of each section. No file contents. `.env`
files, keys and certificates, `samconfig.toml`, databases (`nudi.db`) and binary files are left
out of the file list entirely. A reply that does not fit (wrong shape, headings, markers) is
thrown away and the rules-only text is used instead.

## Run it locally

```bash
python tools/readme-gen/generate.py
```

Options: `--root`, `--readme`, `--problem`. With no `BEDROCK_MODEL_ID` it writes the rules-only
section, so it works offline.

## Demo page

[`demo/`](demo/) is a plain HTML/CSS/JS page: paste a public GitHub repository and a problem
statement, and see the detected type, stack and features, with the rendered section next to the
raw markdown. It uses the same `rules.json` (rules only, no model, nothing leaves the browser
except the requests to GitHub). Serve the folder and open the page:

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
| `demo/` | The demo page (`index.html`, `demo.css`, `demo.js`, `markdown.js`) |
