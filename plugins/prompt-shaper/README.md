# Prompt Shaper (`prompt-shaper`)

Turns a long, rambling prompt into a clear brief before Claude reads it. When you send a prompt of 120 words or more,
a small, fast model rewrites it under the headings Goal, Context, Requirements, Constraints and Done when. It keeps
every fact, path, number and question you wrote, and adds nothing. Code, commands and quoted text stay as written.

Short prompts, slash commands and prompts that are mostly code or a pasted log are sent as typed. If the small model
fails or gives back something unusable, your prompt is sent as typed.

## Commands

| Command | What it does |
| --- | --- |
| `/prompt-shaper` | Shows the mode and the word limit. |
| `/prompt-shaper auto` | Shapes every long prompt (the default). |
| `/prompt-shaper ask` | Asks each time whether to shape a long prompt. |
| `/prompt-shaper off` | Leaves prompts alone. |
| `/prompt-shaper undo` | Puts your last shaped prompt, as you typed it, back in the prompt box. |
| `/prompt-shaper words <n>` | Sets the word limit (20 or more). |

The mode and limit are kept for new chats.

## Files

- `hooks/shape.ts`: the pure rules (word count, when to shape, the instruction, how the answer is checked).
- `hooks/register.tsx`: the command and the prompt hook.
- `hooks/prompt-shaper.test.ts`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.
