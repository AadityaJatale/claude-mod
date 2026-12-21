# Model & Effort (`effortless`)

Based on effortless 1.72.0 by HeyCubit (MIT, see `LICENSE`), trimmed and reworked. A Haiku judge
reads each prompt and each subagent task and picks the cheapest model and reasoning effort that should do the job well,
inside a level you set. It also has Haiku write compactions, and it draws the band above the prompt.

## Levels

There are two settings, one for the **main chat** and one for **subagents** ("helpers"). Each is one of:

| Level | Models it may use | Effort lean |
| --- | --- | --- |
| **Cheap** | Haiku to Sonnet | close calls lean one step lower |
| **Balanced** | Sonnet to Opus | as judged |
| **Smart** | Opus to Fable | close calls lean one step higher |

Models: Haiku 5.5, Sonnet 5.5, Opus 5.5, Fable 5.2. Efforts: low, medium, high, xhigh, max.

## Logic, per prompt (`prompt.submit`)

1. **Prompt Shaper runs first.** This hook passes the prompt on and judges the text that comes back. A prompt the shaper
   put back in the box as a brief is not judged; the brief is judged when you send it.
2. **You named an effort** ("max effort", "effort: low"): it runs on the chat's model at that effort, no judge.
3. **A short go-ahead** ("go", "ok", "yes") between steps keeps the last pick.
4. **A retry after a cheaper answer** ("no, that's wrong", "still doesn't work") goes back to the chat's own model for
   a few prompts.
5. **Otherwise the judge** (Haiku 5.5, JSON answer: model, effort, how sure it is) picks a pair. `applyLevel` keeps the
   model inside the level's range, and moves the effort one step for each model step it moved (Opus at medium does about
   what Sonnet does at high). A close call (sure < 0.65) leans toward the level's tip.
6. **Moving down must pay** (`moveDownPays`): a model whose cache is cold has to rewrite the whole chat at twice the
   input price, while the warm one reads it at a tenth. A cheaper model is used only when that still costs less. A move
   up is for quality and always happens.
7. **Mid-turn**, a lower pick waits for the turn to end so the running task is not cut short.
8. The judge never blocks a prompt: if Haiku does not answer, the prompt runs on the chat's model.

## Subagents (`agent.spawn`, `turn.step`)

The judge reads the subagent's task at spawn and sets its model; its effort is set on each of its requests. A subagent
never goes below medium effort (the original measured missed work at low).

## Effort you set yourself

An effort the mod did not send (you changed it in the app) wins, and Auto turns off. On a model where an effort change
rewrites the cache (Fable), the requests keep the app's effort.

## Compaction (`session.compact`)

Haiku 5.5 writes the compaction summary (much cheaper than the chat's model), from the conversation up to 2.4M
characters, keeping the last 6 messages whole. If anything fails, Claude Code's own compaction runs.

## The band above the prompt (`ui.render` → `AbovePrompt`)

One band shows: both levels, the model and effort in use now, and Auto on or off. It is one line high.

## Commands

| Command | What it does |
| --- | --- |
| `/model-effort` | Shows both levels, Auto, and the start of the last judged prompt. |
| `/model-effort main cheap\|balanced\|smart` | Sets the main chat's level. |
| `/model-effort helpers cheap\|balanced\|smart` | Sets the subagents' level (`subagents` also works). |
| `/model-effort auto on\|off` | Turns the judge on or off. |

`commands/model-effort.md` is only read when the mod did not
load; it tells you to restart Claude Code.

## Files

```
hooks/register.tsx        levels, judge, rules, compaction, band, command
commands/model-effort.md  fallback text when the mod is not loaded
types/index.d.ts          engine types
```

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install effortless@aadit-mods
```
