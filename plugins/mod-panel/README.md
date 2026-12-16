# Mod Panel (`mod-panel`)

One place to see the mods (plugins with hooks) that load in Claude Code and to switch any of them off or on without
uninstalling it. A mod switched off is refused when the mods next load, so none of its parts take effect: no hooks,
commands, tools, skills or settings. Switching it back on lets it load again. After each switch Mod Panel reloads the
mods for you; if the app does not allow that, a toast asks you to run `/reload-plugins`.

## Commands

| Command | What it does |
| --- | --- |
| `/mods` | Lists the mods seen loading, each on or OFF, with version and source. |
| `/mods off <name>` | Switches a mod off. Part of a name is enough when only one mod matches. |
| `/mods on <name>` | Switches it back on. |

The switches are kept for new chats. Mod Panel cannot switch itself off; use `/plugin` for that.

## Good to know

Claude Code asks each mod already admitted about the mods that load after it. A mod that loads before Mod Panel is
not asked about, so it cannot be switched off from here; `/mods` lists only the mods it saw. If a mod you switched
off still runs, disable it with `/plugin` instead.

## Files

- `hooks/panel.ts`: the pure parts (the catalogue, matching a name, the switches, the listing).
- `hooks/register.tsx`: the load check, the command and the reload.
- `hooks/mod-panel.test.ts`: tests (`claude plugin test .`).

MIT licence, see `LICENSE`.

## Footer buttons and the Switchboard

Two buttons sit beside the folder and branch at the bottom of the chat: ↻ reloads the mods, and ⚙ opens the **Mod Switchboard** pane.

The Switchboard lists every installed mod with its commands and an On/Off switch. Mods with settings (Token Guard, Prompt Shaper, Progress Bars, Model & Effort, Theme Studio) come first, each with a **Configure** page whose buttons run that mod's own commands. Switching a mod off empties its `hooks/hooks.json` (the original is kept as `hooks.json.on`), so it goes quiet from your next message, with no reload needed; On puts it back. Every mod is on until you switch it off.
