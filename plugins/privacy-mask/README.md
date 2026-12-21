# Privacy Mask (`privacy-mask`)

Hides private details on screen while you share your screen or record a demo. While it is on, the transcript draws
emails, phone numbers and money amounts as blurred blocks (`▒▒▒▒`), in your messages, Claude's replies, and tool calls
and results. Claude's thinking text is not masked.

The mod starts switched off when Mod Panel is installed. Once it is on, the mask is on (`/privacy-mask off` shows the details). Only the drawing changes. The stored chat, what Claude reads and what `/copy` copies stay exactly as they were.

## Commands

| Command | What it does |
| --- | --- |
| `/privacy-mask` | Switches the mask on or off. |
| `/privacy-mask on` / `off` | Sets it. |
| `/privacy-mask status` | Says whether it is on. |

The choice is kept for new chats.

## What it hides

- **Emails** such as `sam@example.com`. An ssh address such as `git@github.com:owner/repo` is not an email and stays.
- **Phone numbers** with 9 to 15 digits written with spaces, dashes, dots, brackets or a leading `+`. Plain runs of
  digits (ids, timestamps), dates and version numbers stay.
- **Money amounts** next to a currency sign or code: `$1,200`, `€30`, `499 USD`, `₹2,000`, `Rs. 50k`.

## Files

- `hooks/mask.ts`: the rules, pure functions.
- `hooks/register.tsx`: the command and the drawing hooks.
- `hooks/privacy-mask.test.tsx`: tests (`claude plugin test .`).

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install privacy-mask@aadit-mods
```

MIT licence, see `LICENSE`.
