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

## Footer buttons

A row of buttons sits beside the folder and branch at the bottom of the chat: one icon per mod, plus the power icon (Switchboard). Click a mod's button to switch it off or on (a cross before the icon marks one that is off); the mods reload to apply it. The power icon shows the full list.
