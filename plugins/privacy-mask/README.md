# Privacy Mask (`privacy-mask`)

Hides private details on screen while you share your screen or record a demo. While it is on, the transcript draws
emails, phone numbers and money amounts as `[email hidden]`, `[phone hidden]` and `[amount hidden]`, in your messages,
Claude's replies and tool results.

It is on as soon as the mod is on (say `/privacy-mask off` to show details). Only the drawing changes. The stored chat, what Claude reads and what `/copy` copies stay exactly as they were.

## Commands

| Command | What it does |
| --- | --- |
| `/privacy-mask` | Switches the mask on or off. |
| `/privacy-mask on` / `off` | Sets it. |
| `/privacy-mask status` | Says whether it is on. |

The choice is kept for new chats. While the mask is on, the status line says `Privacy Mask on`.

## What it hides

- **Emails** such as `sam@example.com`. An ssh address such as `git@github.com:owner/repo` is not an email and stays.
- **Phone numbers** with 9 to 15 digits written with spaces, dashes, dots, brackets or a leading `+`. Plain runs of
  digits (ids, timestamps), dates and version numbers stay.
- **Money amounts** next to a currency sign or code: `$1,200`, `€30`, `499 USD`, `₹2,000`, `Rs. 50k`.

## Files

- `hooks/mask.ts`: the rules, pure functions.
- `hooks/register.tsx`: the command and the drawing hooks.
- `hooks/privacy-mask.test.tsx`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.
