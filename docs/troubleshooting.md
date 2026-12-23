# Troubleshooting

Most failures are silent: the mod does nothing and no error shows. Start with `claude plugin validate plugins/<name>`,
then `claude plugin list` to see which version is installed.

## The mod does nothing at all

| Cause | Fix |
| --- | --- |
| It is switched off | Check `/mods` and `~/.claude/mods/switches.json`. Privacy Mask and Chat Handoff start off. |
| The old version is still installed | Compare `claude plugin list` with `plugin.json`. Bump the version, push, update, reload. |
| `ui.render` names a component the engine does not have | Use a known name. `Thinking` does not exist; using it stopped Privacy Mask completely. |
| A local variable is called `on` or `h` in `register.tsx` | Rename it. `h` is what JSX compiles to. |
| `register`, or a hook, is wrapped in another function | Use plain function literals: no `on(event, withSwitch(...))`. |
| A `turn.step` hook is a normal async function | Make it `async function* ($, e, next)` and use `yield* next(e)`. |
| Two `tool.call` hooks have no filter | Keep one without a filter; give the others a `{ tool }`. |
| `update($, cond ? a : b, ...)` | Name the atom directly in each `update`. |
| `types/index.d.ts` imports the mod's code | Write the types out in that file. |

## A command misbehaves

| What you see | Cause and fix |
| --- | --- |
| "registered /x but no answer came back" | The hook was declared `async $ => ...`. Use `async ($, e) => ...`. |
| The command never finishes | It waits on `$.ui.open` with no free pane. Do not await it in a command; answer with text. |
| A command cannot start another command | It still holds the turn. Start the other with `$.clock.after`. |
| Command not found | The mod did not load, or is off. See above. |
| "/reload-plugins isn't available over a remote connection" | Restart the app, or open a new chat. |

## Other problems

| What you see | Cause and fix |
| --- | --- |
| Garbled symbols such as `â¤´` or `â€¦` | A UTF-8 file was rewritten with another encoding, usually by PowerShell. Restore the text and save it as UTF-8. |
| The prompt box stays empty | `$.prompt.fill` ran before the box was drawn. Fill the box of the current chat, not a new one. |
| A test says an engine call is not implemented | Answer that call in the test, inside `{ value: ... }`. |
| A button does nothing on the second press | `onPress` functions last for one drawing. Handle the press in `on('ui.press', { plugin, element })`. |
| The screen does not change after a setting changes | Call `$.ui.invalidate('ui.render')`. |
| A mod that was off came back after an update | Mod Panel switches it off again at the next session start. |
| A test file "did not load" over `import()` | Tests take static `import` lines only. |
| The band above the prompt is taller than one line | The desktop draws each Button at full size: use as few as possible. |
| `git push` fails with 403 | The signed-in GitHub account has no write access. The owner pushes. |
| `LF will be replaced by CRLF` on commit | Harmless on Windows. |
