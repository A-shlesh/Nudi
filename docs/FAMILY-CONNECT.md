# Family Connect: scan once, stay connected

The plan to replace the 6-digit pairing code with a QR code / WhatsApp link, and to let her connect **as many family members as she wants**. Split into 4 parts so 4 people can work at the same time without touching the same files. Follow the rules in `docs/STRETCH-2.md` (GitHub, clean code, privacy).

---

## Why we are changing it

Today: she taps **Connect**, Nudi shows a 6-digit code for 10 minutes, the family member types it on the dashboard, then she taps **Allow**. Three steps, typing, and one real problem:

- **Nudi teaches her to read a code out to someone.** That is exactly how OTP scams work ("tell me the code you got"). A safety product should never build that habit.
- Only **one** family member can be connected.

Why not "auto-connect on the same Wi-Fi": the family member who helps is usually in another city, a Chrome extension cannot discover devices on the local network, and matching public IP addresses breaks on mobile data and would link strangers on café Wi-Fi.

What real products do:

| Product | How you connect |
|---|---|
| WhatsApp Web | Scan a QR code |
| Google Family Link, Apple Family Sharing | Send an invite link, the other person accepts |
| Carefull, bank "trusted contact" | Trusted people added once, kept forever |
| Life360 | A code (the step people complain about) |

## The new flow

1. In the side panel's **Family** section she taps **Add family**.
2. Nudi shows a **QR code** and a **Send on WhatsApp** button.
   - Sitting next to her: the family member scans the QR with the phone camera.
   - Far away: she taps Send on WhatsApp, chooses her son, and he taps the link.
3. The dashboard opens on their phone, already joined. It asks only for their name ("Sushant") and shows "Waiting for Ajji to allow".
4. Nudi says aloud: *"Sushant wants to help you. Allow?"* One big **Allow** button, one small **Don't allow**.
5. Done. Sushant stays connected until she removes him. She can tap **Add family** again for her daughter, her neighbour, anyone. **No limit.**

The Allow step stays on purpose: if an invite link is forwarded to a stranger, she still has to say yes. It is also a good point to say to judges.

### What she sees once people are connected

```
Family                                   On
  Sushant (son)            connected   [Remove]
  Priya (daughter)         connected   [Remove]
  [ + Add family ]
  [ Share with family: On ]
  What family can see ▸
```

### Who gets what

- **Approvals ("Ask family first"):** sent to **everyone** connected. The **first** person to answer decides. The others see "Priya said Yes" and their buttons turn off. The elder's panel says who decided (`decidedBy.ts` already exists).
- **Questions and replies:** every connected person sees her questions; any of them can reply. Each reply shows the name of who sent it.
- **Feed and weekly note:** the same for everyone.
- **Call number:** each person can save their own number. "Call family" calls the person who most recently answered, or shows a short list if there are several.
- **Sharing On/Off:** one switch for everyone. **Remove** cuts off only that person, at once.

---

## Technical design

### Invite token (replaces the 6-digit code)

- `POST /family/invite` (elder token) returns `{ invite_url, qr_svg, expires_in_seconds }`.
- The invite is a random secret from `secrets.token_urlsafe(24)`, **single-use**, valid for **10 minutes**. Store only its hash.
- The URL is `<dashboard>/#join=<family_id>.<secret>`. The secret goes **after the `#`**, so it never reaches server logs or browser history sync.
- Long random tokens cannot be guessed, so the wrong-guess rate limiter and the code table go away. Keep the limit on how many invites one elder can create (10 per 10 minutes).
- The QR is an SVG made on the backend with the pure-Python library `segno` (add to `backend/requirements.txt`). The extension needs no new dependency.

### Family record: a list of helpers instead of one

Before:

```python
{"family_id", "elder_name", "family_name", "status", "sharing_on",
 "elder_token_hash", "family_token_hash", "code_expires_at", "created_at"}
```

After:

```python
{
  "family_id": "a1b2c3d4e5f6",
  "elder_name": "Ajji",
  "sharing_on": True,
  "elder_token_hash": "...",
  "invites": {"<invite hash>": {"expires_at": 1764600000.0}},
  "helpers": {
    "h_7f3a": {"name": "Sushant", "token_hash": "...", "status": "request",   # request -> connected
               "call_number": None, "joined_at": 1764599000.0},
  },
  "created_at": 1764590000.0,
}
```

- The family exists from the first time she opens the Family section (`POST /family/start`, returns the elder token). No "waiting" status any more.
- A helper token is `family_id.helper.<helper_id>.<secret>`. `helper_family()` finds that helper and accepts only `status == "connected"`.
- Removing a helper deletes their entry, so their token stops working at once.

### API

