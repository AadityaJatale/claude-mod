# claude-mods

Ten Claude Code mods. Everything runs from the mods' own files: no web requests, no update checks.

| Mod | Command | What it does |
| --- | --- | --- |
| [Token Guard](plugins/token-guard) | `/token-guard`, `/token-guard-spend`, `/token-guard-overhead` | Cuts wasted tokens: blocks raw or binary file reads and repeat reads, trims long tool output, asks before dangerous commands, limits web searches, and reports where tokens went. |
| [Model & Effort](plugins/effortless) | `/model-effort` | A Haiku judge picks the model and effort for each prompt and subagent, inside a Cheap, Balanced or Smart level. Uses a few extra Haiku calls. |
| [Prompt Shaper](plugins/prompt-shaper) | `/prompt-shaper` | Turns a long, rambling prompt into a clear brief (goal, context, requirements, done when) before Claude reads it. |
| [Progress Bars](plugins/progress-bars) | `/progress-bars` | Live progress bars above the prompt for Claude's multi-step work, with a line for each helper agent running. |
| [Saved Corrections](plugins/saved-corrections) | `/corrections` | When you correct Claude, the correction becomes a short rule it follows in every later chat. |
| [Chat Handoff](plugins/chat-handoff) | `/chat-handoff-refresh` | Moves a long chat to a fresh one, carried over by a handoff note. |
| [Privacy Mask](plugins/privacy-mask) | `/privacy-mask` | Hides emails, phone numbers and money amounts on screen while you share your screen or record. |
| [File Tree](plugins/filetree) | `/file-tree` | An IDE-style file tree with git status that shows which files Claude reads and writes. |
| [Theme Studio](plugins/theme-studio) | `/theme-studio <name>` | Animated backdrops, colours, spinners and sounds for the desktop app: Crimson Forge, Code Rain, Neon Night, Deep Space, Paper Light. |
| [Mod Panel](plugins/mod-panel) | `/mods` | Lists the mods that load and switches any of them off or on. |

## Install

Add this repo as a plugin marketplace, then install the mods you want:

```
claude plugin marketplace add <your-github-name>/<repo>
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
git clone https://github.com/<your-github-name>/<repo>
claude plugin marketplace add ./<repo>
```

## Requirements

Claude Code with mod support (desktop app or terminal). File Tree needs `git` on the PATH for its git status.

## Licence

MIT, see [LICENSE](LICENSE). Model & Effort and File Tree are based on MIT-licensed work by HeyCubit and
Kurt Buhler; their notices are kept in each mod's own `LICENSE`. File Tree's icons come from
material-icon-theme (see `plugins/filetree/third-party/`). Every other mod is original work.
