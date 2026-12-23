# The ten mods

A short reference for each mod. Its own README has the detail, and its `plugin.json` has the current version.
"Stored" lists the keys in the mod's `$.store`, which are shared by every chat.

| Mod | Folder | Command | Configure page |
| --- | --- | --- | --- |
| Token Guard | [`token-guard`](../plugins/token-guard/README.md) | `/token-guard`, `/token-guard-spend`, `/token-guard-overhead` | yes |
| Model & Effort | [`effortless`](../plugins/effortless/README.md) | `/model-effort` | yes |
| Prompt Shaper | [`prompt-shaper`](../plugins/prompt-shaper/README.md) | `/prompt-shaper` | no |
| Progress Bars | [`progress-bars`](../plugins/progress-bars/README.md) | `/progress-bars` | yes |
| Saved Corrections | [`saved-corrections`](../plugins/saved-corrections/README.md) | `/corrections` | yes |
| Chat Handoff | [`chat-handoff`](../plugins/chat-handoff/README.md) | `/chat-handoff-refresh` | no |
| Privacy Mask | [`privacy-mask`](../plugins/privacy-mask/README.md) | `/privacy-mask` | no |
| File Tree | [`filetree`](../plugins/filetree/README.md) | `/file-tree` | yes |
| Theme Studio | [`theme-studio`](../plugins/theme-studio/README.md) | `/theme-studio` | yes |
| Mod Panel | [`mod-panel`](../plugins/mod-panel/README.md) | `/mods` | it is the panel |

## Token Guard

Cuts wasted tokens with local rules and no model calls. It blocks raw, binary and repeat reads, trims long command
output, asks before dangerous commands, limits web searches per prompt, and reports spend.

- **Code:** `hooks/register.tsx` connects the rules. Each feature is one file in `hooks/rules/`. Limits are in `hooks/config.ts`.
- **Stored:** `user-lists` (block, danger, protect), `ledger` (30 days of cost by task type), `model-ledger`, `targeted-tests`, `subagents`. The last two are off by default.
- **Tests:** `tests/*.spec.ts`, run with Node.

## Model & Effort (`effortless`)

A Haiku judge picks the model and effort for each prompt and subagent, inside a Cheap, Balanced or Smart level. It also
writes compactions with Haiku and draws the band above the prompt. On a Cheap main chat, a hard job carries a note to
hand its hardest parts to subagents. Based on effortless 1.72.0 by HeyCubit (MIT).

- **Code:** one file, `hooks/register.tsx`. The model ids are in `MODELS` at the top; update them when new models come out,
  with `priceOf`, `CACHE_READ` and `cacheSafe`. Each level is a range of `LADDER`, the model and effort pairs from Haiku low to Opus max; every level uses more than
  one model, and none uses Fable.
- **Stored:** `mainLevel`, `helperLevel`, `isAuto`, `pick`.
- **Tests:** `hooks/effortless.test.ts` (what the band shows, the levels, the delegate note and the cost rule).

## Prompt Shaper

For a prompt of 150 words or more, it asks about missing details, writes a clear brief and puts it in the prompt box.
It never sends anything itself.

- **Code:** `hooks/shape.ts` has the rules and the prompts for the small model. `MIN_WORDS` is the 150.
- **Stored:** `mode` (`ask` or `off`), `lastOriginal` (for `undo`).
- **Tests:** `hooks/prompt-shaper.test.ts`.

## Progress Bars

A one-line bar for each prompt, with time, tokens and steps. It stays after the answer. Claude reports steps with the tool
`mcp__progress-bars__progress`, and each subagent gets its own row.

- **Code:** `hooks/bars.ts` has the logic, the tool's schema and the guide added to the system prompt.
- **Stored:** `off`, `max` (1 to 5, default 5), `autoclose`, `agents`.
- **Tests:** `hooks/progress-bars.test.tsx`.

## Saved Corrections

When a message reads like a correction, Haiku turns it into a short rule and a bar asks "Save rule?". Only
**Save** keeps it. Saved rules go into the system prompt of every chat.

- **Code:** `hooks/rules.ts` has the trigger words, the question to Haiku and the checks on its answer.
- **Stored:** `rules` (up to 50, each up to 200 characters), `auto` (whether it offers).
- **Tests:** `hooks/saved-corrections.test.ts`.

## Chat Handoff

The **⤴ Handoff prompt** bar, or the command, has Sonnet sum up this chat and puts the result in this chat's prompt box.
It starts switched off.

- **Code:** `hooks/note.ts` builds the digest and the note. `hooks/register.tsx` has the bar, the command and the switch check.
- **Stored:** `lastNote` (for `paste`).
- **Tests:** `hooks/chat-handoff.test.ts`.

## Privacy Mask

Draws emails, phone numbers and money amounts as `▒▒▒▒` in your messages, Claude's replies and tool calls and results.
Only the drawing changes: what Claude reads, what is stored and what `/copy` copies stay the same. The mod starts
switched off; once it is on, the mask is on.

- **Code:** `hooks/mask.ts` has the patterns. The hooks cover `UserMessage`, `AssistantMessage`, `ToolUse` and `ToolResult`, so thinking text is not masked.
- **Stored:** `isOn`.
- **Tests:** `hooks/privacy-mask.test.tsx`.

## File Tree

A file tree in a side pane with git status, search, previews, diffs and live marks on the files Claude reads and
writes. Based on claude-code-filetree 0.11.0 by Kurt Buhler (MIT).

- **Code:** many small files in `hooks/`, grouped in the README. They stay in one folder so upstream updates can be merged.
- **Settings:** `userConfig` in `plugin.json`, not the store. The store holds only the guarded paths.
- **Tests:** none here.

## Theme Studio

Changes the whole desktop look: backdrop, colours, message boxes, spinner and sounds. The terminal has no backdrop.

- **Code:** `THEMES` in `hooks/register.tsx`, the drawings in `hooks/scenes.ts`. See [themes.md](themes.md).
- **Stored:** `theme`.
- **Tests:** none.

## Mod Panel

Adds three footer buttons: ↻ reloads the mods, ⚙ opens the Mod Switchboard, ▤ opens or closes the file tree (shown when
File Tree is installed and on). The Switchboard has an On/Off switch for each mod and a Configure page for six of them.

- **Code:** `hooks/catalog.ts` is what it knows about each mod, `hooks/panel.ts` is the pure logic, `hooks/register.tsx` draws and switches.
- **Stored:** `off`, `seen`, `installed`, `defaulted`.
- **Tests:** `hooks/mod-panel.test.ts`.
- How switching works: [architecture.md](architecture.md#how-on-and-off-work).
