# Nudi roadmap

The single plan for the team. Read this before starting any work, and update it when a step is done or the plan changes.

Last updated: 30 Nov 2026. Hackathon (24 hours): 1–2 Dec 2026.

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
- **Family Link:** consented pairing, sharing on/off, approvals, activity feed, "What Nudi stopped", AI weekly note. The dashboard is silent on purpose.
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

## 5. Build plan

### Phase A: before the hackathon (no keys needed)

In this order. A1–A5 are what the main demo depends on.

| # | What | Details | Done when |
|---|---|---|---|
| A1 | **Rich page snapshot** | For each control, also capture: the nearest heading or section title, about 200 characters of nearby text, and its position in its section. Also capture page headings, breadcrumbs, table headers, dropdown options and notices. Keep the privacy filter. Update `pageReader.ts` and `schemas.py` (`PageElement`, `PageSnapshot`). | The two "Bangalore Region" links show different sections in the snapshot. |
| A2 | **Ask → answer with evidence + highlight** | `/ask` returns `answer`, an optional `element_id` to highlight, an optional `source` quote, and `mode`. Retrieval works by section, not by raw text chunks. The side panel shows the quote (via a "Show source" link) and runs Show me on the element. Offline rules handle simple lookups. | Both Ahara questions highlight the right link, with the source shown. |
| A3 | **Clarifying questions** | If the question matches several controls that differ by section or region, Nudi asks a short question with buttons (for example "New card or correction?", "Which region?"). | The clarifying-question test passes. |
| A4 | **Goal memory + safe highlighting** | Remember the person's goal across pages (`chrome.storage.session`) and continue after a click or page change. Before highlighting, check the element still exists and has the same label; if not, re-read the page and match by label + section, or say so. | Hassan → Ahara works with one goal; no silent failures. |
| A5 | **"I'm confused"** | A big button: restate her goal, say where she is, give one next step. Options: hear it again, simplify the page, go back, ask family. | Works on both demo pages. |
| A6 | **Easy-reading mode for the page itself** | Bigger text, higher contrast, hide ads and clutter on the website. Reversible with one tap. | Toggle works on both demo pages and undoes cleanly. |
| A7 | **"How Nudi decided" view** | Every finding and answer tagged by where it came from: rule, AI or family. | Visible in the panel during the demo. |
| A8 | **Safety signals from the browser** | UPI payee reader (`upi://pay` links: payee name, UPI ID and amount in large text); form-destination mismatch; fake helpline numbers vs the brand's official list; ticking-timer detection; page traps (fullscreen, keyboard lock, leave-page traps, pop-up floods, auto-downloads, clipboard writes); look-alike addresses (letter swaps, punycode); auto-renew and too-good-to-be-true offers; title or logo brand vs address mismatch; "scan QR to receive money". Each one needs a safe demo page **and** a harmless example to check for false warnings. | Each signal has a demo page and a test. |
| A9 | **Everyday companion extras** | "Last time you paid ₹…" comparison and a receipt saver, kept only on this computer. | Visible on the bill demo. |
| A10 | **Surprise tabs and redirects** | Use Chrome's `webNavigation` API ([docs](https://developer.chrome.com/docs/extensions/reference/api/webNavigation)) to see which tab opened a new tab, and whether a page was redirected by the server or by script. Run the existing trust checks on where the person actually landed. A domain change alone is only a **notice** ("This page opened a different website", with **Close tab** / **Go back**), because real sites redirect too. A **known** scam domain (the family blocklist, for example) can be blocked before it loads with `declarativeNetRequest` ([docs](https://developer.chrome.com/docs/extensions/reference/api/declarativeNetRequest)). Needs the `webNavigation` and `declarativeNetRequest` permissions. | Demo: click **Play** on a mock movie page → a fake "Your device is infected" tab opens → Nudi explains where it came from and offers **Close tab**. Use two demo origins so it is a real cross-site jump (for example `localhost:8787` and `127.0.0.1:8787`). A harmless redirect shows only the gentle notice. |

### Phase B: at the hackathon (sponsor keys)

1. **ElevenLabs voice:** English first, then Hindi and Kannada.
2. **AWS:** deploy (`template.yaml`: Lambda + HTTP API + DynamoDB, ap-south-1) and switch `extension/src/config.ts`. Use **Bedrock** as the main AI (Amazon Nova suggested), keeping the existing fallbacks.
3. **Kannada and Hindi** in the panel and in AI answers. A native speaker must check every safety message.
4. **Phone-pressure check:** "Is someone on the phone telling you to pay?" at payment time, plus "digital arrest" rules (fake CBI, ED, customs, arrest-warrant scripts).
5. **Family:** first-time-website care, an optional spending limit, family-suggested settings that Ajji can review, Report this website with Call 1930, and a family blocklist.
6. **Scam Rehearsal (opt-in):** ElevenLabs voices a fake caller and Nudi coaches. Only if everything above is solid.
7. **Testing:** try at least two unseen websites, and give 3–5 people a task with no coaching. Note where they hesitate, then fix the most common failure.
8. **Freeze and release:** publish the downloadable extension, record the backup video, and rehearse on the real laptop and phone.

### Stretch (only if everything above is done)

- **Remote pointing:** Sushant taps an instruction on his phone and the control lights up on Ajji's laptop. Needs a new backend route, polling, and label + section matching. Large.
- **"Check this link" before opening it:** the backend previews ordinary HTTP redirects. A separate, isolated headless browser could also follow script redirects, though it may land somewhere different from the person. Keep it apart from the main API, and check every redirect target so it can only reach public websites (server-side request forgery protection: [OWASP cheat sheet](https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html)).

### Not doing (decided)

- PDF reading.
- Training our own scam model (for example Laya): it needs labelled data we don't have.
- Relying on any website on stage that hasn't passed a Chrome walkthrough.

## 6. Team (one owner each)

| Area | Owns |
|---|---|
| Chrome extraction | A1, A4, A6, A8 (browser side), A10 |
| Backend and AI | A2, A3, retrieval, Bedrock |
| Voice and accessibility | A5, ElevenLabs, languages, keyboard and screen reader |
| Family, deployment and testing | Family features, AWS deploy, test sessions, release |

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
| Running out of time | Cut in this order: Scam Rehearsal → remote pointing → A9 → A8 extras. Never cut the rehearsal of the main demo. |
