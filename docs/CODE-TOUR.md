# Code tour

A short walk through Nudi's code: what happens when someone uses it, which file does each part,
and where to make the most common changes. Every function has a one-line comment above it,
so open any file named here and read from the top.

## The three parts

| Part | Where | Runs on | Talks to |
|---|---|---|---|
| Chrome extension | `extension/` | the elder's computer | the backend (only from `background.ts`) |
| Backend (FastAPI) | `backend/app/` | a laptop (uvicorn) or AWS Lambda | AI services, ElevenLabs, RDAP, the database |
| Family dashboard | `family-dashboard/` | a family member's phone | the backend |

The backend also serves the demo pages (`/demo/`), the family dashboard (`/dashboard/`) and the
live monitoring page (`/ops/`).

## What happens when she opens Nudi on a page

1. **Read the page safely.** `sidepanel.ts` asks the page's script (`content.ts`) to read itself.
   `lib/pageReader.ts` collects buttons, links and safe form fields. `lib/sanitize.ts` skips private
   fields (passwords, OTP, card, bank) and hides private numbers in the text. Phone numbers stay.
2. **Ask the backend.** `background.ts` is the only part that calls the backend. It sends the page
   to `POST /simplify` and the address to `POST /trust`.
3. **Backend: hide private data again.** `main.py` runs `privacy.py` on everything a second time.
4. **Backend: make the page simple.** `services/ai_features.py` asks the AI (`services/llm.py` tries
   Ollama, Gemini, Groq, Bedrock in order). With no AI, `services/mock_ai.py` uses simple rules.
5. **Backend: Nudi's own rules always run.** `risk_rules.py` adds scam warnings. The AI can only
   add warnings or make the payment decision stricter, never milder.
6. **Backend: check the website.** `domain_trust.py` scores it from 100: age (`trust/age.py`),
   copied brand names (`trust/lookalike.py`, brands in `trust/brands.json`) and https (`trust/https_check.py`).
7. **Show it.** The side panel shows the summary, up to 5 big choices, warnings and the website verdict.
   It reads them aloud if she wants (`lib/voice.ts`).

## What happens when she presses a Pay button

`lib/paymentGuard.ts` watches every click and form on every page. Any label that sounds like paying
("Pay", "Buy", "Checkout"...) is stopped and she is asked first. What she sees depends on the risk:

| Mode | When | What she sees |
|---|---|---|
| `watch` | nothing worrying | "Check before you pay": No (default) / Yes / Ask family |
| `ask_family` | a danger sign on the page, or over the spending limit | "Ask family first" |
| `block` | a scam website (trust level danger) or a clear scam page | "Nudi stopped this" |

"Pay anyway" is always her choice, but slow on purpose: 15 seconds to wait, then hold the button
for 3 seconds. Family is told afterwards.

## Family Connect

- **Joining:** the elder taps Add family. `POST /family/start` makes the family, `POST /family/invite`
  makes a 10-minute single-use QR link. The helper opens it on the dashboard (`POST /family/join`)
  and waits until the elder taps Allow (`/family/helpers/{id}/answer`). All in `backend/app/family.py`.
- **Tokens:** only SHA-256 hashes are stored. The elder's token is `<family>.elder.<secret>`,
  a helper's is `<family>.helper.<id>.<secret>`.
- **Asking family about a payment:** `POST /approvals` (the backend writes the reasons itself, so no
  page text reaches family). The dashboard shows it, the helper taps Approve or Block
  (`/approvals/{id}/decision`), and the extension polls `/approvals/{id}` every 2 seconds.
- **Questions:** `POST /family/questions`, replies with `/family/questions/{id}/reply`.
  Text shared with family goes through `_shared_text` (backend) and `redactFamilyText` (extension).
- **Safety settings:** `backend/app/safety_net.py`. Family suggests blocking a site or a spending limit;
  stricter rules only start when the elder accepts.
- **Phone notifications:** `backend/app/push.py` (Web Push). The notification never says why; the
  details are only on the dashboard.
- **Storage:** `backend/app/storage.py`. SQLite file locally, DynamoDB on AWS. Same interface.

## Where to change things

| If you are asked to... | Change this |
|---|---|
| Add a scam phrase | `_TEXT_RULES` in `backend/app/risk_rules.py`, and `TEXT_RULES` in `extension/src/lib/offline.ts` (offline copy) |
| Change a warning sentence | `backend/app/rule_text.py` (en, kn, hi) |
| Add a brand to protect | `backend/app/trust/brands.json` |
| Change the trust score limits | `NEW_DAYS`, `YOUNG_DAYS`, `DANGER_BELOW`, `CAUTION_BELOW`, `BRAND_PENALTY` in `backend/app/domain_trust.py` |
| Add a payment word | `PAYMENT_WORDS` in `backend/app/risk_rules.py` and `PAYMENT_PATTERN` in `extension/src/lib/paymentGuard.ts` |
| Change the "pay anyway" wait | `WAIT_SECONDS` and `HOLD_MS` in `extension/src/lib/paymentGuard.ts` |
| Change what counts as private | `backend/app/privacy.py` and `extension/src/lib/sanitize.ts` (keep the two in sync) |
| Change extension text | `extension/src/lib/translations/en.ts`, `kn.ts`, `hi.ts` |
| Change dashboard text | `words` in `family-dashboard/i18n.js` |
| Change the AI prompt | `_SIMPLIFY_SYSTEM` and `_ASK_SYSTEM` in `backend/app/services/ai_features.py` |
| Change which AI is tried first | `AI_ORDER` in `backend/.env` |
| Add a backend endpoint | a function in `backend/app/main.py` (or a router file), a model in `backend/app/schemas.py`, a case in `extension/src/background.ts` |
| Change how many choices show | `MAX_VISIBLE_CHOICES` in `extension/src/lib/panelChoices.ts`, `_MAX_ACTIONS` in `backend/app/services/mock_ai.py` |
| Change invite expiry | `INVITE_SECONDS` in `backend/app/family.py` |

## Running the checks

```powershell
cd backend;   .venv\Scripts\python -m pytest -q      # backend tests
cd extension; npm run typecheck; npm run build        # extension checks
```

Each test file in `backend/tests/` is named after what it checks, for example `test_risk_rules.py`,
`test_privacy.py`, `test_trust_lookalike.py` and `test_family_approvals.py`. After a change, run the
matching file first: `python -m pytest -q tests/test_risk_rules.py`.
