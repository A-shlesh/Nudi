<div align="center">

# Nudi

**A calm, safe helper beside every website, for older people and the family who looks out for them.**

[![Tests](https://github.com/A-shlesh/wHack-Nudi/actions/workflows/ci.yml/badge.svg)](https://github.com/A-shlesh/wHack-Nudi/actions/workflows/ci.yml)
[![Download](https://img.shields.io/github/v/release/A-shlesh/wHack-Nudi?label=download%20extension)](https://github.com/A-shlesh/wHack-Nudi/releases/latest)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Languages](https://img.shields.io/badge/languages-English%20%7C%20%E0%B2%95%E0%B2%A8%E0%B3%8D%E0%B2%A8%E0%B2%A1%20%7C%20%E0%A4%B9%E0%A4%BF%E0%A4%82%E0%A4%A6%E0%A5%80-0f5257)
[![wHACKiest 2026 finalist](https://img.shields.io/badge/wHACKiest%202026-Top%2070%20finalist-b8860b)](#hackathon)

**[Live demo](https://wfdorii6hf.execute-api.ap-southeast-2.amazonaws.com/demo/)** · **[Download the extension](https://github.com/A-shlesh/wHack-Nudi/releases/latest)** · **[Screenshots](#screenshots)**

</div>

> [!NOTE]
> **Finalist at wHACKiest 2026**, the national-level 24-hour hackathon by CodeRIT at Ramaiah Institute of Technology, Bengaluru (1–2 December 2026). Team **WhoisJSON** was one of **70 teams chosen from 1,314 registered teams** (4,319 participants) for the offline round, in **Track 2**. [More below](#hackathon).

**Nudi** (ನುಡಿ, Kannada for "speak") is a Chrome extension with a family dashboard. It sits next to any website, explains it in plain words, warns about fake websites and scams, and **always checks before money is spent**. When something looks wrong, a family member can help from their phone, from anywhere.

<p align="center">
  <img src="docs/screenshots/payment-stopped.png" alt="Nudi stops a ₹1,275 payment on a fake BESCOM bill website and lists the reasons in plain words" width="900">
  <br><sub>A fake BESCOM electricity bill website (a <a href="demo/bescom-scam.html">demo page</a>). Nudi stops the payment and says why in plain words.</sub>
</p>

---

## Contents

- [Hackathon](#hackathon)
- [Screenshots](#screenshots)
- [The problem](#the-problem)
- [What Nudi does](#what-nudi-does)
- [How it works](#how-it-works)
- [Tech stack](#tech-stack)
- [Quick start](#quick-start)
- [Deploy to AWS](#deploy-to-aws)
- [Observability](#observability)
- [Privacy and safety](#privacy-and-safety)
- [Accessibility](#accessibility)
- [Project structure](#project-structure)
- [Development](#development)
- [Team](#team)

## Hackathon

| | |
|---|---|
| **Event** | wHACKiest 2026, the national-level hackathon by CodeRIT (Dept. of CSE, Ramaiah Institute of Technology, Bengaluru) |
| **Result** | **Finalist**: one of 70 teams chosen for the 24-hour offline round from 1,314 registered teams and 4,319 participants |
| **Track** | Track 2 |
| **Team** | WhoisJSON |
| **Timeline** | Online ideathon on 26–27 Nov 2026 (602 teams took part) → 24-hour offline build on 1–2 Dec 2026 |

**Built in the 24 hours:**

- A working Chrome extension (Manifest V3 side panel) tried on fake BESCOM and KYC scam pages
- A FastAPI backend running on AWS (Lambda, API Gateway, DynamoDB, Bedrock), deployed during the event and still live
- A family dashboard for phones with Web Push, QR pairing and payment approvals
- English, Kannada and Hindi on screen and in the voice (ElevenLabs)
- A rule-based safety layer the AI cannot weaken, with more than 370 automated tests that run in CI on every change

**The main design decision:** the AI only *suggests*. Payment checks, scam blocking and the privacy filter are fixed rules, so a wrong or missing AI answer can never let money through. If every AI service is down, Nudi still works on its rules alone.

## Screenshots

Nudi running in Chrome on the real BESCOM website ([bescom.karnataka.gov.in](https://bescom.karnataka.gov.in/en)), the electricity supplier for Bengaluru.

| | |
|---|---|
| <img src="docs/screenshots/bescom-safe.webp" alt="Nudi side panel next to the BESCOM website says: This website looks safe. I did not find any tricks. karnataka.gov.in, trust 100 out of 100" width="440"> | <img src="docs/screenshots/bescom-show-me.png" alt="Nudi lists Online Bill Payment as choice 1 and highlights the Online Bill Payment link on the BESCOM page" width="440"> |
| **Website check:** the real government website, trust 100 out of 100. | **Show me where it is:** Nudi picks the main choices and highlights *Online Bill Payment* on the page. |
| <img src="docs/screenshots/bescom-kannada.png" alt="The same safe verdict shown in Kannada" width="440"> | <img src="docs/screenshots/bescom-hindi.png" alt="The same safe verdict shown in Hindi" width="440"> |
| **Kannada:** the whole panel, and the voice, in Kannada. | **Hindi:** the same panel in Hindi. |
| <img src="docs/screenshots/bescom-ask.png" alt="Ask a question box in the Nudi side panel, with a tip to right-click confusing words" width="440"> | <img src="docs/screenshots/family-connect-qr.png" alt="Family section with a QR code to scan with a phone camera, or a link to send on WhatsApp" width="440"> |
| **Ask a question:** typed or spoken, or right-click confusing words. | **Add family:** a QR code to scan, or a link to send on WhatsApp. |
| <img src="docs/screenshots/family-allow.png" alt="Nudi asks: Ashlesh wants to help you. Allow? with Allow and Don't allow buttons" width="440"> | <img src="docs/screenshots/family-dashboard.png" alt="Family dashboard on the helper's side: Question from Ajji, with buttons Wait, I'll call you; Yes, that's fine; No, don't do it" width="440"> |
| **Consent first:** the elder taps *Allow* before anyone can help. | **Family dashboard:** a question from Ajji, answered with one tap. |

## The problem

Older people in India are moving online for electricity bills, banking, government services and shopping, often alone. Pages are cluttered, timers rush them, paid extras are ticked without asking, and words like "KYC" or "convenience fee" are never explained. Fake "BESCOM bill" or "KYC update" websites look exactly like the real ones, and one wrong tap can empty a pension account.

Nudi is a calm helper beside the page that explains, warns, and stops a payment before it is too late, with the family one tap away.

## What Nudi does

### For the elder, in the side panel

| | |
|---|---|
| **Safety verdict** | "This website looks safe", "Be careful" or "This looks like a scam", with the reasons in plain words. Checks the website's age, lookalike brand names (BESCOM, SBI, HDFC…) and https. |
| **A few big choices** | The page becomes a short list of numbered actions, each with **Show me where it is**. |
| **Check before you pay** | Every payment, from Nudi or from the website's own Pay button, is checked first. **No** is the default. On a scam website the payment is blocked. |
| **Ask a question** | Typed or spoken. Nudi answers, highlights the right button on the page, and asks **"Shall I open it for you?"** |
| **Explain this** | Select confusing words, right-click, and get a simple explanation. |
| **Sneaky extras** | **Remove it for me** unticks pre-ticked add-ons such as a ₹99 "protection plan". |
| **Voice** | Reads everything aloud, and understands spoken commands such as "option two", "yes" or "read again". |
| **Three languages** | English, Kannada and Hindi, on screen and in the voice. |

### For the family, on their phone

| | |
|---|---|
| **Connect in seconds** | The elder taps **Add family** and shows a QR code or sends a WhatsApp link. The helper joins, and the elder taps **Allow**. There are no codes to read out, because that is how OTP scams work. Any number of family members can join. |
| **Approve or block payments** | Risky payments go to everyone connected. The first answer decides, and the others see who answered. |
| **Answer questions** | **Ask family** sends her question with the website name. One-tap replies: **Wait, I'll call you**, **Yes, that's fine**, **No, don't do it**. After "No", Nudi offers to close the page. |
| **Phone notifications** | The phone buzzes for new requests, even with the dashboard closed (Web Push). |
| **Safety net** | Family can block websites, set a spending limit and make Nudi stricter. Ajji accepts each change, and only family can loosen it. **Report this website** links to India's cybercrime portal and the 1930 helpline. |
| **What Nudi stopped** | The full history of scam websites and stopped payments. Red for stopped, amber for "paid after a warning". Tap an item for the reasons. A helper who joins later still sees the earlier history. |
| **Weekly note** | A short, warm summary of the week, written from the week's numbers. |

### Safety by design

The AI only **suggests**. The things that protect money are **fixed rules** the AI cannot change: the payment check, scam blocking, the website trust check and the privacy filter. The AI can make a decision stricter, never softer, and a person always makes the final call. If every AI service is down, Nudi keeps working on its own rules.

## How it works

```mermaid
flowchart LR
  subgraph Chrome["Chrome extension"]
    page["Content script<br/>reads the page safely<br/>payment guard"]
    panel["Side panel<br/>verdict, choices, ask, family"]
    worker["Background worker<br/>talks to the backend"]
    page <--> panel
    panel <--> worker
  end
  subgraph AWS["AWS (ap-southeast-2)"]
    api["API Gateway"]
    lambda["Lambda<br/>FastAPI + Mangum"]
    db[("DynamoDB<br/>families, events,<br/>approvals, questions")]
    bedrock["Bedrock<br/>Nova Lite"]
    api --> lambda
    lambda <--> db
    lambda --> bedrock
  end
  worker <--> api
  lambda --> rdap["RDAP<br/>domain age"]
  lambda -. Web Push .-> phone["Family dashboard<br/>on a phone"]
  phone <--> api
```

1. When the side panel opens, the content script reads the page. It skips private fields and hides private numbers.
2. The backend checks the website (age, lookalike brands, https). The AI simplifies the page and gives **one decision**: `watch`, `ask_family` or `block`, with reasons. The reply is checked against a Pydantic model; a reply that does not fit is thrown away.
3. The side panel shows the verdict and choices. The payment guard stays on in every tab.
4. Family Connect, approvals, questions and history are stored in DynamoDB (SQLite locally). The dashboard is plain HTML/JS served by the same Lambda.

**AI providers**, tried in order (`AI_ORDER`), each skipped if not set up: **Ollama** (local, nothing leaves the laptop), **Gemini**, **Groq**, **AWS Bedrock**. If none answer, Nudi uses its offline rules. Voice uses **ElevenLabs** when a key is set, otherwise the browser's own voice.

## Tech stack

| Layer | Technology |
|---|---|
| Extension | TypeScript, Chrome Manifest V3 (side panel, content scripts), esbuild |
| Backend | Python 3.12, FastAPI, Pydantic, httpx |
| AI | Amazon Bedrock (Nova Lite), Gemini, Groq, Ollama, with offline rules as the fallback |
| Voice | ElevenLabs or browser speech, Chrome speech recognition |
| Data | Amazon DynamoDB (cloud), SQLite (local) |
| Hosting | AWS Lambda + API Gateway (HTTP API) via AWS SAM, with Mangum as the adapter |
| Notifications | Web Push (VAPID) with a service worker |
| Dashboard | Plain HTML, CSS and JavaScript (installable on a phone) |
| CI | GitHub Actions: tests, release packaging, README overview |

## Quick start

There are two ways to run Nudi:

| | **Option A: Hosted (AWS)** | **Option B: On your laptop** |
|---|---|---|
| Best for | Trying Nudi, judges, demos | Development, working offline |
| You install | Only the extension | Python, Node and the extension |
| Backend | Already running on AWS | Runs on your laptop (`localhost:8787`) |
| AI and voice | Set up by the team | Your own keys in `backend/.env`, or offline rules with no keys |
| Family on a phone | From anywhere | Same Wi-Fi only |

### Option A: Hosted (AWS)

Nothing to set up except Chrome.

1. Download `nudi-extension-….zip` from the [latest release](https://github.com/A-shlesh/wHack-Nudi/releases/latest) and unzip it.
2. Open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked**, and choose the unzipped folder. Pin Nudi to the toolbar.
3. Open the demo link from the release page and click the Nudi icon (or press **Alt+Shift+N**).
4. For the family part, tap **Add family** in Nudi and scan the QR code with any phone.

To host your own copy, see [Deploy to AWS](#deploy-to-aws).

### Option B: On your laptop

You need **Google Chrome**, **Python 3.11+** and **Node 18+**.

**1. Add your keys (optional)**

```powershell
copy backend\.env.example backend\.env     # macOS / Linux: cp backend/.env.example backend/.env
```

Fill in the services you have. With no keys at all, Nudi still works using its offline rules and the browser's voice.

| Service | Settings in `backend/.env` |
|---|---|
| Gemini | `GEMINI_API_KEY`, optional `GEMINI_MODEL` |
| Groq | `GROQ_API_KEY`, optional `GROQ_MODEL` |
| AWS Bedrock | AWS credentials, `AWS_REGION`, `BEDROCK_MODEL_ID` |
| Ollama (local AI) | `OLLAMA_MODEL`, optional `OLLAMA_URL` |
| ElevenLabs voice | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, optional `ELEVENLABS_MODEL_ID` |
| Order | `AI_ORDER` (default `ollama,gemini,groq,bedrock`) |

If a service fails while running, Nudi falls back quietly to the next one.

**2. Start the backend**

```powershell
.\start.ps1          # Windows (or double-click start.bat)
./start.sh           # macOS / Linux
```

The first run sets everything up. Keep the window open, then check http://localhost:8787/health.

**3. Build and load the extension**

```powershell
cd extension
npm install
npm run build        # prints "Backend: http://localhost:8787"
```

Open `chrome://extensions`, turn on **Developer mode**, click **Load unpacked**, and choose `extension/dist`. The release zip is built for the hosted backend, so for this option build it yourself. If the build prints an AWS address, delete `extension/backend-url.txt` and build again.

**4. Try the demo pages**

| Page | What to try |
|---|---|
| http://localhost:8787/demo/ | Normal bill page: **Show me where it is**, **Remove it for me**, ask "How much do I pay?", then **Pay** |
| http://localhost:8787/demo/bescom-scam.html | Fake BESCOM website: scam verdict, payment blocked, **Ask family first** |
| http://localhost:8787/demo/kyc-scam.html | Fake KYC update page |
| http://localhost:8787/dashboard/ | Family dashboard |
| http://localhost:8787/ops/ | Live monitoring: traffic, errors, latency, active devices |

To use the dashboard on a phone, start with `.\start.ps1 -Lan` (or `./start.sh --lan`) with the phone on the same Wi-Fi, tap **Add family**, and scan the QR code. For a stage demo, set `NUDI_DEMO_FAMILY=1` in `backend/.env`: a helper is already connected and their dashboard link is printed in the terminal.

## Deploy to AWS

The [SAM template](template.yaml) creates an HTTP API, one Lambda function (FastAPI) and four on-demand DynamoDB tables. With no traffic it costs nothing; Bedrock is billed per use.

You need the AWS CLI with credentials (`aws configure`), the AWS SAM CLI, Python 3.12, and model access to **Amazon Nova Lite** in your region.

```powershell
# 1. Stage the dashboard and demo pages into the Lambda source, then build
python backend/scripts/copy_static.py
sam build

# 2. Phone notifications (once): keep the output private, never commit it
python tools/generate-push-keys.py

# 3. Deploy (review the change set before confirming)
sam deploy --stack-name nudi --region ap-southeast-2 --resolve-s3 `
  --capabilities CAPABILITY_IAM --confirm-changeset `
  --parameter-overrides BedrockModelId=amazon.nova-lite-v1:0 `
  PushPublicKey=<public> PushPrivateKey=<private> PushSubject=https://<your-api-host> `
  OpsKey=<a long random string>
```

**Shortcut:** `.\tools\deploy-aws.ps1` does steps 1 and 3 with the same AI, voice and notification settings, and the `/ops/` access key (`NUDI_OPS_KEY`), as `backend\.env` (keys are read, never printed). It shows the change set first; run it again with `-Apply` to deploy.

SAM prints **ApiUrl**, **DashboardUrl**, **OpsDashboardUrl** and **CloudWatchDashboardUrl**. Build the extension against the cloud backend:

```powershell
"https://<id>.execute-api.ap-southeast-2.amazonaws.com" | Out-File -Encoding ascii extension/backend-url.txt
cd extension; npm run build    # prints "Backend: https://…"
```

`extension/backend-url.txt` is not committed. Delete it and rebuild to go back to `localhost`.

> [!IMPORTANT]
> Pass the three `Push*` values and `OpsKey` on **every** deploy. A deploy without them turns notifications off. `PushSubject` must be a `mailto:` address or a bare `https://` host with no path. Deleting the stack deletes the DynamoDB tables and all family data.

## Observability

Every request the backend serves is measured, and the numbers are live at **`/ops/`**. Nothing is simulated or typed in: the only way a number changes is a real request.

| Signal | How it is measured |
|---|---|
| **Request traffic** | Requests in the last minute, plus a requests-per-minute chart |
| **Errors** | Failed requests (4xx and 5xx, shown apart) and the error rate |
| **Latency** | Average and **P95** response time, overall, per minute and per endpoint |
| **Active devices** | Distinct devices seen in the last 5 minutes, split into extension, family dashboard and browser |

Also on the page: an overall health status (healthy, degraded, down), a live request log where new requests flash, and a per-endpoint table. It refreshes every 2 seconds. You can choose the time range and show or hide background polling, so people's actions stand out.

How it works:

1. A small middleware ([`backend/app/metrics.py`](backend/app/metrics.py)) times every request and records the method, the **route pattern** (for example `/family/{family_id}/feed`, never the real path, so no ids or tokens are stored), the status and the latency.
2. The extension and the family dashboard send a random install id (`X-Nudi-Device`). The backend stores only a hash of it. Other clients are counted by a hash of their IP address and browser.
3. Rows are stored in SQLite locally, and in a DynamoDB table on AWS that deletes rows after two days. Lambda runs several copies at once, so counters kept in memory would be wrong.
4. On Lambda, each request is also written to the logs in CloudWatch Embedded Metric Format. The **Nudi-Observability** CloudWatch dashboard in the template shows the same four signals, alongside API Gateway's and Lambda's own metrics.

On AWS, set `OpsKey` and open the dashboard as `https://<api>/ops/#key=<OpsKey>`. The key is kept for the browser session and removed from the address bar. The dashboard's own requests are not counted.

## Privacy and safety

- **Never read:** password, OTP, PIN, CVV, card, account, IFSC, UPI and Aadhaar fields are skipped, including their labels. Nothing a user types is sent.
- **Numbers hidden:** long numbers, card-like numbers and IFSC codes become `[hidden]`, in the browser and again on the server.
- **Addresses trimmed:** page addresses are sent without the query string or `#` part. Only the domain goes to `rdap.org` for the age check.
- **Consent first:** the elder taps **Allow** for each helper, and can pause sharing or remove anyone at any time.
- **What family sees:** payment and website requests (domain, amount, reasons), questions she chooses to send, warning levels, and the "What Nudi stopped" list. Nothing from forms, and no passwords or codes.
- **Invites:** single-use random links that expire after 10 minutes. The secret sits after the `#`, so it never reaches server logs.
- **AI:** only filtered text is sent. With Ollama nothing leaves the computer. Gemini's free tier may use requests to improve Google's products, so use Ollama, a paid tier or Bedrock for real users.
- **Speech:** Chrome's speech recognition sends audio to Google. It listens only while the Talk button is active.

## Accessibility

- **Atkinson Hyperlegible** font (Braille Institute), at least 18px, with three sizes that are remembered
- At least **7:1 contrast** (WCAG AAA) and **56px** touch targets
- Full keyboard use: **Alt+Shift+N** opens Nudi, **Escape** closes dialogs, with a thick focus ring
- Real headings, labelled buttons and `role="status"` announcements for screen readers
- No flashing or gradients; animations stop when the system asks for reduced motion
- A side panel, not an overlay: Nudi never covers the website

## Project structure

```
extension/          Chrome extension (TypeScript)
  src/sidepanel.ts    side panel: verdict, choices, ask, family
  src/content.ts      page reader and payment guard, in every tab
  src/background.ts   background worker: the only part that calls the backend
  src/lib/            UI parts, privacy filter, voice, translations (en, kn, hi)
backend/            FastAPI app (runs locally or on Lambda)
  app/main.py         routes: simplify, ask, explain, trust, voice
  app/family.py       Family Connect, approvals, questions, history
  app/safety_net.py   blocklist, spending limit, stricter settings
  app/push.py         Web Push notifications
  app/metrics.py      request monitoring for the /ops/ dashboard
  app/trust/          domain age, lookalike brands, https
  tests/              pytest suite
family-dashboard/   Family dashboard (plain HTML/CSS/JS, served at /dashboard/)
ops-dashboard/      Live monitoring dashboard (plain HTML/CSS/JS, served at /ops/)
demo/               Demo pages: a normal bill, a fake BESCOM website, a KYC scam
template.yaml       AWS SAM template
tools/              Commit message hook, README generator, push key generator
docs/               Code tour, problem statement, roadmap and feature plans
```

## Development

```powershell
cd backend;   .venv\Scripts\python -m pytest -q      # backend tests
cd extension; npm run typecheck; npm run build        # extension checks
```

CI runs both on every pull request. New to the code? Start with the [code tour](docs/CODE-TOUR.md): what happens step by step, and where to change common things. Plans and decisions are in [`docs/`](docs/): [problem statement](docs/PROBLEM.md), [roadmap](docs/ROADMAP.md) and [Family Connect](docs/FAMILY-CONNECT.md).

**Repository tools:** a [commit message hook](tools/commit-hook/README.md) that suggests prefixed messages (`./tools/commit-hook/install.sh`), and a [README generator](tools/readme-gen/README.md) GitHub Action that keeps the **Project overview** below up to date. The overview is written between the `readme-gen` markers; the rest of this README is edited by hand.

<!-- readme-gen:start -->
## Project overview

**Type:** Web app, Fintech, AI / ML, Developer tool  
**Built with:** Python, AWS SDK (boto3), FastAPI, httpx, Mangum, Chrome extension, Node.js, esbuild, TypeScript, AWS SAM, GitHub Actions

<sub>This section is refreshed automatically when the code changes. Edit the rest of the README by hand.</sub>

### Features

- Payment checks before money is spent
- Website trust check
- Scam warnings
- Privacy filter
- Voice: read aloud and talk
- Several languages
- Family sharing
- Dashboard
- Clarifying questions
- Plain-word explanations
- Works offline
- History
- Git hook that suggests prefixed commit messages
- GitHub Action that keeps the README overview up to date
- AWS deployment
- Automated checks on GitHub

### Architecture

| Folder | Files | Mostly |
|---|---|---|
| `.github/` | 3 | YAML |
| `backend/` | 72 | Python |
| `demo/` | 3 | HTML |
| `docs/` | 5 | Markdown |
| `extension/` | 61 | TypeScript, JavaScript |
| `family-dashboard/` | 9 | JavaScript, HTML |
| `ops-dashboard/` | 3 | HTML, CSS |
| `tools/` | 40 | Python, JavaScript |

### Install

```bash
pip install -r backend/requirements.txt
(cd extension && npm install)
./tools/commit-hook/install.sh
```

### Usage

```bash
./start.sh
(cd extension && npm run build)
(cd extension && npm run watch)
(cd extension && npm run typecheck)
(cd extension && npm run package)
```

### Use case

Older people in India are moving online for electricity bills, banking, government services and shopping, often alone. Websites are cluttered and written for confident users: timers rush them, paid extras are ticked without asking, and words like "KYC", "convenience fee" or "auto-debit" are never explained. Fake "BESCOM bill" or "KYC update" websites look exactly like the real ones, and one wrong tap on a payment can empty a pension account. Many also read Kannada or Hindi more comfortably than English.

### Transaction flow

- `extension/src/lib/paymentGuard.ts`

### Security

- `backend/app/domain_trust.py`
- `backend/app/privacy.py`
- `backend/app/trust/https_check.py`
- `backend/app/trust/lookalike.py`
- `extension/src/lib/sanitize.ts`
- Kept out of git: `.env`, `backend/nudi.db`, `samconfig.toml`

### Models

- Providers: Bedrock, Gemini, Groq, Ollama
- Chosen with: `BEDROCK_MODEL_ID`, `ELEVENLABS_MODEL_ID`, `GEMINI_MODEL`, `GROQ_MODEL`, `OLLAMA_MODEL`

### Datasets

- `docs/samples/ahara-snapshot.json`

### Metrics

- 362 automated tests in 38 files
- Checked on every change by: ci.yml, readme.yml, release.yml

### Commands

```bash
./start.sh
(cd extension && npm run build)
(cd extension && npm run watch)
(cd extension && npm run typecheck)
(cd extension && npm run package)
```

### Integrations

- `.github/workflows/ci.yml`
- `.github/workflows/readme.yml`
- `.github/workflows/release.yml`
- `tools/readme-gen/action.yml`
- `tools/commit-hook/hooks/`
<!-- readme-gen:end -->

## Team

Built by team **WhoisJSON** at [wHACKiest 2026](#hackathon), where Nudi was one of the 70 finalists.

## License

[MIT](LICENSE). The Atkinson Hyperlegible font is used under the SIL Open Font License.
