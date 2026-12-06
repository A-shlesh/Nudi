# Nudi roadmap

The single plan for the team. Read this before starting any work, and update it when a step is done or the plan changes.

Last updated: 30 Nov 2026. Hackathon (24 hours): 1–2 Dec 2026. All new work is built during the hackathon (section 5).

**Result (6 Dec 2026):** Nudi (team WhoisJSON, Track 2) was one of the 70 finalists at wHACKiest 2026, out of 1,314 registered teams. The hosted demo is still live.

---

## 1. What Nudi is

**Nudi is a web companion that makes any website simple for older people**, with safety built in.

It sits next to the website in Chrome's side panel. It explains the page in one line, answers questions in plain words, and points at the right button on the real page ("Show me where it is"). It stops before any payment and lets a family member help. Scam protection is a built-in feature, not the headline.

Every answer must have a **basis**: a quote from the page, a highlighted control, a question back to the person, or an honest "I can't find that on this page".

## 2. Where we are (built and working)

See the README for full details. In short:

- **Side panel:** verdict, 3–5 big choices, Show me where it is, Remove it for me, Ask a question, right-click Explain this, Read aloud, Talk to Nudi, text sizes, Basic mode when the helper is off.
- **Payment guard:** catches Pay clicks and Enter-key payment forms, asks before paying, blocks on scam websites, offers Ask family first and a slow "pay anyway".
- **Website trust check (rules):** domain age (RDAP), look-alike brand names (`backend/app/trust/brands.json`), https on payment or login pages.
- **Family Link:** consented pairing, sharing on/off, approvals, activity feed, "What Nudi stopped", AI weekly note. The dashboard is silent on purpose. Next: replace the 6-digit code with a QR / WhatsApp invite and allow any number of family members (`docs/FAMILY-CONNECT.md`).
- **AI:** Ollama, then Gemini, then Groq, then Bedrock, then Nudi's offline rules. The AI only suggests and can never approve a payment or remove a rule warning.
- **Accessibility:** low-vision font, WCAG AAA contrast, large targets, keyboard and screen-reader support. Nudi asks before speaking and stops talking on any click.
- **Project:** `start.bat` / `start.sh`, tests on GitHub, release workflow, judge-friendly README, AWS SAM template (not deployed yet).

Known gaps (from a code review on 30 Nov):

- The page snapshot is flat: each control is `{id, kind, label}` only, with no headings, sections or nearby text. So identical links ("Bangalore Region" under two different headings) cannot be told apart.
- Ask and Explain return plain text: no quote, no control to highlight, no clarifying questions.
- There is no memory of the person's goal across pages.
- "Show me" fails silently if the page changed.

## 3. Rules for everyone working on Nudi

- Simple, readable code with a short comment at the top of every file, and small files.
- **Privacy:** never read or send passwords, OTPs, card or bank details, or anything typed. Process in the browser, and send only cleaned text and small signals.
- **Human-in-the-loop:** payments, blocking and privacy stay fixed rules. The AI may only add or suggest.
- **Every service needs a fallback:** the demo must still work with no keys and no internet (Basic mode, offline rules).
- **Keep the interface simple:** one task at a time, plain words, at most 5 choices, extras folded away.
- **Commits:** plain messages, no attribution lines. Never commit `backend/.env`, keys, `samconfig.toml` or `backend/nudi.db`.
- Run the checks before pushing: `python -m pytest -q` (in `backend/`) and `npm run typecheck && npm run build` (in `extension/`).

## 4. The main demo: Hassan → Ahara (real government websites)

Two real pages, rehearsed, plus an unscripted question from a judge on either one. This shows free-form understanding while we control which sites load on stage.

**Page 1: Hassan district, Food (Ahara) service page (Kannada)**
https://hassan.nic.in/service/%E0%B2%85%E0%B2%B9%E0%B2%B0%E0%B2%BE/

- Ask: *"Where do I go for ration-card services?"*
- Expected: a one-line explanation of the page, then a highlight on the link **ಭೇಟಿ (Visit)**, which leads to Karnataka's Ahara e-services portal.

**Page 2: Ahara e-services (Department of Food, Civil Supplies and Consumer Affairs)**
https://ahara.karnataka.gov.in/Home/EServices

