# Mod Panel (`mod-panel`)

One place to see the installed mods (plugins with hooks), switch any of them off or on without uninstalling it, and
open its settings.

## Footer buttons

Three buttons sit beside the folder and branch at the bottom of the chat:

| Button | What it does |
| --- | --- |
| ↻ | Reloads the mods. |
| ⚙ | Opens the **Mod Switchboard** pane. |
| ▤ | Opens or closes the file tree. Shown while File Tree is installed and on. |

## The Switchboard

It lists every installed mod with what it does, its commands and an On/Off switch. Mods with settings come first, each
with a **Configure** page whose buttons run that mod's own commands: Token Guard, Saved Corrections, Progress Bars,
Model & Effort, File Tree and Theme Studio.

## Commands

| Command | What it does |
| --- | --- |
| `/mods` | Lists the mods, each on or OFF, with version and source. |
| `/mods off <name>` | Switches a mod off. Part of a name is enough when only one mod matches. |
| `/mods on <name>` | Switches it back on. |

## How switching works

- **Off** empties the installed mod's `hooks/hooks.json` (the original is kept beside it as `hooks.json.on`) and notes
  it in `~/.claude/mods/switches.json`. The mod goes quiet after your next message, or at once with ↻. `/mods` reloads
  the mods for you. **On** puts the file back.
- **Chat Handoff** watches the switches file itself, so it shows or hides within half a second.
- Switches are kept for every chat, and are applied again after a mod is updated.
- Privacy Mask and Chat Handoff start switched off. Every other mod starts on.
- Mod Panel cannot switch itself off; use `/plugin` for that.

## Files

- `hooks/catalog.ts`: what it knows about each mod (title, summary, commands, Configure buttons) and which start off.
- `hooks/panel.ts`: the pure parts (matching a name, the switches, the listing, the icons).
- `hooks/register.tsx`: the footer, the Switchboard, the command and the switching.
- `hooks/mod-panel.test.ts`: tests (`claude plugin test .`).

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install mod-panel@aadit-mods
```

MIT licence, see `LICENSE`.