| Method and path | Who | What |
|---|---|---|
| `POST /family/start` | elder | Create the family once, return elder token |
| `POST /family/invite` | elder | New single-use invite: URL + QR SVG |
| `POST /family/join` | anyone with the invite | `{invite, name}` → helper token, status `request` |
| `GET /family/state` | elder | Sharing on/off, list of helpers with name and status |
| `POST /family/helpers/{id}/answer` | elder | `{allow}`: connect or drop a waiting helper |
| `DELETE /family/helpers/{id}` | elder | Remove one person |
| `POST /family/sharing` | elder | Unchanged |
| `GET /family/me` | helper | Their own status (dashboard polls while waiting) |
| Feed, digest, questions, approvals, call number | helper | Unchanged paths; responses now include `decided_by` / `replied_by` names |

Remove: `/family/pair/start`, `/family/pair/join`, `/family/pair/status`, `/family/pair/answer`, `/family/unpair`, and `put_code` / `get_code` / `delete_code` in `storage.py`.

### Approvals with many helpers

In `decide()`, the first decision wins (the existing `409 Already answered` check already does this). Save `decided_by = helper name` on the approval. The dashboard shows "Priya said Yes" on a card someone else answered.

### Demo mode

`NUDI_DEMO_FAMILY=1` in `backend/.env` creates a family with **Sushant already connected**, and prints a dashboard link with his token in the terminal from `start.ps1` / `start.sh`. Pairing live on stage takes about 10 seconds; if Wi-Fi fails, the rest of the demo still works.

### Phone must reach the backend

The backend runs on the laptop (port 8787). `localhost` in a QR code does not work on a phone. Either:

- start the backend on `0.0.0.0` and put the laptop's **local network IP** in the invite URL (setting `NUDI_PUBLIC_URL`, defaulting to the detected local IP), with the phone on the same Wi-Fi as the laptop; or
- deploy with the AWS SAM template and use that URL.

---

## Who builds what (4 people, separate files)

### Person 1: backend family records and invites

Files: `backend/app/family.py` (pairing and tokens part), `backend/app/storage.py`, `backend/requirements.txt`, new `backend/app/invite_qr.py`.

- [ ] New family record shape with `helpers` and `invites`.
- [ ] `start`, `invite`, `join`, `state`, `answer`, remove helper, `me` routes.
- [ ] `helper_family()` reads the helper id from the token.
- [ ] Delete the code table, the code routes and the wrong-guess limiter.
- [ ] `NUDI_PUBLIC_URL` and demo mode.

### Person 2: backend features for many helpers

Files: `backend/app/family.py` (approvals, questions, feed, call number part), `backend/app/schemas.py`.

Start after Person 1 merges the record shape, or agree on it first (it is written above).

- [ ] `decided_by` on approvals, `replied_by` on replies.
- [ ] Call number saved per helper.
- [ ] Feed and digest use the helper's name instead of `family_name`.
- [ ] Events: `helper_joined`, `helper_removed` instead of `paired`.

### Person 3: side panel (extension)

Files: `extension/src/lib/familyPanel.ts`, `extension/src/lib/familyClient.ts`, `extension/src/types.ts`, `extension/src/background.ts` (only the `family:` handler), `extension/src/lib/familyHelp.ts`, translations in `en.ts`, `kn.ts`, `hi.ts`.

- [ ] People list with Remove, and an **Add family** button.
- [ ] Invite view: big QR, **Send on WhatsApp** (`https://wa.me/?text=<message + link>`), Cancel.
- [ ] A waiting helper opens the section and speaks "*name* wants to help you. Allow?".
- [ ] Show who decided an approval and who replied to a question.
- [ ] Call family when there are several numbers.
- [ ] All text in all three languages.

### Person 4: family dashboard and tests

Files: `family-dashboard/index.html`, `family-dashboard/app.js`, `family-dashboard/i18n.js`, `family-dashboard/style.css`, `backend/tests/test_family_*.py`.

- [ ] Remove the code form. On load, read `#join=...`, then remove it from the address bar with `history.replaceState`.
- [ ] Join screen: "Ajji invited you to help. Your name: [ ] [Join]", then "Waiting for Ajji to allow".
- [ ] Show "Priya said Yes" on cards someone else answered.
- [ ] Rewrite `test_family_pairing.py` for invites. New tests: invite used twice fails, expired invite fails, removed helper gets 401, two helpers answer the same approval (second gets 409), waiting helper cannot read the feed.

## Done when

- [ ] Phone scans the QR → joins → she taps Allow → connected, with no typing on her side.
- [ ] A second and third person can join the same way.
- [ ] An approval goes to all of them; the first answer wins and the others see who answered.
- [ ] Removing one person stops only their access, at once.
- [ ] No 6-digit code anywhere in the code, the UI or the translations.
- [ ] `python -m pytest -q` and `npm run typecheck && npm run build` pass.

## Stage script

"Ajji taps **Add family**. Sushant scans with his phone. Nudi asks *'Sushant wants to help you. Allow?'*. She taps Allow. That's it. Nudi never asks her to read out a code, because that's what scammers do. From now on, any risky payment goes to Sushant and Priya, and whoever answers first decides."
