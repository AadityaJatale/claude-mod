# File Tree (`filetree`)

Based on claude-code-filetree 0.11.0 by Kurt Buhler (MIT, see `LICENSE`; icons from material-icon-theme, see
`third-party/`). In this version the command is `/file-tree`.

An IDE-style file tree in a side pane (closed until you ask for it) that shows what Claude is doing and where: the files it reads shimmer purple,
writes orange, git actions green. It has git status, search (names and contents), previews, diffs and a treemap.

## What it does

- **Tree** of the session's working folder (or a pinned root), moving with `/cd`. Folders open to show what Claude
  touches, and close again after 10 s when `collapse` is on.
- **Claude's activity** (`tool.call`, `tool.check`): `Read` and shell readers (rg, grep, find, cat) mark reads; `Edit`,
  `Write`, `NotebookEdit` and shell writes mark writes; git commands mark git actions. The tree scrolls to them when
  `follow` is on.
- **Git**: per-file status, a branch row with ahead/behind counts (and the upstream with `remote`), a hint outside a repo.
- **Work in another repo**: when Claude writes twice in another git repo within a few minutes, the tree follows it there
  (`work`).
- **Guard** (`x`): marks a file or folder so Claude's edits to it are stopped (`tool.check`).
- **Search**: by name, or by content (`q`), with match-case and regex toggles; scoped to a folder with `i`.
- **Preview** (`p`): the file under the cursor in a split, text, images, PDF and Word pages; a treemap on a folder
  (pixel-accurate in kitty/Ghostty, cells elsewhere).
- **Diff** (`d`): a changed file's diff against HEAD in Claude Code's own diff view; on a folder, its changed files
  grouped by folder or kind.
- **Right column**: date, age, size, lines of code or file count; click the headers to sort.
- **File references in Claude's replies** become links that open the file (`ui.render` → `AssistantMessage`).

## Command

| Command | What it does |
| --- | --- |
| `/file-tree` | Opens the tree on the working folder, or closes it when it is open. |
| `/file-tree <path>` | Opens the tree on a folder. |
| `/file-tree open` | Opens it (never closes). |
| `/file-tree keys` | Sets up the `alt+l` / `alt+h` keys to move between the tree and the prompt (terminal). |

In the terminal it needs the fullscreen layout (`/tui fullscreen`) and at least 110 columns.

The pane never opens by itself: not when the mod loads or reloads, not when you switch, resume or `/clear` a session.
It opens when you run the command, press the Files button that Mod Panel adds to the footer, or click a file link
under one of Claude's replies. A pane you opened stays until you close it.

## Keys (inside the tree; `?` shows them all)

| Group | Keys |
| --- | --- |
| Move | `j`/`k` down/up, `h`/`l` collapse/expand, `o` or Enter open, `z` jump to a folder, Space Quick Look (macOS) |
| Search | `s` focus search, `i` search in folder, `c`/`r` match case/regex, `q` search contents |
| Files | `d` diff, click/ctrl+click/shift+click select, `v`/`V` mark/clear, `y`/`Y` copy relative/absolute path, `u` copy name, `t` shell pane, `x` guard, `w` writes outside the repo |
| View | `p` preview or treemap, `f`/`b` page, `[`/`]` PDF/Word page, `a` auto-collapse, `e` age or exact date, `n`/`g`/`m` sort by name/git/value |
| Pane | `?` key list, `ctrl+x tab` or `alt+l` into the tree, `alt+h` or Esc back to the prompt |

## Settings (`plugin.json` → `userConfig`)

| Key | Default | Meaning |
| --- | --- | --- |
| `activity` | reads and writes | Which activity shimmers: reads and writes, writes, reads, none. |
| `shimmer` | on | Animate the activity rows. |
| `hidden` | show | Show dotfiles. |
| `glyphs` | auto | Icon set: Nerd Font, plain Unicode or words. |
| `follow` | on | Scroll to what Claude touches. |
| `jump` | tree and Claude | `z` also moves the session with `/cd`. |
| `copy` | relative | What right-click copies. |
| `work` | on | Follow Claude into another repo. |
| `root` | empty | A pinned root folder instead of the working folder. |
| `focus` | on | `/file-tree` moves the keyboard into the tree. |
| `column` | date | Right column: date, age, size, loc, files. |
| `dates`, `clock`, `ageStyle` | year-month-day, 24h, short | How dates and ages are written. |
| `long` | 500 | Line count shown in red above this. |
| `remote`, `hints`, `collapse`, `headers`, `spacing`, `shortcuts` | | Display options. |
| `open`, `binaries`, `edit`, `diff`, `target` | | What Enter, `e` and `d` run, and where (tmux, herdr). |
| `groups` | folder | How a folder diff orders files. |
| `ignore` | empty | Names left out of the tree and search. |
| `split`, `treemap`, `transparent`, `palette` | | Preview position, treemap mode, background and colours. |

## Files (all in `hooks/`)

| Area | Files |
| --- | --- |
| Entry and state | `register.tsx` (hooks and command), `state.ts`, `store.ts`, `options.ts`, `consts.ts`, `util.ts` |
| Tree and listing | `tree.ts`, `root.ts`, `listing.ts`, `order.ts`, `nav.ts`, `select.ts`, `jump.ts`, `scans.ts`, `sizes.ts`, `loc.ts` |
| Claude activity | `activity.ts`, `messages.ts`, `work.ts`, `guard.ts`, `refs.ts`, `links.ts` |
| Git | `git.ts`, `gitstate.ts`, `diff.ts` |
| Search | `search.ts`, `grep.ts`, `regex.ts` |
| Preview and treemap | `preview.ts`, `peek.ts`, `treemap.ts`, `pixmap.ts`, `font.ts` |
| Drawing | `pane.tsx`, `rows.tsx`, `deskrows.tsx`, `columns.tsx`, `cells.ts`, `layout.ts`, `specs.ts`, `look.tsx`, `toolbar.tsx`, `searchbar.tsx`, `branch.tsx`, `footer.tsx`, `previewpane.tsx`, `peekpane.tsx`, `mappane.tsx`, `button.tsx`, `buttons.ts`, `hit.tsx`, `zone.tsx` |
| Look | `icons.ts`, `svg.ts`, `material.ts`, `palette.ts`, `tints.ts`, `term.ts` |
| Keys and launching | `keys.ts`, `keybind.ts`, `editor.ts`, `open.ts` |

The files stay in one folder, as upstream keeps them, so updates from the original project can still be merged.

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install filetree@aadit-mods
```
