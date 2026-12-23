# claude-mods

**Ten mods for Claude Code:** spend fewer tokens, see what Claude is doing, and make the app look the way you like.

Install only the ones you want. Everything runs from the mods' own files: no web requests, no update checks. Four of
them make small model calls through Claude Code (Model & Effort, Prompt Shaper, Saved Corrections, Chat Handoff).

[Screenshots](#screenshots) · [Mods](#mods) · [Install](#install) · [Docs](#working-on-the-mods)

## Screenshots

**Mod Panel**: switch mods on and off from one side panel, with Model & Effort and Progress Bars above the prompt.

![Claude Code with the Mod Panel open, the model and effort band and a progress bar](docs/images/mod-panel.jpg)

**File Tree**: your project with git status, showing which files Claude reads and writes.

![Claude Code with the File Tree pane open and two progress bars](docs/images/file-tree.jpg)

## Mods

| Mod | Command | What it does |
| --- | --- | --- |
| [Token Guard](plugins/token-guard) | `/token-guard`, `/token-guard-spend`, `/token-guard-overhead` | Cuts wasted tokens: blocks raw or binary file reads and repeat reads, trims long tool output, asks before dangerous commands, limits web searches, and reports where tokens went. |
| [Model & Effort](plugins/effortless) | `/model-effort` | A Haiku judge picks the model and effort for each prompt and subagent, inside a Cheap, Balanced or Smart level. Uses a few extra Haiku calls. |
| [Prompt Shaper](plugins/prompt-shaper) | `/prompt-shaper` | For a prompt of 150 words or more: asks what is missing, then puts a clear brief in the prompt box for you to send. |
| [Progress Bars](plugins/progress-bars) | `/progress-bars` | A live bar above the prompt for each prompt you send, with steps, time and tokens, and a line for each helper agent. |
| [Saved Corrections](plugins/saved-corrections) | `/corrections` | When you correct Claude, it offers to save a short rule. Press Yes and Claude follows it in every later chat. |
| [Chat Handoff](plugins/chat-handoff) | `/chat-handoff-refresh` | Sums up a long chat as a handoff prompt and puts it in the prompt box. Starts switched off. |
| [Privacy Mask](plugins/privacy-mask) | `/privacy-mask` | Blurs emails, phone numbers and money amounts on screen while you share your screen or record. Starts switched off. |
| [File Tree](plugins/filetree) | `/file-tree` | An IDE-style file tree with git status that shows which files Claude reads and writes. |
| [Theme Studio](plugins/theme-studio) | `/theme-studio <name>` | Animated backdrops, colours, spinners and sounds for the desktop app: Vestirix, Crimson Forge, Code Rain, Neon Night, Deep Space, Paper Light. |
| [Mod Panel](plugins/mod-panel) | `/mods` | Switches any mod off or on and opens its settings, from the footer (↻ ⚙ ▤) or `/mods`. |

## Install

Add this repo as a plugin marketplace, then install the mods you want:

```
claude plugin marketplace add AadityaJatale/claude-mod
claude plugin install token-guard@aadit-mods
claude plugin install effortless@aadit-mods
claude plugin install prompt-shaper@aadit-mods
claude plugin install progress-bars@aadit-mods
claude plugin install saved-corrections@aadit-mods
claude plugin install chat-handoff@aadit-mods
claude plugin install privacy-mask@aadit-mods
claude plugin install filetree@aadit-mods
claude plugin install theme-studio@aadit-mods
claude plugin install mod-panel@aadit-mods
```

Or, inside Claude Code, run `/plugin`, pick the `aadit-mods` marketplace and install from there. Restart Claude Code
after installing. Each mod's own README lists its commands and settings.

To try the mods from a local clone instead:

```
git clone https://github.com/AadityaJatale/claude-mod
claude plugin marketplace add ./claude-mod
```

## Requirements

Claude Code with mod support (desktop app or terminal). File Tree needs `git` on the PATH for its git status.

If one of these mods helps you, a star helps other people find it. Bug reports and ideas are welcome in
[issues](https://github.com/AadityaJatale/claude-mod/issues).

## Working on the mods

Start with [CLAUDE.md](CLAUDE.md). The [docs](docs) folder covers [how the mods are built](docs/architecture.md),
[each mod](docs/mods.md), [changing and releasing them](docs/development.md),
[troubleshooting](docs/troubleshooting.md), [adding a theme](docs/themes.md) and
[past decisions and open items](docs/decisions.md).

## Licence

MIT, see [LICENSE](LICENSE). Model & Effort and File Tree are based on MIT-licensed work by HeyCubit and
Kurt Buhler; their notices are kept in each mod's own `LICENSE`. File Tree's icons come from
material-icon-theme (see `plugins/filetree/third-party/`). Every other mod is original work.
