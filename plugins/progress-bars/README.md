# Progress Bars (`progress-bars`)

Shows Claude's multi-step work as live progress bars above the prompt, so you can see at a glance which step it is
on and how much is left. Claude gets a `progress` tool and a short note in its system prompt: for a task of three or
more steps it creates a bar with a title and step names, then moves it on as each step finishes. A failed step turns
the bar red with a one-line note. Finished bars clear when the turn ends.

While helper agents (subagents) run, each gets its own line under the bars with a spinner and what it is doing.

## Commands

| Command | What it does |
| --- | --- |
| `/progress-bars` | Shows whether bars are on, and the bars now shown. |
| `/progress-bars on` / `off` | Turns the bars, the tool's note to Claude and the band on or off. Kept for new chats. |
| `/progress-bars clear` | Removes the bars now shown. |

## The tool

`mcp__progress-bars__progress` takes `id` plus any of: `title` and `steps` (create or replan), `next: true` (the
active step is done, start the next), `done` (step titles), `active` (a step title), `failed` and `note`, and `state`
(`running`, `done`, `error`). It answers with a one-line summary such as `b: 1/3, running, active "Code"`.

## Files

- `hooks/bars.ts`: the pure parts (how a call changes the bars, labels, the note for Claude, the tool's schema).
- `hooks/register.tsx`: the command, the tool, the helper-agent lines and the band above the prompt.
- `types/index.d.ts`: the session state it keeps.
- `hooks/progress-bars.test.tsx`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.

## Prompt bars

Each prompt you send opens a bar at once. It shows the prompt, step cells (▰▰▱▱: sent, thinking, working, replying, or the steps Claude reports), the percentage, the elapsed time and the tokens used. When Claude reports steps with the `progress` tool they fold into that bar (`2 of 5 · step name`). When the answer ends the bar turns green and stays, so you can see how long it took and what it cost. Close one with its ✕. `/progress-bars max <n>` sets how many stay (1 to 8), `/progress-bars autoclose` makes finished bars leave at your next prompt, and `/progress-bars agents` folds or shows the helper rows.
