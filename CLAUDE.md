# claude-mods (`aadit-mods` marketplace)

Ten Claude Code mods (plugins whose behaviour lives in a `hooks/register.tsx` module), published as one plugin
marketplace. Plain TypeScript, no build step and no dependencies: Claude Code loads the source files as they are.
The repo is **public**.

## Read next

| When you need | Read |
| --- | --- |
| How a mod is built, the engine API, how the mods affect each other | [docs/architecture.md](docs/architecture.md) |
| What each mod does, its commands, hooks and stored settings | [docs/mods.md](docs/mods.md), then that mod's own `README.md` |
| To change, test, release or install a mod | [docs/development.md](docs/development.md) |
| An error, a mod that does nothing, or odd text | [docs/troubleshooting.md](docs/troubleshooting.md) |
| To add or change a theme | [docs/themes.md](docs/themes.md) |
| Why something is the way it is, and what is still open | [docs/decisions.md](docs/decisions.md) |

If `local/NOTES.md` exists, read it too: it holds notes for this machine only and is not in git.

## Layout

```
.claude-plugin/marketplace.json   the marketplace: lists the ten mods
plugins/<name>/
  .claude-plugin/plugin.json      name, version, description (the version decides whether an update is seen)
  hooks/hooks.json                { "modules": ["./register.tsx"] }
  hooks/register.tsx              the hooks and commands
  hooks/*.ts                      pure logic, tested without the engine
  README.md                       what the mod does, for users
docs/                             how the project works, for contributors and new sessions
local/                            private to this machine, ignored by git
```

## How we work

1. Change the mod here, in the repo. Never edit the installed copy under `~/.claude/plugins/cache/`.
2. Bump `version` in that mod's `plugin.json` for any change to its code. Without a new version, installs do not update.
3. Run `claude plugin validate plugins/<name>` and its tests (commands in [docs/development.md](docs/development.md)).
4. Update that mod's README, and Mod Panel's `hooks/catalog.ts` when a command, setting or theme changed.
5. Commit only when asked. The owner pushes; do not push.
6. After the owner says it is pushed, update the installed mods from GitHub and ask them to run `/reload-plugins`.
7. Say plainly what was checked by tests and what still needs a look in the app. Tests cannot see the drawn screen.

## Rules that are easy to break

- `register` must be a plain function literal, and each hook a function literal. Do not wrap hooks in helpers.
- Do not name a local `on` or `h` in `register.tsx`. Declare `command.run` hooks as `async ($, e) => ...`.
- Use only component names the engine knows in `ui.render`. One unknown name stops the whole mod from loading.
- Fail open: if a hook throws, the prompt, tool call or drawing must go through as if the mod were not there.
- Files are UTF-8 and contain symbols such as `⤴ ↻ ⚙ ▤ ▒`. Do not rewrite them with PowerShell `Set-Content`.
- A simple on/off feature gets one switch, not a set of options.
- Private text is drawn as a blur (`▒▒▒▒`), never as a bracketed label.
- Nothing is sent, saved as a rule, or moved to another chat without the user pressing something.
- Keep private details and company-branded themes out of this public repo.
