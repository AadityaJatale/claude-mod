# Chat Handoff (`chat-handoff`)

A **⤴ Handoff prompt** bar sits above the prompt: press it to put a full handoff prompt of this chat in the prompt box.

Sums up a long chat as one handoff prompt. `/chat-handoff-refresh` reads the conversation and has a model write it
(Goal, Done so far, Current state, Decisions and preferences, Next steps, Open questions, plus the files the chat
touched), then puts it in this chat's prompt box, ready to edit or send. Nothing is sent for you.

It starts switched off when Mod Panel is installed. Switch it on in the Switchboard (⚙) or with
`/mods on chat-handoff`; the bar shows within half a second.

## Commands

| Command | What it does |
| --- | --- |
| `/chat-handoff-refresh` | Writes the handoff prompt into the prompt box. |
| `/chat-handoff-refresh <focus>` | The same, telling the note what to focus on. |
| `/chat-handoff-refresh preview` | Shows the note as an answer, without filling the box. |
| `/chat-handoff-refresh paste` | Puts the last note in the prompt box, for any chat. |


## Files

- `hooks/note.ts`: the pure parts (the digest of the chat, the instruction for the note, the note's final form).
- `hooks/register.tsx`: the command and the bar.
- `hooks/chat-handoff.test.ts`: tests (`claude plugin test .`).

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install chat-handoff@aadit-mods
```

MIT licence, see `LICENSE`.