- Ask: *"I applied for a new ration card in Bengaluru. Where do I check?"*
- Expected: a highlight on **Bangalore Region** under **New/Existing RC Request Status**.
- Then say: *"Actually, I requested a correction."*
- Expected: the highlight moves to **Bangalore Region** under **Amendment Requests Status**.
- This is the key moment: **same link text, different intent**. It only works because the snapshot keeps headings and nearby text.
- End the scripted journey at the correct link until the next screen has been checked in Chrome.

**Clarifying-question test:** ask *"Where do I check my request?"* with no request type and no region. Nudi must ask for the missing detail before pointing at anything.

**Rehearsal pass condition:** start on Hassan, reach Ahara, ask both questions in either order, and Nudi highlights the right heading + region pair every time. The clarifying-question test also passes.

**Bonus (only if time allows on stage):** a judge picks an unfamiliar public website and asks their own question.

**Safety segment (short, about 30 seconds):** switch to our clearly labelled fake bill page (`/demo/bescom-scam.html`). Show the payment pause, the reasons, and how to check with the real biller.

**Backup:** record the Hassan → Ahara run on the presentation laptop and keep the video ready.

Still to verify in Chrome before relying on them:

- [ ] What the Ahara status pages (`fcs_verify_bser/main.aspx` and similar) ask for, before going past the region link.
- [ ] Passport Seva: candidate for the bonus only after a successful Chrome walkthrough. It loaded as an empty script shell when fetched.
- [ ] Both pages load on the hackathon Wi-Fi.

## 5. Build plan: everything is built during the 24 hours

We do **not** write code before the hackathon. The prototype on `main` (tag `v1.0.0`) is the starting point, and all new work happens in the 24 hours, in priority order, so the main demo works first and extras only go in when it's solid.

### Before the hackathon: preparation only (no code)

- [ ] Everyone: `git pull`, double-click `start.bat`, load the extension, check that the tests pass.
- [ ] Walk through Hassan → Ahara in Chrome and tick the checklist in section 4.
- [ ] Find a Kannada reader and a Hindi reader to check safety messages, and 3–5 volunteers for testing.
- [ ] Agree owners (section 6) and who receives the sponsor keys.

### The features (IDs used in the plan below)

**C: companion core (what the main demo depends on)**

| ID | What | Details | Done when |
|---|---|---|---|
| C1 | **Rich page snapshot** | For each control, also capture: the nearest heading or section title, about 200 characters of nearby text, and its position in its section. Also capture page headings, breadcrumbs, table headers, dropdown options and notices. Keep the privacy filter. Update `pageReader.ts` and `schemas.py` (`PageElement`, `PageSnapshot`). | The two "Bangalore Region" links show different sections in the snapshot. |
| C2 | **Ask → answer with evidence + highlight** | `/ask` returns `answer`, an optional `element_id` to highlight, an optional `source` quote, and `mode`. Retrieval works by section, not by raw text chunks. The side panel shows the quote (via a "Show source" link) and runs Show me on the element. Offline rules handle simple lookups. | Both Ahara questions highlight the right link, with the source shown. |
| C3 | **Clarifying questions** | If the question matches several controls that differ by section or region, Nudi asks a short question with buttons (for example "New card or correction?", "Which region?"). | The clarifying-question test passes. |
| C4 | **Goal memory + safe highlighting** | Remember the person's goal across pages (`chrome.storage.session`) and continue after a click or page change. Before highlighting, check the element still exists and has the same label; if not, re-read the page and match by label + section, or say so. | Hassan → Ahara works with one goal; no silent failures. |
| C5 | **"I'm confused"** | A big button: restate her goal, say where she is, give one next step. Options: hear it again, simplify the page, go back, ask family. | Works on both demo pages. |
| C6 | **Easy-reading mode for the page itself** | Bigger text, higher contrast, hide ads and clutter on the website. Reversible with one tap. | Toggle works on both demo pages and undoes cleanly. |
| C7 | **"How Nudi decided" view** | Every finding and answer tagged by where it came from: rule, AI or family. | Visible in the panel during the demo. |

**S: sponsor features (keys arrive at the hackathon)**

