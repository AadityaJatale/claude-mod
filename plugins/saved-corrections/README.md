# Saved Corrections (`saved-corrections`)

Stops you from correcting Claude about the same thing twice. When a message reads like a correction or a standing
preference ("don't use npm here, use pnpm", "from now on write the test first"), a small, fast model turns it into
one short rule in the background, and a bar above the prompt asks "Save this as a rule?". Press **Yes, save** and the
rule is added to the system prompt of every later chat, so Claude follows it without being told again. Press **No** and
nothing is kept.

Ordinary requests are not sent anywhere: only messages with correction words (don't, never, always, instead, from now
on, and the like) are checked, and the small model answers NONE when the message is only about the task at hand.

## Commands

| Command | What it does |
| --- | --- |
| `/corrections` | Lists the saved rules. |
| `/corrections add <rule>` | Saves a rule you write yourself. |
| `/corrections remove <n>` | Removes rule number n. |
| `/corrections clear` | Removes every rule. |
| `/corrections auto on` / `off` | Turns the "Save this as a rule?" bar on or off. A rule is saved only when you press Yes. |

Up to 50 rules are kept; the oldest goes first.

## Files

- `hooks/rules.ts`: the pure rules (spotting a correction, the question to the small model, checking its answer).
- `hooks/register.tsx`: the command, the prompt hook and the system prompt section.
- `hooks/saved-corrections.test.ts`: tests (`claude plugin test .`).

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install saved-corrections@aadit-mods
```

MIT licence, see `LICENSE`.
