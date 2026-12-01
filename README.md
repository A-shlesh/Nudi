# Nudi

[![Tests](https://github.com/A-shlesh/wHack-Nudi/actions/workflows/ci.yml/badge.svg)](https://github.com/A-shlesh/wHack-Nudi/actions/workflows/ci.yml)
[![Download](https://img.shields.io/github/v/release/A-shlesh/wHack-Nudi?label=download%20extension)](https://github.com/A-shlesh/wHack-Nudi/releases/latest)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

**Nudi** (ನುಡಿ, Kannada for "speak") sits next to any website in Chrome and helps elderly people use it safely: it makes the page simple, spots fake websites and scams, and **always checks before money is spent**, with family help one tap away.

![Nudi stopping a payment on a fake BESCOM bill website](docs/images/nudi-scam-blocked.png)

## The problem

Older people in India are moving online for bills, banking and shopping, often alone. Pages are cluttered, timers rush them, extras are ticked without asking, and fake "BESCOM" or "KYC update" websites look exactly like the real ones. One wrong tap can empty a pension account. Nudi is a calm helper beside the page that explains, warns, and stops a payment before it is too late.

## Try it in 5 minutes

You need **Google Chrome** and **Python 3.11+** ([download](https://www.python.org/downloads/); on Windows tick "Add python.exe to PATH"). No API keys needed.

1. **Get the extension:** download `nudi-extension-….zip` from the [latest release](https://github.com/A-shlesh/wHack-Nudi/releases/latest) and unzip it.
2. **Add it to Chrome:** open `chrome://extensions`, turn on **Developer mode** (top right), click **Load unpacked**, and pick the unzipped folder. Pin Nudi to the toolbar.
3. **Start the Nudi helper:** download or clone this repo, then double-click **`start.bat`** (Windows) or run **`./start.sh`** (macOS/Linux). Keep that window open.
4. **Open the demo pages** and click the Nudi icon (or press **Alt+Shift+N**):
   - Normal bill page: http://localhost:8787/demo/
   - Fake BESCOM website: http://localhost:8787/demo/bescom-scam.html
5. **Try, in order:** "Show me where it is" → "Remove it for me" (₹99 extra) → "Ask a question" → **Pay** on the bill page → **Pay** on the fake website (blocked) → select words, right-click → **Explain this with Nudi**.

Family Link: open http://localhost:8787/dashboard/ in a second window (or on a phone with `start.bat -Lan` / `./start.sh --lan`) and follow [Family Link](#3-try-the-demo) below.

Nudi also works on normal websites (try a shop product page), except Chrome's own pages and PDFs.

## What Nudi does

| | |
|---|---|
| ![Safety verdict and big simple choices](docs/images/nudi-bill-page.png) | ![Reasons in plain words, including what the AI noticed](docs/images/nudi-why.png) |
| **A calm verdict and a few big choices** next to the page | **"Why?"** in plain words; the AI can add warnings, never remove them |
| ![Sneaky extra removed in one tap](docs/images/nudi-remove-extra.png) | ![Check before you pay, with No as the default](docs/images/nudi-payment-check.png) |
| **"Remove it for me"** unticks a ₹99 extra nobody asked for | **"Check before you pay"**: the amount in large text, "No" is the default |
| ![Fake BESCOM website: trust score 0](docs/images/nudi-scam-verdict.png) | ![Explain this with Nudi](docs/images/nudi-explain.png) |
| **Fake website check:** 9 days old, copies the BESCOM name, trust 0/100 | **"Explain this with Nudi"**: right-click any confusing words |

<p align="center"><img src="docs/images/nudi-family-dashboard.png" alt="Family dashboard on a phone: payment request with Approve and Block, and the weekly note" width="320"></p>
<p align="center"><b>Family Link:</b> Sushant gets the request on his phone with the amount and Nudi's reasons, and taps <b>Approve</b> or <b>Block</b>.</p>

## Why rule-based and human-in-the-loop

The AI only **suggests**: summaries, choices, extra warnings, explanations. The things that protect money are **fixed rules** the AI cannot change: the payment check, scam blocking, the website trust check and the privacy filter. The AI can make a decision *stricter*, never softer, and a person (the elder, or their family) always makes the final call. If every AI service is down, Nudi keeps working on its own rules.

## Everything Nudi does

- **Checks the website itself**: how old it is, whether it pretends to be a bank or brand (BESCOM, SBI, HDFC…), and whether it uses https
- **Shows a safety verdict**: "This website looks safe", "Be careful", or "This website looks like a scam", with the reasons in plain words
- **Turns the page into a few big, numbered choices**, each with **"Show me where it is"** (dims the page and points at the real button)
- **Warns about scams and dark patterns**: fake countdowns, prize scams, KYC tricks, items added without asking
- **"Remove it for me"**: unticks sneaky pre-ticked extras (protection plans, donations) in one tap
- **Ask Nudi**: "How much do I pay?", "When is it due?", "Is this page safe?" (typed, tapped or spoken)
- **"Explain this with Nudi"**: select confusing words on any page (KYC, convenience fee, auto-debit), right-click, and get a simple explanation
- **AI second opinion**: the AI can add scam warnings Nudi's rules missed (marked "AI noticed"), but it can never approve a payment or remove a warning
- **One clear decision per page**: **watch** (normal check), **ask family** (check with family before paying) or **block** (looks like a scam). The verdict says what will happen if you pay, and why. Nudi's rules decide first; the AI can only make the decision stricter.
- **Talk to Nudi**: "option two", "pay the bill", "read again"
- **Reads everything aloud**, slowly, with bigger text on request
- **Always checks before any payment**, whether you tap Nudi's choice or the website's own "Pay" button. On a scam website, payment is **blocked**.
- **Your money, your choice**: on a blocked or risky page there is a small **"I understand the risk. Let me pay anyway."** Nudi reads the reasons again, says "if someone on the phone is telling you to pay, hang up", waits **15 seconds**, and then the button must be **held for 3 seconds**. The family is told afterwards.
- **"I think this website is fine"**: undo a wrong warning. With Family Link, Sushant checks it on his phone (**Yes, it is fine** / **No, keep warning**). Without Family Link, you can do it yourself on a "Be careful" website; a scam-level website always needs a family member.
- **What Nudi stopped**: a list of every scam website seen, every payment stopped and every "pay anyway", with the reasons and a risk level (High risk / Some risk). Kept on this computer only.
- **Family Link**: a family member can check payments and websites from their phone. "Ask Sushant first" sends a request (amount, website, reasons) to his phone, which buzzes; Sushant reads it and taps **Approve** or **Block**. The dashboard is silent on purpose: family members read it.
- **Weekly note for the family**: the dashboard shows a short, warm summary of the week ("Ajji used Nudi for 4 tasks; Nudi stopped 1 risky payment…"), written by the AI from the week's numbers
- **Never sends passwords, OTPs, card numbers or bank details.** Those fields are skipped inside the browser.

> This is a hackathon prototype, not a finished product.

## Designed for accessibility

- **Atkinson Hyperlegible** font, designed by the Braille Institute for people with low vision (shipped inside the extension, OFL licence)
- **18px or larger text**, with three sizes (Large / Larger / Largest) that are remembered across websites
- **At least 7:1 contrast** for all text (WCAG AAA)
- **Large targets**: every button is at least 56px tall and has a "pressable" bottom edge
- **Keyboard friendly**: a thick yellow focus highlight, **Alt+Shift+N** to open, **Escape** to close
- **Screen reader friendly**: real headings, labelled buttons, and spoken status updates (`role="status"`)
- **Calm by default**: no gradients or flashing; animations turn off when the computer asks for reduced motion
- **Safe default**: in the payment check, the big button is **"No, do not pay"**
- **Side panel, not an overlay**: Nudi never covers the website

---

## How it works

```mermaid
flowchart LR
  subgraph Chrome
    page["Website tab<br/>content script:<br/>reads the page safely<br/>payment guard"]
    panel["Side panel<br/>verdict, choices,<br/>ask, talk, Family"]
    worker["Background worker<br/>only part that calls the helper"]
    page <--> panel
    panel <--> worker
  end
  subgraph Helper["Nudi helper (FastAPI)"]
    simplify["/simplify, /ask, /explain"]
    trust["/trust<br/>age, lookalike, https"]
    family["/family, /approvals<br/>SQLite locally, DynamoDB on AWS"]
  end
  worker <--> simplify
  worker <--> trust
  worker <--> family
  simplify --> ai["AI: Ollama, Gemini, Groq<br/>then offline rules"]
  trust --> rdap["rdap.org<br/>domain age"]
  family <--> phone["Family dashboard<br/>on a phone"]
```

| Part | Where | What it does |
|---|---|---|
| Side panel | `extension/src/sidepanel.ts` | Draws Nudi next to the page; follows tab changes |
| Page script | `extension/src/content.ts` | Reads the page when asked; runs choices; payment guard on every page |
| Page reader | `extension/src/lib/pageReader.ts` | Lists buttons, links and safe fields; leaves out ads |
| Privacy filter | `extension/src/lib/sanitize.ts` | Skips private fields, hides private numbers |
| Payment guard | `extension/src/lib/paymentGuard.ts` | "Check before you pay"; blocks on scam sites; "Ask Sushant first" |
| Family Link | `extension/src/lib/familyHelp.ts`, `familyPanel.ts`, `familyClient.ts` | Questions, replies, calls, pairing, events and approvals |
| Panel parts | `extension/src/lib/panelParts.ts`, `controls.ts`, `askBox.ts` | Header, verdict, choices, notices, controls |
| Look and feel | `extension/src/lib/styles.ts`, `icons.ts`, `fonts.ts` | Design system, logo, icons, font |
| Backend address | `extension/src/config.ts` | The ONE place to switch between localhost and AWS |
| API | `backend/app/main.py` | All routes |
| Domain trust | `backend/app/domain_trust.py`, `backend/app/trust/` | Age (RDAP), lookalike brands, https, score |
| Family Link API | `backend/app/family.py`, `backend/app/storage.py` | Pairing, events, approvals, questions and feed in SQLite or DynamoDB |
| Family dashboard | `family-dashboard/` | Plain HTML/CSS/JS, served at `/dashboard/` |
| AWS | `template.yaml`, `backend/app/lambda_handler.py` | SAM template and Lambda entry point |

## AI: free options only, offline rules last

Nudi tries the AI services in order and skips any that are not set up. All of them are free to start with:

1. **Ollama** on this computer (no key, no internet; **page text never leaves the laptop**)
2. **Gemini** (free tier)
3. **Groq** (free limits)
4. **AWS Bedrock** (optional, paid)

If none answer, Nudi uses its own offline rules. So the demo never breaks.

The AI is used for: page summaries and choices, extra scam warnings, the payment decision, Ask Nudi, "Explain this", and the family weekly note.

**Structured decisions.** The AI's page reply must include one decision, `watch`, `ask_family` or `block`, with short reasons. It is checked against a Pydantic model; a reply that does not fit is thrown away, never guessed at. A stricter decision with no reasons is also thrown away, because the person must always see *why*.

**Human-in-the-loop, rule-based safety.** The AI only *suggests*. The payment check, scam blocking, the website trust check and the privacy filter are fixed rules the AI cannot change: it cannot approve a payment, mark a Pay button as "not a payment", or remove a rule's warning. A person always makes the final call.

## Mock mode (works with no keys)

Every outside service has a mock. With an empty `.env`:

- **AI**: a rule-based simplifier picks the main buttons, simple rules answer questions, and a small glossary explains common words
- **Voice**: the browser's built-in voice (Windows voices work offline)
- **Storage**: a local SQLite file (`backend/nudi.db`)

The domain age check uses the free RDAP service and needs internet. Offline, Nudi says "I couldn't check how old this website is".

---

## Run it

You need **Python 3.11+**, **Node 18+** and **Google Chrome 116+**.

### 1. Backend

**Easiest:** double-click `start.bat` (Windows) or run `./start.sh` (macOS/Linux). It checks Python, sets everything up the first time, and starts the helper on port 8787. Add `-Lan` / `--lan` to open the family dashboard from a phone on the same Wi-Fi.

By hand:

```powershell
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements-dev.txt
copy .env.example .env
uvicorn app.main:app --reload --port 8787
```

On macOS/Linux use `source .venv/bin/activate` and `cp .env.example .env`.

Check it: open http://localhost:8787/health. You should see `{"status":"ok","ai":"mock","voice":"browser"}`.

### 2. Extension

**Easiest:** download the ready-made zip from [Releases](https://github.com/A-shlesh/wHack-Nudi/releases/latest), unzip it, and load that folder (steps below). To build it yourself:

```powershell
cd extension
npm install
npm run build
```

1. Open `chrome://extensions` in Chrome
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and choose the `extension/dist` folder
4. Pin Nudi to the toolbar. Clicking it (or **Alt+Shift+N**) opens Nudi in the side panel.

### 3. Try the demo

**Normal bill page**: http://localhost:8787/demo/
1. Open Nudi. The verdict says **Be careful on this page** (fake timer, pre-ticked extra). The website itself scores 100/100.
2. Tap **Show me where it is** under Pay. The page dims and the real PAY button glows.
3. Under **Things to watch out for**, tap **Remove it for me**. The ₹99 extra is removed, and the total becomes ₹1,240.
4. Tap **How much do I pay?**. Nudi answers "The total to pay is ₹1,240".
5. Tap **Pay**. The **Check before you pay** dialog shows ₹1,240 in large text. **No, do not pay** is the default.

**Scam lookalike**: http://localhost:8787/demo/bescom-scam.html (pretends to be `bescom-bill-pay-offer.co`, 9 days old)
1. Nudi says **This website looks like a scam**, trust score 0/100, with the reasons.
2. Tap Pay (in Nudi or on the page). **Nudi stopped this payment**, and there is no "Yes" button.
3. Tap the small **I understand the risk. Let me pay anyway.** Nudi reads the reasons again and counts down 15 seconds. Then **hold** the button for 3 seconds. A quick tap does nothing.
4. Open **What Nudi stopped** in the side panel: the scam website and the payment are listed with the reasons and **High risk**.
5. Under the verdict, tap **I think this website is fine**. Without Family Link, Nudi says only a family member can mark a scam website as fine.

**Family Link** (the full story):
1. In the side panel, scroll to **Family** and tap **Connect family**. A 6-digit code appears.
2. On a phone or a second browser window, open the dashboard (see below), type a name and the code, and tap **Connect**.
3. Nudi asks **"Sushant wants to connect. Allow?"**. Tap **Allow**. The header shows **Sharing with family: ON**.
4. On the scam page tap Pay, then **Ask Sushant first**. Nudi shows and says **"Waiting for Sushant…"**.
5. Under **Needs you now**, the dashboard shows the amount, website, Nudi’s reasons, and **Approve** / **Block**.
6. Tap **Block**. Nudi says **"Sushant said no… No money was spent."** The dashboard's weekly strip shows the payment stopped and the money saved.
7. Under the verdict, tap **I think this website is fine**, then **Ask Sushant**. The dashboard shows **Ajji thinks this website is fine** with **Yes, it’s genuine** / **Keep warning**. After you approve, within a few seconds Nudi shows the website as safe, with "Sushant checked this website and said it is fine." Undo it any time under **What Nudi stopped → Websites marked as fine → Warn me again**.

**Ask family on any page**:

1. Tap **Ask family** at the top of the side panel. Type or say a question, review the website name and short summary, and tap **Send**.
2. On the dashboard, find the question under **Needs you now**. Write a reply or choose a quick reply. Quick replies use the language selected when the question was sent.
3. The question and reply appear in the side panel. Turn on Read aloud to hear new replies automatically, or tap **Hear reply**. Playback uses a voice installed on the device for that language.
4. To enable **Call**, save a phone number with its country code under **Phone number for the Call button** on the dashboard. The extension opens the device’s dialer. If a question is unanswered after three minutes, Nudi shows when to wait and when to stop before paying.

**Dashboard on a phone (same Wi-Fi)**: start the backend so other devices can reach it, then open `http://<your-laptop-IP>:8787/dashboard/` on the phone. Find the IP with `ipconfig` (IPv4 Address). Windows may ask to allow Python through the firewall: allow it for **Private** networks.

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8787
```

Or use a second browser window on the laptop: http://localhost:8787/dashboard/

### 4. Tests

```powershell
cd backend
.venv\Scripts\python -m pytest -q
```

```powershell
cd extension
npm run typecheck
```

---

## Turning on real services (optional)

Edit `backend/.env`:

| Service | Settings | Notes |
|---|---|---|
| Ollama | `OLLAMA_MODEL`, optional `OLLAMA_URL` | Free, runs on this computer. Install from https://ollama.com, run `ollama pull <model>` (a small 3–8B model is enough), and put the model name in `OLLAMA_MODEL`. Empty = not used. Slower than the cloud AIs on a laptop without a GPU. |
| Gemini | `GEMINI_API_KEY`, optional `GEMINI_MODEL` | Key from https://aistudio.google.com/apikey. Default model `gemini-3.5-flash-lite`. Some Google projects have no free tier (error 403 "free tier is not available for this project"); then turn on billing or set `AI_ORDER=ollama,groq,gemini,bedrock`. |
| Groq | `GROQ_API_KEY`, optional `GROQ_MODEL` | Key from https://console.groq.com/keys. Default model `qwen/qwen3.8-27b` (fastest and best in our tests, about 2–3 s per answer); check your limits at console.groq.com/settings/limits. |
| Order | `AI_ORDER` | Default `ollama,gemini,groq,bedrock`. |
| AWS Bedrock | `AWS_ACCESS_KEY_ID` + `AWS_SECRET_ACCESS_KEY`, **or** `AWS_BEARER_TOKEN_BEDROCK`; `AWS_REGION`; `BEDROCK_MODEL_ID` | Optional. Uses the Converse API. Set `BEDROCK_MODEL_ID` to a model or inference profile your AWS account can use, and turn on model access in the Bedrock console first. |
| ElevenLabs | `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, optional `ELEVENLABS_MODEL_ID` | Default model `eleven_v4_turbo`. Pick a voice ID from your Voice Library. |

If a real service fails at runtime, Nudi quietly falls back to mock mode, so the demo keeps running.

---

## Family Link field test (T1)

Give 3–5 participants the same task on two websites they haven’t seen. Ask them to find the next step, send a question to their paired family member, then act on the reply. Use a sandbox or demo if the task involves money. Read the task once and let them work without coaching. Record which step they paused on, whether they completed it, and the time between Send and seeing the reply. Share the three most common problems with the team, with the step, number of participants affected, and one observation per problem.

## Deploy to AWS

The SAM template runs **FastAPI on Lambda** behind **API Gateway**, with **DynamoDB** for Family Link. Set `BedrockModelId` to enable Bedrock.

The example uses **Sydney (`ap-southeast-2`)** with Nova Lite (`amazon.nova-lite-v1:0`). Use a region where your account can create CloudFormation stacks. For deployments in Mumbai (`ap-south-1`), Nova Lite uses `apac.amazon.nova-lite-v1:0`.

### Package and deploy from CloudShell

From the repository root on Windows, stage the Lambda source and create the upload bundle:

```powershell
python backend/scripts/copy_static.py
tar -czf .aws-sam/nudi-aws-source.tar.gz template.yaml .aws-sam/source
```

In CloudShell, choose **Actions → Upload file** and select `.aws-sam/nudi-aws-source.tar.gz`. Install and select Python 3.12 for the SAM build:

```bash
mkdir -p ~/nudi-deploy
tar -xzf ~/nudi-aws-source.tar.gz -C ~/nudi-deploy
cd ~/nudi-deploy
sudo dnf install -y python3.12 python3.12-pip
python3.12 -m venv .venv
source .venv/bin/activate
sam build
```

Review the proposed changes before confirming. The template creates a public API and a Lambda execution role. Family Link routes check their own tokens.

```bash
sam deploy --stack-name nudi --region ap-southeast-2 --resolve-s3 \
  --capabilities CAPABILITY_IAM --confirm-changeset \
  --parameter-overrides BedrockModelId=amazon.nova-lite-v1:0
```

SAM prints **ApiUrl** and **DashboardUrl**. The same stage, build, and deploy steps work from a local shell with AWS SAM CLI, configured AWS credentials, and Python 3.12 on `PATH`.

### Build the extension for AWS

From the repository root in PowerShell, use the `ApiUrl` from your stack:

```powershell
$env:NUDI_BACKEND_URL = "https://abc123.execute-api.ap-southeast-2.amazonaws.com"
Invoke-RestMethod "$env:NUDI_BACKEND_URL/health"
Set-Location extension
npm ci
npm run build
```

Reload `extension/dist` in Chrome and open `<ApiUrl>/demo/`. Use **DashboardUrl** to pair Family Link on the cloud backend. Clear `NUDI_BACKEND_URL` and rebuild to use the local backend again.

### Verify each deployment from main

After a merge to main, restage the source and deploy to the existing stack in its existing region. The update adds the Family Link questions table alongside the existing families, events and approvals tables.

1. Open the stack’s **ApiUrl** with `/health` appended. Check that the response has `"status": "ok"`.
2. Build and reload the cloud extension. On `<ApiUrl>/demo/`, ask Nudi, “How much do I have to pay?” Check that the answer uses the visible demo amount.
3. Open **DashboardUrl** on a phone. Pair a test family, send an **Ask family** question from the extension, and check that it appears under **Needs you now**. Reply from the dashboard and confirm that the side panel updates within one polling interval under normal connectivity.
4. Repeat with a payment approval. Switch the dashboard to Kannada and Hindi, and check that it still works with the keyboard and fits on a phone.

### Delete the deployment

Deleting the stack also deletes its four DynamoDB tables and their data.

```bash
sam delete --stack-name nudi --region ap-southeast-2
```

**Costs:** with no traffic, Lambda, HTTP API and on-demand DynamoDB cost nothing. Bedrock and ElevenLabs are billed per use.

---

## Privacy

- Password, OTP, PIN, CVV, card, account, IFSC, UPI and Aadhaar fields are **skipped**. Not even their labels are sent.
- Nothing a user types is ever sent. Text boxes are described only by their hint text.
- Long numbers, card-like numbers and IFSC codes in page text become `[hidden]`, in the browser **and** again on the server.
- The address sent to the backend has no query string or `#` part (they can hold login tokens).
- **Domain check:** only the website's domain name is sent to `rdap.org` to look up its age.
- **AI:** only text that already went through the privacy filter is sent. With **Ollama**, nothing leaves the computer at all. On Gemini's **free tier, Google may use what is sent to improve its products**; for real users, use Ollama, a paid tier or Bedrock.
- **What Nudi stopped** and **websites marked as fine** are stored only in this Chrome profile. They are never sent anywhere.
- **"Explain this"** sends only the words you selected (up to 500 characters), with private numbers hidden.
- **Family Link** shares only: a task was started, a warning level was shown, an extra was removed (and the amount saved), a payment help request (website domain, amount, Nudi's reasons), a "this website is fine" request (website domain only), and whether a payment was made, stopped, or made after a warning ("pay anyway"). On **Ask family**, it shares the question you choose to send along with the website domain and Nudi’s short summary. Passwords, codes, payment credentials and entries on other websites are private. The elder must tap **Allow** before anything is shared, sees **Sharing with family: ON**, and can pause sharing at any time.
- Family Link uses separate secret tokens for the elder and the family member. Pairing codes work once, expire after 10 minutes, and wrong guesses are limited.
- **Talk** uses Chrome's built-in speech recognition, which sends the audio to Google to turn it into text. It only listens while the Talk button is red.

## Who pays for Nudi

Free for the elder and their family. The plan is to charge the organisations that lose money when a scam succeeds: **banks, payment apps and telecom operators**. Every stopped scam is a fraud claim, a chargeback or a support call they do not have to handle. They could offer Nudi to customers over 60, or license the scam checks and decisions for their own apps.

## Limits (prototype)

- English only
- Scam detection is phrase-based plus the domain check (and the AI when one is set up)
- The brand list in `backend/app/trust/brands.json` is short and should be checked against each brand's real websites
- Demo pages pretend to be other websites with `<meta name="nudi-demo-domain">`; this only works on localhost or the Nudi backend's own address
- Tested most on our demo pages; real websites change often, so some pages give fewer choices
- The website trust check needs internet for the age lookup

## Next steps

- Kannada and Hindi, on screen and in the voice
- Testing with older people and their families, then on real bank and bill websites
- The AWS deployment (prepared in `template.yaml`) so families can use the dashboard from anywhere

## Repository tools

**Commit message hook.** Suggests a message like `scribble: update the roadmap` from what you staged, ready to edit in your editor. Rules pick the prefix (`whack`, `unbreak`, `polish`, `brainwave`, `experiment`, `blueprint`, `scribble`, `tune`, `checkpoint`) and the description comes from the diff itself (`whack: add google login`). With a Gemini or Groq key (the same ones in `backend/.env`) the AI writes it instead; with no key it still works offline. Install once per clone:

```bash
./tools/commit-hook/install.sh
```

On Windows: `.\tools\commit-hook\install.ps1`. Pass a folder to use it in any other repository. Details in [tools/commit-hook](tools/commit-hook/README.md).

**README generator.** A GitHub Action ([`.github/workflows/readme.yml`](.github/workflows/readme.yml)) that keeps the **Project overview** below up to date. When code in `backend/`, `extension/`, `family-dashboard/`, `tools/` or the [problem statement](docs/PROBLEM.md) changes on main, it detects the project type, stack and features, writes the section between the `readme-gen` markers (the rest of this README is never touched) and opens a pull request. It works with no key; with a Gemini or Groq key (repository secrets) the AI explains each section in plain words. Any repo can reuse it; see [tools/readme-gen](tools/readme-gen/README.md).

<!-- readme-gen:start -->
## Project overview

**Type:** Web app, Fintech, AI / ML  
**Built with:** Python, AWS SDK (boto3), FastAPI, httpx, Mangum, Chrome extension, Node.js, esbuild, TypeScript, AWS SAM, GitHub Actions

<sub>This section is refreshed automatically when the code changes. Edit the rest of the README by hand.</sub>

### Features

- **Payment checks before money is spent**: Always asks before any money is spent and blocks payments on scam websites, using fixed rules instead of AI for safety.
- **Website trust check**: Checks whether a website is genuine by evaluating its age, look-alike names, and HTTPS status.
- **Scam warnings**: Warns users about scams and dark patterns like pre-ticked paid extras or rushing timers.
- **Privacy filter**: Ensures that sensitive data is protected and never reads or sends passwords, OTPs, card, or bank details.
- **Voice: read aloud and talk**: Explains pages aloud so users can listen comfortably in their preferred language.
- **Several languages**: Supports English, Kannada, and Hindi to help users who are more comfortable reading local languages.
- **Family sharing**: Lets a family member approve a payment or answer a question from their own phone when they are not nearby.
- **Dashboard**: Provides an overview for family members and users to look out for each other safely.
- **Clarifying questions**: Helps make confusing website terminology and choices easy to understand.
- **Plain-word explanations**: Turns cluttered websites and confusing jargon like "KYC" or "auto-debit" into clear, simple words.
- **Works offline**: Ensures everything still works even with no AI key and no internet connection.
- **History**: Keeps track of previous interactions and checks for user reference.
- **Git hook that suggests prefixed commit messages**: Helps developers maintain consistent commit habits.
- **GitHub Action that keeps the README overview up to date**: Automatically keeps documentation synchronized with project updates.
- **AWS deployment**: Deploys services reliably using AWS infrastructure.
- **Automated checks on GitHub**: Runs continuous integration and automated tests on every change.

### Architecture

The project integrates a browser extension, a Python backend, and dashboard interfaces to sit beside websites safely without taking over the user's phone or passwords. The architecture relies on organized modules to handle privacy, trust checks, and family sharing smoothly.

| Folder | Files | Mostly |
|---|---|---|
| `.github/` | 3 | YAML |
| `backend/` | 62 | Python |
| `demo/` | 3 | HTML |
| `docs/` | 5 | Markdown |
| `extension/` | 55 | TypeScript, JavaScript |
| `family-dashboard/` | 4 | JavaScript, HTML |
| `tools/` | 36 | Python, JavaScript |

### Install

To get started, make sure your environment has Python and Node.js installed, then run the following commands:

```bash
pip install -r backend/requirements.txt
(cd extension && npm install)
./tools/commit-hook/install.sh
```

### Usage

Use the following commands to start the application, build the extension, and run development tools:

```bash
./start.sh
(cd extension && npm run build)
(cd extension && npm run watch)
(cd extension && npm run typecheck)
(cd extension && npm run package)
```

### Use case

Older people in India are moving online for electricity bills, banking, government services, and shopping, often alone. Websites are cluttered and written for confident users, exposing them to rushing timers, hidden fees, confusing jargon, and fake look-alike scam websites that can empty a pension account. This project acts as a calm helper sitting beside any website to explain pages in plain words, verify website trust, and allow distant family members to safely approve payments without taking away the older user's independence.

### Transaction flow

When a payment is attempted, it goes through safety evaluations to protect the user's funds:

- `extension/src/lib/paymentGuard.ts`

### Security

User data and funds are carefully protected to ensure privacy and prevent unauthorized access:

- `backend/app/domain_trust.py`
- `backend/app/privacy.py`
- `backend/app/trust/https_check.py`
- `backend/app/trust/lookalike.py`
- `extension/src/lib/sanitize.ts`
- Kept out of git: `.env`, `backend/nudi.db`, `samconfig.toml`

### Models

The project integrates multiple AI models and service providers to handle plain-word explanations, voice features, and summaries. You can choose which provider to use by setting the appropriate environment variables.

- Providers: Bedrock, Gemini, Groq, Ollama
- Chosen with: `BEDROCK_MODEL_ID`, `ELEVENLABS_MODEL_ID`, `GEMINI_MODEL`, `GROQ_MODEL`, `OLLAMA_MODEL`

### Datasets

The project uses the following snapshot data for reference:

- `docs/samples/ahara-snapshot.json`

### Metrics

Quality and reliability are verified through comprehensive automated testing and continuous integration checks.

- 300 automated tests in 33 files
- Checked on every change by: ci.yml, readme.yml, release.yml
<!-- readme-gen:end -->

## Team

Built for wHACK by **Ashlesh**, **Sushant**, **Pranav** and **Sandesh**.

Licence: [MIT](LICENSE).