| ID | What | Details |
|---|---|---|
| S1 | **ElevenLabs voice** | Natural voice for Read aloud and spoken answers, English first. |
| S2 | **AWS + Bedrock** | Deploy `template.yaml` (Lambda + HTTP API + DynamoDB, ap-south-1), switch `extension/src/config.ts`. Bedrock becomes the main AI (Amazon Nova suggested), keeping the existing fallbacks. |
| S3 | **Kannada and Hindi** | Panel text and AI answers in the chosen language, spoken by ElevenLabs. A native speaker checks every safety message. Kannada first (the demo question). |

**G: safety (built in, never the headline)**

| ID | What | Details |
|---|---|---|
| G1 | **Safety signals from the browser** | UPI payee reader (`upi://pay` links: payee name, UPI ID and amount in large text); form-destination mismatch; fake helpline numbers vs the brand's official list; ticking-timer detection; page traps (fullscreen, keyboard lock, leave-page traps, pop-up floods, auto-downloads, clipboard writes); look-alike addresses (letter swaps, punycode); auto-renew and too-good-to-be-true offers; title or logo brand vs address mismatch; "scan QR to receive money". Each one needs a safe demo page **and** a harmless example to check for false warnings. |
| G2 | **Surprise tabs and redirects** | Use Chrome's `webNavigation` API ([docs](https://developer.chrome.com/docs/extensions/reference/api/webNavigation)) to see which tab opened a new tab, and whether a page was redirected by the server or by script. Run the existing trust checks on where the person actually landed. A domain change alone is only a **notice** ("This page opened a different website", with **Close tab** / **Go back**), because real sites redirect too. A **known** scam domain (the family blocklist, for example) can be blocked before it loads with `declarativeNetRequest` ([docs](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)). Needs the `webNavigation` and `declarativeNetRequest` permissions. **Demo:** click **Play** on a mock movie page → a fake "Your device is infected" tab opens → Nudi explains where it came from and offers **Close tab**. Use two demo origins so it is a real cross-site jump (for example `localhost:8787` and `127.0.0.1:8787`); a harmless redirect shows only the gentle notice. |
| G3 | **Phone-pressure check + "digital arrest" rules** | At payment time, ask "Is someone on the phone telling you to pay?" (yes = stop, "hang up"). Add rules for fake CBI, ED, customs and arrest-warrant scripts. |

**F: family and everyday extras**

| ID | What | Details |
|---|---|---|
| F1 | **Family safety net** | First-time-website care, optional spending limit, family-suggested settings Ajji can review, Report this website with Call 1930, family blocklist. Built, with the dashboard upgrades. |
| F2 | **Everyday companion extras** | "Last time you paid ₹…" comparison and a receipt saver, kept only on this computer. |
| F3 | **Scam Rehearsal (opt-in)** | ElevenLabs voices a fake caller, and Nudi coaches. |

**T: testing and release**

| ID | What |
|---|---|
| T1 | Try at least two unseen websites, and give 3–5 people a task with no coaching. Note where they hesitate, and fix the most common failure. |
| T2 | Freeze, publish the downloadable extension, record the backup video, and rehearse on the real laptop and phone. |

### Priorities

| Tier | Features | Rule |
|---|---|---|
| **Must** | C1, C2, C3, C4, S1 (English), S2, S3 (Kannada demo question), T2 | The main demo cannot happen without these. |
| **Should** | C5, C6, C7, G2, G1 (UPI payee reader, fake helpline numbers, form destination, ticking timer), G3, T1 | Start only when every Must item works. |
| **Could** | The rest of G1, F1, F2, Hindi polish | Only if Should is on track. |
| **Stretch** | F3, remote pointing, "Check this link" (below) | Only if everything else is done. |

### The 24 hours

| Hours | Goal |
|---|---|
| 0–2 | Set up the sponsor keys (ElevenLabs, AWS, Bedrock access). Deploy the current prototype to AWS. Start C1. |
| 2–6 | C1 done, C2 working on Ahara. S1 English voice. Bedrock connected, with the old fallbacks kept. |
| 6–10 | C3 + C4: **the full Hassan → Ahara pass condition works.** S3 Kannada for the demo questions. |
| 10–14 | C5, C6, C7. G2 surprise tabs. The first G1 signals (each owner works on their own part at the same time). |
| 14–18 | G3. T1: unseen websites and volunteers. Hindi. Could-tier items only if everything is on track. |
| 18–21 | Fix the most common real failure. Check keyboard use, zoom, stale highlights, false warnings, privacy and offline behaviour. |
| 21–24 | T2: freeze, release, backup video, rehearsal. **No new features.** |

