# Development

Run these from the repo root. If `claude` is not on the PATH (the desktop app does not add it), use the full path to
the app's bundled program. On Windows that is
`%APPDATA%\Claude\claude-code\<version>\<hash>\claude.exe`, and the folder changes with each app update.

## Change a mod

1. Edit the files in `plugins/<name>/`.
2. Bump `version` in `plugins/<name>/.claude-plugin/plugin.json`: the last number for a fix, the middle one for a feature.
   `marketplace.json` has no versions.
3. Update what describes it:
   - the mod's `README.md`
   - `description` in `plugin.json` and in `.claude-plugin/marketplace.json`, if what it does changed
   - `plugins/mod-panel/hooks/catalog.ts`, if a command, setting or theme changed (then bump Mod Panel too)
   - the root `README.md` and `docs/`, if they mention it
4. Validate and test.

## Validate

```
claude plugin validate .
claude plugin validate plugins/<name>
```

Validation loads the module the way the app does, so it catches most mistakes that would make a mod silently do
nothing. Run it after every change. Token Guard passes with type warnings (`possibly 'undefined'`, missing `node:test`
types); they are known and harmless.

## Test

| Mods | Command |
| --- | --- |
| Chat Handoff, Model & Effort, Mod Panel, Privacy Mask, Progress Bars, Prompt Shaper, Saved Corrections | `claude plugin test plugins/<name>` |
| Token Guard | `cd plugins/token-guard`, then `node --test "tests/*.spec.ts"` |
| File Tree, Theme Studio | no tests: validate, then check in the app |

Tests import `expect`, `mock` and `test` from `claude-code/testing`. Every engine call the code makes must be answered
by the test, for example `mock.store(on)`, `mock.clock(on)` or `on('ui.toast', () => ({ value: undefined }))`. The
answer goes inside `value`. Keep logic in plain `.ts` files, where it can be tested without the engine.

Tests do not draw the real screen. After a change to a bar, pane, theme or the mask, ask for a check in the app.

## Try it before pushing

The installed mods come from GitHub, so a local change does not show in the app by itself. To run the local code, point
the marketplace at this folder:

```
claude plugin marketplace remove aadit-mods
claude plugin marketplace add <path to this repo>
claude plugin install <name>@aadit-mods
```

Removing a marketplace also removes its mods, so install again the ones you want. To go back, remove it and add
`AadityaJatale/claude-mod`.

## Release

1. Commit to `main`, when the owner asks for it. The message names each mod, its new version and what changed, for
   example: `Chat Handoff 1.6.0: shows or hides its bar within half a second of its switch`.
2. The owner pushes.
3. Update the installed copies and reload:

```
claude plugin marketplace update aadit-mods
claude plugin update <name>@aadit-mods
claude plugin list
```

Check that `plugin list` shows the new version, then run `/reload-plugins` in the chat, or press ↻ in the footer. Some
changes only show in a new chat.

Over a remote connection `/reload-plugins` is not available: restart the app, or open a new chat.

If `plugin update` says the mod is already current, the version was not bumped or the push has not landed.

## Add a mod

1. Create `plugins/<name>/` with `.claude-plugin/plugin.json`, `hooks/hooks.json`, `hooks/register.tsx`, `README.md` and `LICENSE`.
2. Add it to `.claude-plugin/marketplace.json`.
3. Add an entry to `INFO` in Mod Panel's `catalog.ts`, and one to `SHEETS` if it has settings worth a button.
4. Add it to the root `README.md`, [mods.md](mods.md) and, if it calls a model, the table in [architecture.md](architecture.md#network-and-model-use).

## Style

- A header comment in `register.tsx` says what the mod does in a few lines. Other comments say why, not what.
- Pure rules go in their own file, with the engine calls in `register.tsx`.
- Text the user sees is short and plain, and says what to do next.
- Anything read on every drawing is kept in memory, not read from the store or disk each time.
- MIT licence. Keep the notices of the two mods based on other people's work.
