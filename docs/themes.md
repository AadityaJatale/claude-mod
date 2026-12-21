# Adding a theme to Theme Studio

A theme is one entry in `THEMES` (`plugins/theme-studio/hooks/register.tsx`) and two drawings in
`plugins/theme-studio/hooks/scenes.ts`: a backdrop and a spinner.

This repo is public. Do not add a theme built on a company's logo or brand unless the owner asks for it to be public.

## 1. Draw the backdrop

Export a function that returns an SVG string, built with the helpers at the top of `scenes.ts`:

| Helper | Does |
| --- | --- |
| `fluid(style, defs, body)` | The full-size SVG. It adds the rule that stops motion for people who ask for less. |
| `pin(x, y, w, h, viewBox, align, content)` | A piece held in a box, in percent of the window. It scales whole, so it is never cut off. |
| `stretched(content)` | A piece stretched over the whole window. |
| `glow(id, color, peak)` | A soft round gradient, for `defs`. |
| `CALM` and `fullCalm` | A dark veil over the middle, so text stays readable. Put `CALM` in `defs` and `fullCalm` last in the body. |

Rules for every backdrop:

- Keep the middle calm. The interesting parts go at the edges and corners.
- Keep motion slow and soft.
- Use shapes and CSS only. The app refuses pictures, fonts, filters and outside links.
- It must work at any window size, including narrow.

## 2. Draw the spinner

Use `spin(viewBox, style, body)`, which gives a 30 px drawing with its own CSS. It loops while Claude works.

## 3. Add the theme

Import both functions at the top of `register.tsx`, then add an entry:

| Field | Meaning |
| --- | --- |
| `id`, `title`, `blurb` | The name typed in the command, the name shown, and one line on the look |
| `mode` | `dark` or `light` |
| `scene` | The backdrop function |
| `tint` | The colour of the frosted panels |
| `radius` | Corner radius of the message boxes |
| `mono` | Optional: a mono font for replies |
| `pal` | The palette, below |
| `spinner` | `svg`, `color` of the label, `words` that rotate, and `end`, the closing character in a terminal |
| `sound` | Optional: sounds for `send`, `tool`, `done`, `ask`, `error`, and background sound |

Palette: `s0` to `s3` are the surfaces from back to front. `text`, `text2` and `muted` are the text. `border`, `accent`,
`accentText`, `accentBg` and `onAccent` are lines and highlights. `userBg` and `userText` are your own messages. Check
that `text` on `s1` and `userText` on `userBg` are easy to read.

## 4. List it everywhere

- Mod Panel's `hooks/catalog.ts`: add `['Title', 'id']` to the Theme group.
- Theme Studio's `README.md`: the Themes and Spinners tables.
- The theme names in Theme Studio's `plugin.json` description and in the root `README.md`.
- Bump the version of both Theme Studio and Mod Panel.

## 5. Check it

Validate both mods. To see a drawing before releasing, save the SVG in an HTML file and open it in a browser at a wide
and a narrow size. After installing, run `/theme-studio <id>` and look at the backdrop, a long reply, a tool row, the
spinner and a side pane.
