# Stretch 1 (hours 0–2): keys, cloud, voice, and a richer page snapshot

The first 2 hours of the hackathon, split among 4 people. Each person works only in their own files, so nobody blocks anyone else. See `docs/ROADMAP.md` for the full plan.

Date: 1 Dec 2026. Length: 2 hours, with a check-in at 1 hour.

---

## Goal for this stretch

At the end of 2 hours:

1. The page snapshot knows **which section** each link is in, so the two "Bangalore Region" links on Ahara look different (start of C1).
2. The backend accepts the new snapshot fields, and `/ask` can return which element to highlight (start of C2).
3. Nudi speaks English with the ElevenLabs voice (S1).
4. The backend runs on AWS, with Bedrock as one of the AIs (S2).

Nothing in this stretch changes how the side panel looks. Highlighting from an answer comes in Stretch 2.

## The shared contract (agree this first, 5 minutes)

Persons 1 and 2 work on the two ends of the same data. Both use these names and types exactly, so the pieces fit without waiting for each other.

**Each page element gets two new optional fields:**

| Field | Type | Max length | Meaning |
|---|---|---|---|
| `section` | string, default `""` | 200 | The nearest heading or section title above the element, for example `"New/Existing RC Request Status"` |
| `nearby` | string, default `""` | 300 | Short visible text around the element, with private data removed |

**The `/ask` answer gets two new optional fields:**

| Field | Type | Meaning |
|---|---|---|
| `element_id` | string or `null` | The id of the element to highlight, if the answer points at one |
| `source` | string or `null` | A short quote from the page that the answer is based on |

All four fields are optional with defaults, so the old extension and the old backend keep working while the two halves are being built.

---

## Person 1: Chrome extraction (C1, browser side)

**Files:** `extension/src/lib/pageReader.ts`, `extension/src/types.ts`

1. Add `section?: string` and `nearby?: string` to `PageElement` in `types.ts`.
2. In `readPage()`, for each element find its section: walk up and back through the page to the nearest `h1`–`h6`, `legend`, `caption`, or `[role=heading]`. Use its text.
3. Fill `nearby` with the text of the element's parent block, cut to 300 characters.
4. Run both through `redactText()` before cutting to length, the same way `label` is handled. Private fields stay skipped.
5. Save a copy of the snapshot from the Ahara e-services page into `docs/samples/ahara-snapshot.json` for Person 2 to test with.

**Done when:** the two "Bangalore Region" links on https://ahara.karnataka.gov.in/Home/EServices show different `section` values in the snapshot, and `npm run typecheck && npm run build` passes.

## Person 2: Backend and AI (C2 start, Bedrock)

**Files:** `backend/app/schemas.py`, `backend/app/main.py` (the `/ask` route), `backend/app/services/ai_features.py` (`answer()`, the `/ask` prompt), `backend/app/services/providers/bedrock.py`, new tests in `backend/tests/`

1. Add `section` and `nearby` to `PageElement`, and `element_id` and `source` to `AskResponse`, as in the contract above.
2. Include each element's section in the text the AI sees for `/ask`, for example `[e12] link "Bangalore Region" (section: Amendment Requests Status)`.
3. Ask the AI to reply with the answer, the element id it means and a short quote. If the reply has no valid element id, return `element_id: null`. Never guess.
4. Get Bedrock access with the sponsor keys, pick a model (Amazon Nova suggested) and set `BEDROCK_MODEL_ID` in your own `backend/.env`. Check that `/ask` works with Bedrock first in `AI_ORDER`.
5. Add a test: a snapshot with two "Bangalore Region" links in different sections still validates, and old snapshots without the new fields still work.

**Done when:** `python -m pytest -q` passes, and `/ask` with Person 1's sample snapshot returns the correct `element_id` for the "new ration card" question.

## Person 3: Voice and accessibility (S1, English)

**Files:** `backend/app/services/voice.py`, `extension/src/lib/voice.ts` (only if needed)

