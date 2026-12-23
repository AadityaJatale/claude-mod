# Model & Effort (`effortless`)

Based on effortless 1.72.0 by HeyCubit (MIT, see `LICENSE`), trimmed and reworked. A Haiku judge
reads each prompt and each subagent task and picks the cheapest model and reasoning effort that should do the job well,
inside a level you set. It also has Haiku write compactions, and it draws the band above the prompt.

## Levels

There are two settings, one for the **main chat** and one for **subagents** ("helpers"). Each is one of:

Every job goes to one rung of a ladder of model and effort pairs, from the least work to the most:

Haiku low → Haiku medium → Haiku high → Sonnet low → Sonnet medium → Sonnet high → Opus high → Opus xhigh → Opus max

Each rung is the cheapest pair for that much work. Opus at medium does about what Sonnet does at high, so that job
goes to Sonnet; a job beyond Sonnet at high goes to Opus at high. Haiku stops at high.

| Level | Rungs it may use | Lean |
| --- | --- | --- |
| **Cheap** | Haiku low to Sonnet high; a harder job gets Sonnet at xhigh or max | close calls go a rung lower |
| **Balanced** | all of them | as judged |
| **Smart** | Sonnet low to Opus max | every job a rung higher |

Models: Haiku 5.5, Sonnet 5.6, Opus 5.6. Subagents never run below medium.

Fable is never picked. If you put a chat on Fable yourself, Auto runs its prompts on the models above; with Auto off, the
app's own choice stands. Older versions are left out: Opus 5.5 costs the same as Opus 5.6, and Opus 5 and 4.x, Sonnet 5 and 4.6, and
Haiku 4.5 cost more per token (and more on cache reads) for less ability.

## Logic, per prompt (`prompt.submit`)

1. **Prompt Shaper runs first.** This hook passes the prompt on and judges the text that comes back. A prompt the shaper
   put back in the box as a brief is not judged; the brief is judged when you send it.
2. **You named an effort** ("max effort", "effort: low"): it runs on the chat's model at that effort, no judge.
3. **A short go-ahead** ("go", "ok", "yes") between steps keeps the last pick.
4. **A retry after a cheaper answer** ("no, that's wrong", "still doesn't work") goes back to the chat's own model for
   a few prompts.
5. **Otherwise the judge** (Haiku 5.5, JSON answer: model, effort, how sure it is) picks a pair. `applyLevel` turns it into
   an amount of work (`needOf`: one effort step on a stronger model counts as one more), leans it by the level, and
   takes that rung of `LADDER` inside the level's range. A close call (sure < 0.65) leans toward the level's tip.
6. **Moving down must pay** (`moveDownPays`): a model whose cache is cold has to rewrite the whole chat at twice the
   input price, while the warm one reads it at a twentieth (Opus, Sonnet) or a tenth (Haiku). A cheaper model is used only when that still costs less; otherwise the job stays on the chat's model at the effort
   that does the same work there (`sameWorkOn`). A move
   up is for quality and always happens.
7. **A hard job on a Cheap main chat** (beyond Sonnet at high) goes with a note the model reads beside the prompt:
   hand the hardest parts to subagents, which run at the subagents' level (Balanced by default) on a stronger model.
   Only when that level gives the job a stronger model than the main chat (`delegateHint`).
8. **Mid-turn**, a lower pick waits for the turn to end so the running task is not cut short.
9. The judge never blocks a prompt: if Haiku does not answer, the prompt runs on the chat's model.

## Subagents (`agent.spawn`, `turn.step`)

The judge reads the subagent's task at spawn and sets its model; its effort is set on each of its requests. A subagent
never goes below medium effort (the original measured missed work at low).

## Effort you set yourself

An effort the mod did not send (you changed it in the app) wins, and Auto turns off. On a model where an effort change
rewrites the cache (older versions), the requests keep the app's effort.

## Compaction (`session.compact`)

Haiku 5.5 writes the compaction summary (much cheaper than the chat's model), from the conversation up to 2.4M
characters, keeping the last 6 messages whole. If anything fails, Claude Code's own compaction runs.

## The band above the prompt (`ui.render` → `AbovePrompt`)

One slim line in small text: `Main Balanced  Subagents Balanced  Opus · high  Auto off`. Press a level to move it to
the next one (Cheap, Balanced, Smart, then Cheap again); press Auto to switch it. The model always shows with its
effort: with Auto off, the app's own, read from its settings until the first request.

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
hooks/effortless.test.ts  tests for what the band shows (`claude plugin test .`)
commands/model-effort.md  fallback text when the mod is not loaded
types/index.d.ts          engine types
```

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install effortless@aadit-mods
```
