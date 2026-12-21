# Token Guard (`token-guard`)

Cuts wasted tokens with local rules only: no model calls, no network. Every hook fails open: if a rule throws, the call
goes through as it would without the mod.

## Features

### 1. Read guard (`tool.call` on `Read`)
Before a `Read` runs, [`rules/read-guard.ts`](hooks/rules/read-guard.ts) checks the path:

- **Your block list** (`/token-guard block ...`): a match is denied with "is on your block list".
- **Blocked folders** (`config.ts` → `blockedDirs`): `raw`, `node_modules`, `.next` anywhere in the path.
- **Blocked file types** (`blockedExts`): `parquet`, `sqlite`, `sqlite3`, `db`, `pdf`, `zip`, `7z`, `gz`, `tgz`, `tar`,
  `rar`. The deny message says what to do instead (for example "query it with sqlite3"). A PDF read with `pages` is
  allowed.

Paths are matched lowercase with `/` separators, so Windows and macOS spellings both work
([`rules/paths.ts`](hooks/rules/paths.ts)).

### 2. Duplicate-read stop (`tool.call` on `Read`)
[`rules/tracker.ts`](hooks/rules/tracker.ts) remembers what was read this session: path, modified time, size, range
and turn. A second read of the same unchanged file (or a range already covered by a whole read) is denied once with a
message naming the turn it was read in. A repeat of the same read then goes through. An edit by Claude, a compaction,
`/clear` or a rewind (`session.compact`, `session.load`) clears the memory, so a stale read is never blocked.

### 3. Output trimmer (`tool.call` on `Bash` / `PowerShell`)
[`rules/trim.ts`](hooks/rules/trim.ts):

- **Noisy commands** (pytest, pip/uv install, npm/pnpm/yarn, `tsc`, webpack/vite/next builds, scrapy, playwright,
  anything with "crawl" or "scrape") are trimmed in three passes: pure noise (progress bars, spinners) is stripped;
  runs of 5 or more lines of the same shape collapse to one line plus a count; if the output is still longer than
  `trimMinLines` (120), only the first 3 and last 40 lines are kept, plus every error-looking line with its context and
  whole tracebacks. Hidden spans are marked "N lines hidden, none look like errors". The full output is saved in the
  session scratchpad under
  `token-guard-logs/bash-<time>.log`, and the trimmed result names that file so Claude can Grep it.
- **pytest** gets `-q --tb=line` added, unless the command already picks its own verbosity.

### 4. Danger check (`tool.call` on shell and file tools)
[`rules/danger.ts`](hooks/rules/danger.ts) asks **Allow once / Block** before:

- recursive deletes (`rm -r`, `Remove-Item -Recurse`, `del /s`, `rmdir /s`), `git reset --hard`, `git clean`;
- any command that writes to a protected path (`config.ts` → `protectedPaths`, plus your `protect` list);
- any command containing text on your `danger` list;
- a `Write`, `Edit` or `NotebookEdit` on a protected path.

If nobody answers (an unattended run), the call is blocked.

### 5. Search budget (`tool.call`, any tool)
[`rules/search-budget.ts`](hooks/rules/search-budget.ts) counts `WebSearch`, `WebFetch` and MCP search or fetch tools
per prompt. Past `searchBudget` (8) it asks **Allow 5 more / Stop searching**. Stop tells Claude to answer with what it
has.

### 6. Spend tracking and `/token-guard-spend`
- `turn.step` records each model request: model, tokens, cost (the session's own cost estimate before and after),
  cache misses on the main chat with their causes, and plan-limit readings ([`rules/insights.ts`](hooks/rules/insights.ts)).
- `tool.call` records how many characters each tool returned.
- `turn.complete` books the turn's cost under a task type guessed from the prompt (crawl, ocr, web, research, code,
  other) in a 30-day ledger ([`rules/ledger.ts`](hooks/rules/ledger.ts)), and the per-model spend per day.
- `/token-guard-spend` answers in the chat as a card ([`rules/usage-view.ts`](hooks/rules/usage-view.ts)): spend by
  model and tool, the plan-limit pace (burn rate), cache misses, the costliest prompts and plain recommendations.

### 7. `/token-guard-overhead`
[`rules/overhead.ts`](hooks/rules/overhead.ts) reads the session's context breakdown and lists the fixed cost every
request pays before you type: CLAUDE.md and memory files, MCP servers (heaviest first, anything over 2k flagged), skills
and custom agents. Paths are hidden when the session is stored off this machine.

### 8. Targeted tests (opt-in, off by default)
After a successful `Write` or `Edit`, [`rules/targeted-tests.ts`](hooks/rules/targeted-tests.ts) looks for the one test
file that matches the edited file, runs only that file (pytest, vitest, jest or `node --test`, 120 s limit), and adds
only the failing lines to what Claude reads next.

### 9. Subagent types (opt-in, off by default)
[`rules/agents.ts`](hooks/rules/agents.ts) registers two subagent types: `cheap-search` (Haiku, for searching) and
`test-runner` (Sonnet, for running tests). They are registered only while turned on.

## Commands

| Command | What it does |
| --- | --- |
| `/token-guard` or `/token-guard list` | Shows your three lists. |
| `/token-guard block <path \| *.ext \| name>` | Claude may not `Read` it. Examples: `data/raw`, `*.csv`, `secrets`. |
| `/token-guard danger <text>` | Ask before any shell command containing the text. Example: `docker system prune`. |
| `/token-guard protect <path>` | Ask before any change to that path. |
| `/token-guard remove <block\|danger\|protect> <entry>` | Removes an entry. |
| `/token-guard tests [on\|off]` | Targeted tests. With no word, shows the current state. |
| `/token-guard agents [on\|off]` | The two subagent types. |
| `/token-guard-spend` | The spend report card. |
| `/token-guard-overhead` | The fixed overhead report. |

Lists are kept in `$.store` under `user-lists` (at most 200 characters per entry and 200 entries per list), so they apply
in every chat.

## Settings in code

[`hooks/config.ts`](hooks/config.ts): blocked folders and file types, trim sizes, protected paths, the search budget
and its extra allowance, and the targeted-test time limit.

## Files

```
hooks/register.tsx          hooks and commands; ties the rules to the engine
hooks/config.ts             shared settings
hooks/rules/read-guard.ts   feature 1
hooks/rules/tracker.ts      feature 2 (and per-session counters)
hooks/rules/trim.ts         feature 3
hooks/rules/danger.ts       feature 4
hooks/rules/search-budget.ts feature 5
hooks/rules/insights.ts     feature 6: per-request costs, misses, limits
hooks/rules/ledger.ts       feature 6: 30-day ledger by task type
hooks/rules/usage-view.ts   feature 6: the spend card's data
hooks/rules/overhead.ts     feature 7
hooks/rules/targeted-tests.ts feature 8
hooks/rules/agents.ts       feature 9
hooks/rules/user-list.ts    your block/danger/protect lists and the /token-guard parser
hooks/rules/paths.ts        path helpers
tests/*.spec.ts             unit tests for the pure rules
```

## Tests

From this folder: `node --test "tests/*.spec.ts"` (56 tests). The rules in `hooks/rules/` are pure functions, so they are
tested without the engine.

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install token-guard@aadit-mods
```
