# Architecture

## What a mod is

A mod is a Claude Code plugin with a hooks module. Claude Code reads `hooks/hooks.json`, loads the module it names, and
calls its exported `register` function once with `on`:

```tsx
import type { Register } from 'claude-code'

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'my-mod', description: '...', immediate: true })
    return next(e)
  })

  on('command.run', { command: 'my-mod' }, async ($, e) => ({ text: `You typed ${e.args}`, isTextDisplayOnly: true }))
}
```

- `$` is the engine: storage, files, the clock, the UI, model calls.
- `e` is the event. Most hooks receive `next`; calling `next(e)` passes it on to other mods and then Claude Code.
- A hook can change the event before `next`, change the result after it, or answer without calling it.

## Events these mods use

| Event | Fires | Used for |
| --- | --- | --- |
| `plugin.register` | another mod is about to load | Mod Panel refuses mods that are off |
| `session.start` | a chat opens | registering commands and tools, loading saved settings, starting timers |
| `prompt.submit` | you send a prompt | Prompt Shaper, the effort judge, spotting corrections, opening a progress bar |
| `prompt.compose` | the system prompt is built | adding saved rules and the progress tool's guide |
| `turn.step` | each model request (streaming) | setting model and effort, counting tokens and cost |
| `turn.complete` | the answer ends | closing bars, booking cost |
| `tool.check`, `tool.call` | Claude uses a tool | read guards, danger questions, trimming output, showing activity in the tree |
| `tool.run` | Claude calls a tool the mod added | the `progress` tool |
| `agent.spawn` | a subagent starts | picking its model |
| `session.compact`, `session.load` | the chat is compacted, cleared or rewound | writing the summary with Haiku, clearing the read memory |
| `command.run` | one of the mod's commands is typed | every command |
| `ui.render` | a part of the screen is drawn | bars, panes, themes, the mask |
| `ui.press`, `ui.input` | a button or field is used | bars and panes |

`turn.step` is a stream, so its hook must be `async function* ($, e, next)` and use `yield* next(e)`.

## Engine calls worth knowing

| Call | Note |
| --- | --- |
| `$.store.get/set/delete` | Kept for each mod, shared by every chat. This is where settings live. |
| `atom`, `read`, `update` | State for one session that survives a mod reload. Declared in the mod's `types/index.d.ts`. |
| `$.ui.invalidate('ui.render')` | Redraws. Needed after any state change the screen should show. |
| `$.ui.resolve(e)` | Gives the parts to draw with (`Box`, `Text`, `Button`, `Input`, `Svg`) for the desktop or the terminal. |
| `$.ui.toast`, `$.ui.ask`, `$.ui.open` | A short notice, a question with options, a side pane. |
| `$.prompt.fill({ text })` | Puts text in the prompt box of this chat. It does not send it. |
| `$.command.run` | Runs another command. Not possible while a command is still answering, so use `$.clock.after`. |
| `$.model.complete` | One small model call. Check `isAnswered`; never block a prompt on it. |
| `$.clock.every/after` | Timers. |

There is no call that opens a separate chat. `$.session.load` replaces the current one.

## How the mods fit together

**The area above the prompt** (`AbovePrompt`) is shared by Model & Effort, Progress Bars, Saved Corrections and Chat
Handoff. Each calls `next(e)` and stacks its own row with the result, so none hides another. Chat Handoff and Saved
Corrections draw nothing extra while the app shows a survey (`e.props.hasSurvey`).

**Prompt Shaper and the effort judge** both hook `prompt.submit`. The judge reads the prompt before calling `next(e)`,
so it can attach a note the model reads (`context`). The shaper either passes a prompt on unchanged or drops it (the
brief goes in the box); the judge applies its pick only when the prompt was not dropped, so either load order works.

**Mod Panel** depends on the others only by name. Its `hooks/catalog.ts` lists each mod's title, summary, commands and
Configure buttons, and those buttons run the mod's own commands. A mod's settings stay in that mod.

### How On and Off work

| Step | What happens |
| --- | --- |
| 1 | Mod Panel keeps the list of mods that are off in its own store (`off`). |
| 2 | It writes `{ "<mod>": false }` to `~/.claude/mods/switches.json`; on removes the key. |
| 3 | For most mods it also empties the installed `hooks/hooks.json` and keeps the original as `hooks.json.on`. The mod goes quiet after the next message or a reload. |
| 4 | At each session start it applies the switches again, because an update installs a fresh, full `hooks.json`. |
| 5 | `plugin.register` refuses a mod that is off, as a second guard. |

Chat Handoff is different. It is in `SELF_SWITCHED`, so it stays loaded and reads `switches.json` twice a second. That
is why its bar appears and disappears within half a second.

Privacy Mask and Chat Handoff are in `OFF_BY_DEFAULT`: they are switched off once, the first time Mod Panel sees them.

## Where things are kept

| What | Where |
| --- | --- |
| Source | this repo |
| Installed copies | `~/.claude/plugins/cache/aadit-mods/<name>/<version>/` |
| Which mods are installed, and their folders | `~/.claude/plugins/installed_plugins.json` |
| On/Off switches | `~/.claude/mods/switches.json` |
| Each mod's settings | its `$.store` (keys in [mods.md](mods.md)) |
| Full output of trimmed commands | the session scratchpad, `token-guard-logs/` |

## Network and model use

No mod makes web requests or checks for updates. Some make small model calls through Claude Code:

| Mod | Model | When |
| --- | --- | --- |
| Model & Effort | Haiku 5.5 | judging a prompt or subagent task, writing a compaction |
| Prompt Shaper | Haiku | up to two calls for a prompt of 150 words or more |
| Saved Corrections | Haiku | one call when a message reads like a correction |
| Chat Handoff | Sonnet | one call when you ask for a handoff prompt |
