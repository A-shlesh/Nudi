# Problem statement

Older people in India are moving online for electricity bills, banking, government services and
shopping, often alone. Websites are cluttered and written for confident users: timers rush them,
paid extras are ticked without asking, and words like "KYC", "convenience fee" or "auto-debit" are
never explained. Fake "BESCOM bill" or "KYC update" websites look exactly like the real ones, and
one wrong tap on a payment can empty a pension account. Many also read Kannada or Hindi more
comfortably than English.

Family members want to help but are not always nearby, and taking over the person's phone or
password takes away their independence and is itself unsafe.

## What we are building

A calm helper that sits beside any website in the browser and does the following things:


- explains the page in plain words, in English, Kannada or Hindi, on screen and aloud
- turns a busy page into a few big choices and points at the real button
- checks whether a website is genuine (age, look-alike names, https) and warns about scams and
  dark patterns
- always asks before any money is spent, and blocks payments on scam websites
- lets a family member approve a payment or answer a question from their own phone
- never reads or sends passwords, OTPs, card or bank details

The AI may explain, summarise and add warnings. Fixed rules, never the AI, decide when a payment
is stopped. Everything must still work with no AI key and no internet.

## Who it is for

Elderly people using websites on their own, and the family members who look out for them.

For the developers on the team, the repository also ships a git hook that suggests commit messages and a GitHub Action that keeps this README up to date, both usable from the command line.