1. Get the ElevenLabs key from the sponsor desk. Put `ELEVENLABS_API_KEY` and `ELEVENLABS_VOICE_ID` in your own `backend/.env`.
2. Try 3 voices on these lines and pick the calmest, clearest one for an older listener. Share the voice id with the team.
   - "This page lets you check your ration card request."
   - "Wait. This website is asking for money. Let's check first."
3. Check `POST /speak` returns MP3, and that Read aloud and spoken answers in the side panel use it.
4. Check the fallbacks: with no key, and with the internet off, Nudi still speaks with the browser voice. Clicking any button still stops the voice.
5. Write down how long the first sound takes. If it is over 2 seconds, note it for Stretch 2.

**Done when:** Read aloud uses the ElevenLabs voice on the Hassan page, and the browser voice takes over when the key is removed.

## Person 4: Deployment and testing (S2, AWS)

**Files:** `template.yaml`, `extension/src/config.ts`, `README.md` (deploy notes only)

1. Get the AWS credits and set up the AWS CLI and SAM CLI on your laptop.
2. Run `sam build` and `sam deploy --guided` in ap-south-1 (Mumbai). Put the keys in as parameters when asked. Never commit `samconfig.toml`.
3. Open the `ApiUrl` from the output and check `/health`, `/ask` and the family dashboard link.
4. Put the `ApiUrl` in `extension/src/config.ts`, rebuild, and run the scam demo page against the cloud backend. Keep `http://localhost:8787` in a comment so we can switch back fast.
5. Check that https://hassan.nic.in and https://ahara.karnataka.gov.in/Home/EServices load on the hackathon Wi-Fi (the roadmap checklist).

**Done when:** the extension works with the AWS backend, and both demo pages load on the venue Wi-Fi. Redeploy at the end of the stretch once Person 2's changes are on `main`.

---

## Check-in at 1 hour (5 minutes, everyone)

Each person says in one line: done, working, or stuck. If someone is stuck on a key or an account, someone else helps for 15 minutes.

- Person 1 shares the sample Ahara snapshot, even if `nearby` is not finished.
- Person 4 shares the `ApiUrl`.
- Person 3 shares the voice id.

## End of stretch (10 minutes)

1. Each person opens a small pull request into `main`. Run the checks first (section 3 of the roadmap).
2. Merge in this order: Person 2 (backend), Person 1 (extension), Person 3 (voice), Person 4 (config).
3. Person 4 redeploys to AWS.
4. Together, open the Ahara page and check that the snapshot shows both sections.
5. Tick the done items in `docs/ROADMAP.md`.

## If something goes wrong

| Problem | What to do |
|---|---|
| Sponsor keys are late | Keep building with mock mode. Person 3 and Person 4 help Person 1 test the snapshot on real pages. |
| The AWS deploy fails | Keep the backend local. Don't spend more than 45 minutes on it; move it to Stretch 2. |
| Bedrock model access needs approval | Use the existing fallback AIs for now. Bedrock goes first in `AI_ORDER` once it is approved. |
| Ahara is slow or down | Use the saved sample snapshot for backend work. |

## Next: Stretch 2 (hours 2–6)

C2 finished in the side panel (Show source, highlight from the answer), C3 clarifying questions starting, and Kannada voice for the demo questions.

- S1 English voice is Talia (`OZ0L6eISlOejga3XjDFt`). On Hassan, Read aloud reached playback in 2.90 seconds in an isolated Chromium extension run. Recheck first and repeat playback against the two-second target on the demo laptop.

Carried over from the PR #3 review:

- **Big choices for links in closed menus.** Links inside closed menus can now appear as big choice buttons. Tapping one clicks the hidden link straight away (`runAction` in `extension/src/lib/pageActions.ts`). It should first open the menu and spotlight the link, the same way Show me does, so the person sees where they are going. Owner: Chrome extraction.
