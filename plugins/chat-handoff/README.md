# Chat Handoff (`chat-handoff`)

A **⤴ Handoff prompt** bar sits above the prompt: press it to put a full handoff prompt of this chat in the prompt box.

Sums up a long chat as one handoff prompt. `/chat-handoff-refresh` reads the conversation and has a model write it
(Goal, Done so far, Current state, Decisions and preferences, Next steps, Open questions, plus the files the chat
touched), then puts it in this chat's prompt box, ready to edit or send. Nothing is kept for another chat or session.

## Commands

| Command | What it does |
| --- | --- |
| `/chat-handoff-refresh` | Writes the handoff prompt into the prompt box. |
| `/chat-handoff-refresh <focus>` | The same, telling the note what to focus on. |
| `/chat-handoff-refresh preview` | Shows the note in this chat only. |
| `/chat-handoff-refresh paste` | Puts the last note in the prompt box, for any chat. |


## Files

- `hooks/note.ts`: the pure parts (the digest of the chat, the instruction for the note, the note's final form).
- `hooks/register.tsx`: the command and the bar.
- `hooks/chat-handoff.test.ts`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.