### Stretch (only if everything above is done)

- **Remote pointing:** Sushant taps an instruction on his phone and the control lights up on Ajji's laptop. Needs a new backend route, polling, and label + section matching. Large.
- **"Check this link" before opening it:** the backend previews ordinary HTTP redirects. A separate, isolated headless browser could also follow script redirects, though it may land somewhere different from the person. Keep it apart from the main API, and check every redirect target so it can only reach public websites (server-side request forgery protection: [OWASP cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)).

### Future work (after the hackathon)

- **Step-by-step help from a spoken instruction.** Ajji says what she wants ("go to ration card status"). The AI turns it into a few small steps, such as opening a menu, clicking a link, or choosing a region.
  - Nudi says each step and highlights it on the page, then does it **only after she taps Yes**. She can stop at any step.
  - Never anything with money, and never typing into private fields (passwords, OTPs, card or bank details). Those stay her own taps, and the payment check still runs.
  - The family is told what was done.
  - Agents do things *for* a person; this helps her do it herself, one step at a time.
- **Ask family anytime.** Ajji can reach her family from Nudi at any moment, not only before a payment.
  - A big **Ask family** button is always visible in the side panel. She types or says her question, for example "What is this page asking me?".
  - The question reaches the family dashboard on Sushant's phone. His reply shows in the side panel and is read aloud.
  - A **Call** option rings Sushant's phone when typing is too hard.
  - She chooses what to share. Nudi adds only the website name and the plain-words summary of the page, never what she typed, and nothing is sent unless she taps Send.
  - If nobody answers in a few minutes, Nudi tells her it's fine to wait, and to stop if the page is about money.
- **A better family dashboard.** Make it easier for Sushant to understand at a glance and act quickly:
  - one clear "needs you now" area for approvals and Ajji's questions, with the amount, the website and Nudi's reasons in plain words
  - replying to Ajji's questions from the dashboard, with quick answers such as "Wait, I'll call you" or "Don't pay, close this page"
  - phone notifications for approval requests, instead of keeping the page open
  - a simple history: what Nudi stopped, what was approved, and money saved
  - more than one family member, so someone else can answer when Sushant is busy
  - the same accessibility rules as the side panel: large text, high contrast, and screen-reader support

### Not doing (decided)

- PDF reading.
- The "I'm confused" button (C5): removed. Ask now offers "Shall I open it for you?" after it highlights a button, which covers the next step.
- Training our own scam model (for example Laya): it needs labelled data we don't have.
- Relying on any website on stage that hasn't passed a Chrome walkthrough.

## 6. Team (one owner each)

| Area | Owns |
|---|---|
| Chrome extraction | C1, C4, C6, G1 and G2 (browser side) |
| Backend and AI | C2, C3, retrieval, S2 (Bedrock) |
| Voice and accessibility | C5, C7, S1, S3, keyboard and screen reader |
| Family, deployment and testing | S2 (AWS deploy), G3, F1, T1, T2 |

## 7. Sponsors

| Sponsor | How Nudi uses it |
|---|---|
| ElevenLabs | Nudi's voice (English, Hindi, Kannada); optional Scam Rehearsal |
| AWS Student Builder Group | Hosting (Lambda, API Gateway, DynamoDB in Mumbai) and Bedrock as the AI |
| .xyz | A domain for a landing page and the family dashboard. Nudi never penalises a website for its domain ending. |
| Devnovate (hosting partner) | Submission platform: README, release download and video must be polished |
| tryb (title sponsor) | Product still to confirm. Idea: a short "Which bill would you trust?" practice game. |

Keys and credits are handed out at the hackathon.

## 8. Risks and fallbacks

| Risk | Fallback |
|---|---|
| A government site is slow or down on stage | Recorded backup video, plus the local demo pages |
| AI or sponsor service fails | Fallback chain, then offline rules, then Basic mode |
| Wrong highlight on a real page | Clarifying question, or "I can't find that". Never guess silently. |
| False scam warnings | A harmless example next to each safety demo; caution notes never block |
| Running out of time | Cut in this order: Stretch → Could → Should. Never cut a Must item or the rehearsal of the main demo. |
