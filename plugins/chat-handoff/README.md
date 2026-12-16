# Chat Handoff (`chat-handoff`)

A **⤴ Handoff note for a new session** bar sits above the prompt: press it to write a handoff note for a new session.

Moves a long chat to a new session without losing the thread. Long chats get slow, costly and forgetful;
`/chat-handoff-refresh` reads the conversation and has a model write a handoff note (Goal, Done so far, Current state,
Decisions and preferences, Next steps, Open questions, plus the files the chat touched). This chat is left as it is:
open a new session and the note is already in its prompt box, ready to send. A note waits up to an hour.

## Commands

| Command | What it does |
| --- | --- |
| `/chat-handoff-refresh` | Writes the note for the next new session. |
| `/chat-handoff-refresh <focus>` | The same, telling the note what the new session should focus on. |
| `/chat-handoff-refresh preview` | Shows the note in this chat only. |
| `/chat-handoff-refresh paste` | Puts the last note in the prompt box, for any chat. |


## Files

- `hooks/note.ts`: the pure parts (the digest of the chat, the instruction for the note, the note's final form).
- `hooks/register.tsx`: the command, the bar, and filling a new session's prompt box.
- `hooks/chat-handoff.test.ts`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.
