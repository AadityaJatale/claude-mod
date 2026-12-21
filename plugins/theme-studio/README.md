# Theme Studio (`theme-studio`)

One command, `/theme-studio <name>`, changes the whole look of the desktop app: an animated backdrop behind the chat
with frosted panels, the app's colours, the boxes around messages and tool rows, and a sound set you can turn on. The
pick is kept, so every new chat opens in it. `/theme-studio off` goes back to the app's own look. The terminal has no
backdrop; there only the colours and style apply, if the terminal reads them.

## Themes

| Id | Name | Look | Sound set |
| --- | --- | --- | --- |
| `vestirix` | Vestirix | Graphite with a faint V mark, a dashed road running into an orange dot, and an orange light on a long road. Rounded corners. | A soft tick on send, chime when done, ask and error cues |
| `crimson-forge` | Crimson Forge | Red-and-gold plate, a pulsing reactor core, HUD rings and a scan line. Near-square corners. | Reactor hum, charge-up on send, chime when done, ask and error cues |
| `code-rain` | Code Rain | Green glyph columns falling down both edges of a black window. Mono replies, square corners. | Chime when done, a blip on send |
| `neon-night` | Neon Night | A synthwave sun setting behind a moving magenta and cyan grid. | Chime when done |
| `deep-space` | Deep Space | Slow twinkling stars and a drifting violet-blue nebula. | Soft hum, chime when done |
| `paper-light` | Paper Light | A calm light theme: warm paper with soft ink washes. | none |

## Spinners

Each theme also replaces the spinner row that shows while Claude works. On the desktop it is a small animated drawing
with a coloured label and the theme's own words, and it shows what a tool step is doing ("Creating notes.md…"); the
engine's own time and token count are not on that row. A terminal only gets the words and an ending character.

| Theme | Drawing | Words (a few) |
| --- | --- | --- |
| Vestirix | the V mark with its road moving into a pulsing orange dot | Fitting, Tailoring, Measuring |
| Crimson Forge | a ring of coils turning around a pulsing core | Powering up, Charging up |
| Code Rain | three glyph columns falling | Decoding, Compiling, Jacking in |
| Neon Night | a three-bar equaliser | Cruising, Synthesizing |
| Deep Space | a star and a planet orbiting a glowing point | Orbiting, Drifting, Charting |
| Paper Light | three ink dots lifting in turn | Sketching, Drafting, Inking |

## Logic

- **`apply`** builds `$.theme.set({ backdrop, colors, style, sound, overrideColorScheme })` from the theme:
  - `backdrop`: `{ scene, glass }`: the scene is the theme's SVG, and `glass` frosts the panels with the theme's tint.
  - `colors`: the palette (`s0`-`s3` surfaces, text, muted, border, accent, the user-message colours) mapped to the
    app's colour keys.
  - `style`: message and tool-row boxes, corner radius, a mono font where the theme wants one.
  - `sound`: ambience and cues (send, tool, done, ask, error). You still turn sound on in the app.
  If the app build refuses part of it, `apply` retries with less, in this order: without sound, without style, without
  colours, without the colour scheme, the backdrop alone. It says what the app took.
- **Kept pick**: the theme id is stored in `$.store` (`theme`). At `session.start` it is applied again, so new chats open
  in it. Nothing is cleared at start, so another mod's theme is never wiped.
- **Off**: `$.store.delete('theme')` and `$.theme.clear()`.
- **Backdrop** (`ui.render` → `Backdrop`): answers with an `Svg` of the scene. Only the desktop window has a backdrop.

## Scenes ([`hooks/scenes.ts`](hooks/scenes.ts))

Every scene is pure vector SVG animated with its own CSS (no pictures, fonts, filters or external links, which the app
refuses). The rules every scene keeps:

- The middle of the window, where the conversation is, stays calm; the interest is at the edges and corners. A dark
  radial veil (`calm`) sits over the middle.
- Slow, soft motion. `prefers-reduced-motion` stops all animation.
- **Fits any window size.** The app sizes the drawing to the window but does not say its size, and a side pane makes
  the window narrow. So each scene is a full-size ground plus pieces pinned to corners or edges (`pin`): each piece is
  its own nested `<svg>` with `meet`, which scales it whole into its box, so nothing is cut off. `stretched` makes a
  band that runs the full height or width; the Neon Night grid floor stretches with lines that keep their thickness.

## Command

| Command | What it does |
| --- | --- |
| `/theme-studio` or `/theme-studio list` | The current theme and the list. |
| `/theme-studio <id>` | Sets a theme (spaces become dashes, so `crimson forge` works). |
| `/theme-studio off` | Back to the app's own look (`none` and `default` also work). |

## Files

```
hooks/register.tsx   themes (palette, sound, style), apply, the command, the Backdrop hook
hooks/scenes.ts      the SVG scenes, the spinners and the fluid layout helpers (fluid, pin, stretched)
```

## Install

```
/plugin marketplace add AadityaJatale/claude-mod
/plugin install theme-studio@aadit-mods
```
