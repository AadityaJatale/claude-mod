# Chat Handoff (`chat-handoff`)

A **⤴ New chat from this discussion** bar sits above the prompt: press it to start a fresh chat from a handoff note.

Moves a long chat to a fresh one without losing the thread. Long chats get slow, costly and forgetful;
`/chat-handoff-refresh` reads the conversation, has a model write a handoff note (Goal, Done so far, Current state,
Decisions and preferences, Next steps, Open questions, plus the files the chat touched), and starts a fresh chat whose
first message is that note. Claude reads it and carries on from the next steps.

Where the app does not let a mod swap the chat itself, the note is kept and a toast asks you to run `/clear`: the
fresh chat then opens with the note in the prompt box, ready to send.

## Commands

| Command | What it does |
| --- | --- |
| `/chat-handoff-refresh` | Writes the note and moves to a fresh chat. |
| `/chat-handoff-refresh <focus>` | The same, telling the note what the fresh chat should focus on. |
| `/chat-handoff-refresh preview` | Shows the note in this chat and moves nowhere. |
| `/chat-handoff-refresh paste` | Puts the last note in the prompt box, for any chat. |

The old chat stays saved; `/resume` goes back to it.

## Files

- `hooks/note.ts`: the pure parts (the digest of the chat, the instruction for the note, the note's final form).
- `hooks/register.tsx`: the command, the swap, and filling the prompt box after `/clear`.
- `hooks/chat-handoff.test.ts`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.
