import type { EngineInterface, Register } from 'claude-code'
import {
  codeRainSpinnerSvg, codeRainSvg, deepSpaceSpinnerSvg, deepSpaceSvg, crimsonForgeSpinnerSvg, crimsonForgeSvg, neonNightSpinnerSvg, neonNightSvg,
  paperLightSpinnerSvg, paperLightSvg, vestirixSpinnerSvg, vestirixSvg,
} from './scenes'

// Theme Studio: one command, /theme-studio <name>, dresses the whole desktop app: an animated backdrop behind the
// chat with frosted panels, the app's colours, the boxes around messages and tool rows, and a sound set the person
// can turn on. The pick is kept, so every new chat opens in it. /theme-studio off goes back to the app's own look.
// The terminal has no backdrop; there the colours and style are the app's to read or not.

const PLUGIN = 'theme-studio'
const KEY = 'theme'
// the kept pick as last read, for the spinner; another chat's change shows within PICK_TTL_MS
let picked: { id: string | undefined; at: number } | null = null
const PICK_TTL_MS = 3000
const spinnerSvgs = new Map<string, string>()

type Palette = {
  s0: string; s1: string; s2: string; s3: string
  text: string; text2: string; muted: string
  border: string; accent: string; accentText: string; accentBg: string; onAccent: string
  userBg: string; userText: string
}

type Theme = {
  id: string
  title: string
  blurb: string
  mode: 'dark' | 'light'
  scene: () => string
  tint: string
  pal: Palette
  /** a mono face for the replies, where the theme wants one */
  mono?: boolean
  radius: number
  sound?: Record<string, unknown>
  /** the row that shows while a turn runs: a small animated drawing, a label colour, words and an ending for the terminal */
  spinner: { svg: () => string; color: string; words: string[]; end: string }
}

const bell = (notes: string[], gain = 0.25, step = 0.08) => ({ layers: [{ wave: 'bell', notes, step, gain }] })

const THEMES: readonly Theme[] = [
  {
    id: 'vestirix',
    title: 'Vestirix',
    blurb: 'Graphite with the V mark, its dashed road moving into the orange dot, and an orange light travelling a road',
    mode: 'dark',
    scene: vestirixSvg,
    tint: '#12151A',
    spinner: { svg: vestirixSpinnerSvg, color: '#F0481E', end: ' ●', words: ['Fitting', 'Tailoring', 'Measuring', 'Styling', 'Sizing up', 'Trying on'] },
    radius: 10,
    pal: {
      s0: '#12151A', s1: '#171B21', s2: '#1E232B', s3: '#262C35',
      text: '#EDEFEA', text2: '#C9CCC5', muted: '#8C918A',
      border: '#2E343D', accent: '#F0481E', accentText: '#FF6B45', accentBg: '#3A1910', onAccent: '#ffffff',
      userBg: '#2A1C17', userText: '#EDEFEA',
    },
    sound: {
      // soft and clean: a light tick when you send, a two-note chime when Claude is done
      cues: {
        send: { layers: [{ wave: 'sine', notes: ['E5', 'B5'], step: 0.05, gain: 0.1 }] },
        tool: { layers: [{ wave: 'triangle', notes: ['A6'], gain: 0.05 }] },
        done: bell(['D5', 'A5']),
        ask: bell(['A5', 'E6'], 0.22, 0.12),
        error: { layers: [{ wave: 'square', notes: ['D3', 'A2'], step: 0.14, gain: 0.1 }] },
      },
    },
  },
  {
    id: 'crimson-forge',
    title: 'Crimson Forge',
    blurb: 'Red-and-gold plate, a pulsing reactor core, HUD rings and a scan line',
    mode: 'dark',
    scene: crimsonForgeSvg,
    tint: '#1a0709',
    spinner: { svg: crimsonForgeSpinnerSvg, color: '#f5b301', end: ' ◉', words: ['Powering up', 'Charging up', 'Running diagnostics', 'Calibrating', 'Scanning', 'Engaging'] },
    radius: 4,
    pal: {
      s0: '#120607', s1: '#1b0a0c', s2: '#241012', s3: '#2e1416',
      text: '#f6ecdc', text2: '#dcc6a4', muted: '#a38d70',
      border: '#4a2a1e', accent: '#f5b301', accentText: '#ffc83d', accentBg: '#3a2a05', onAccent: '#1a0f00',
      userBg: '#3a0c10', userText: '#fff1d6',
    },
    sound: {
      // a low reactor hum, a charge-up when you send, a chime when Claude is done
      ambience: { layers: [{ wave: 'sine', notes: ['A1'], drone: true, gain: 0.12 }, { wave: 'brown', drone: true, gain: 0.05 }] },
      cues: {
        send: { layers: [{ wave: 'saw', notes: ['C4', 'C6'], glide: 0.25, gain: 0.12 }] },
        tool: { layers: [{ wave: 'triangle', notes: ['E6'], gain: 0.06 }] },
        done: bell(['E5', 'B5', 'E6']),
        ask: bell(['G5', 'D6'], 0.22, 0.12),
        error: { layers: [{ wave: 'square', notes: ['C3', 'F#2'], step: 0.14, gain: 0.12 }] },
      },
      reverb: undefined,
    },
  },
  {
    id: 'code-rain',
    title: 'Code Rain',
    blurb: 'Green glyph columns falling down the edges of a black terminal',
    mode: 'dark',
    scene: codeRainSvg,
    tint: '#020805',
    mono: true,
    spinner: { svg: codeRainSpinnerSvg, color: '#39ff88', end: ' ▌', words: ['Decoding', 'Compiling', 'Tracing', 'Parsing', 'Jacking in', 'Following the rabbit'] },
    radius: 2,
    pal: {
      s0: '#020805', s1: '#06110a', s2: '#0a1a10', s3: '#0f2416',
      text: '#c9ffd9', text2: '#8fe0a8', muted: '#5f9c72',
      border: '#174428', accent: '#39ff88', accentText: '#5dff9c', accentBg: '#0c2e18', onAccent: '#001a08',
      userBg: '#0c2a17', userText: '#e2ffe9',
    },
    sound: { cues: { done: bell(['C6', 'G6'], 0.18), send: { layers: [{ wave: 'square', notes: ['A5'], gain: 0.06 }] } } },
  },
  {
    id: 'neon-night',
    title: 'Neon Night',
    blurb: 'A synthwave sun setting behind a moving magenta and cyan grid',
    mode: 'dark',
    scene: neonNightSvg,
    tint: '#12062a',
    spinner: { svg: neonNightSpinnerSvg, color: '#ff6aa8', end: ' ♪', words: ['Cruising', 'Synthesizing', 'Glowing', 'Riding the grid', 'Warming up', 'Tuning'] },
    radius: 12,
    pal: {
      s0: '#0b0420', s1: '#130a2e', s2: '#1b1040', s3: '#24164f',
      text: '#f3e9ff', text2: '#cdb8f2', muted: '#9a86c2',
      border: '#3b2670', accent: '#ff2e88', accentText: '#ff6aa8', accentBg: '#3d0d2b', onAccent: '#ffffff',
      userBg: '#2b0f4a', userText: '#fbefff',
    },
    sound: { cues: { done: bell(['A4', 'C#5', 'E5', 'A5'], 0.2, 0.06) } },
  },
  {
    id: 'deep-space',
    title: 'Deep Space',
    blurb: 'Slow twinkling stars and a drifting violet-blue nebula',
    mode: 'dark',
    scene: deepSpaceSvg,
    tint: '#070716',
    spinner: { svg: deepSpaceSpinnerSvg, color: '#9db5ff', end: ' ✦', words: ['Orbiting', 'Drifting', 'Charting', 'Aligning', 'Stargazing', 'Transmitting'] },
    radius: 14,
    pal: {
      s0: '#04040f', s1: '#0a0a1c', s2: '#11112a', s3: '#191938',
      text: '#e9ecff', text2: '#b9c0ea', muted: '#8088b8',
      border: '#262a52', accent: '#7b9cff', accentText: '#9db5ff', accentBg: '#16204a', onAccent: '#050818',
      userBg: '#1a1d44', userText: '#f1f3ff',
    },
    sound: { ambience: { layers: [{ wave: 'pink', drone: true, gain: 0.05 }] }, cues: { done: bell(['D5', 'A5'], 0.18, 0.2) } },
  },
  {
    id: 'paper-light',
    title: 'Paper Light',
    blurb: 'A calm light theme: warm paper with soft ink washes',
    mode: 'light',
    scene: paperLightSvg,
    tint: '#fbf7ef',
    spinner: { svg: paperLightSpinnerSvg, color: '#b5552b', end: ' ·', words: ['Sketching', 'Drafting', 'Inking', 'Folding', 'Pondering', 'Composing'] },
    radius: 10,
    pal: {
      s0: '#f7f1e6', s1: '#fbf7ef', s2: '#f1e8d8', s3: '#e8dcc6',
      text: '#2b2520', text2: '#51473d', muted: '#7d7062',
      border: '#ddcfb8', accent: '#b5552b', accentText: '#9c4520', accentBg: '#f6e0d2', onAccent: '#ffffff',
      userBg: '#efe3cf', userText: '#2b2520',
    },
  },
]

const themeOf = (id: string | undefined) => THEMES.find(t => t.id === id)

function colorsOf(t: Theme) {
  const p = t.pal
  const tokens: Record<string, string> = {
    'surface-0': p.s0, 'surface-1': p.s1, 'surface-2': p.s2, 'surface-3': p.s3,
    'text-primary': p.text, 'text-secondary': p.text2, 'text-muted': p.muted,
    border: p.border, 'border-strong': p.border, 'border-stronger': p.accent,
    'fill-accent': p.accent, 'text-accent': p.accentText, 'bg-accent': p.accentBg, 'on-accent': p.onAccent, 'border-accent': p.accent,
    'bg-user-message': p.userBg, 'text-user-message': p.userText,
    'bg-assistant-message': p.s1, 'text-assistant-message': p.text,
  }
  return { v: 1 as const, id: `${PLUGIN}-${t.id}`, label: `${t.title} (Theme Studio)`, inputs: { [t.mode]: tokens } }
}

function styleOf(t: Theme) {
  const p = t.pal
  const font = t.mono ? { fontFamily: ['mono'] as const } : {}
  return {
    Text: { ...font },
    Heading: { color: p.accentText, ...font },
    UserMessage: { color: p.userText, backgroundColor: p.userBg, borderColor: p.accent, borderWidth: 1, radius: t.radius, paddingX: 12, paddingY: 8 },
    AssistantMessage: { color: p.text, backgroundColor: p.s1, borderColor: p.border, borderWidth: 1, radius: t.radius, paddingX: 12, paddingY: 8 },
    ToolUse: { color: p.text2, backgroundColor: p.s2, borderColor: p.border, borderWidth: 1, radius: Math.max(2, t.radius - 2) },
  }
}

/** Sets the theme with everything; a build that refuses an attribute gets it again with less, down to the backdrop. */
async function apply($: EngineInterface, t: Theme): Promise<string> {
  const backdrop = { scene: t.id, glass: { blur: 18, tint: t.tint, opacity: 0.62 } }
  const tries: Record<string, unknown>[] = [
    { backdrop, overrideColorScheme: t.mode, colors: colorsOf(t), style: styleOf(t), ...(t.sound ? { sound: clean(t.sound) } : {}) },
    { backdrop, overrideColorScheme: t.mode, colors: colorsOf(t), style: styleOf(t) },
    { backdrop, overrideColorScheme: t.mode, colors: colorsOf(t) },
    { backdrop, overrideColorScheme: t.mode },
    { backdrop },
  ]
  let last = ''
  for (const args of tries) {
    try {
      const r = (await $.theme.set(args as never)) as { isDrawn: boolean; reason?: string }
      if (r.isDrawn) return args === tries[0] ? '' : ` (this app build took only part of it: ${Object.keys(args).join(', ')})`
      last = String(r.reason ?? 'not drawn')
    } catch (err) {
      last = err instanceof Error ? err.message : String(err)
    }
  }
  throw new Error(last)
}

/** Drops keys whose value is undefined, so the engine's strict data check never sees them. */
function clean<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

const LIST = THEMES.map(t => `  ${t.id.padEnd(12)} ${t.title}: ${t.blurb}`).join('\n')
const USAGE = `/theme-studio <name> sets a theme in every chat; /theme-studio off goes back to the app's own look.\n${LIST}`

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      await $.command.register({
        name: 'theme-studio',
        description: `Change the look: ${THEMES.map(t => t.id).join(', ')}, or off`,
        argumentHint: `[${THEMES.map(t => t.id).join(' | ')} | off | list]`,
        immediate: true,
      })
    } catch { /* the command is a convenience; the theme still loads */ }
    // the kept pick comes back with each chat; nothing is cleared here, so another mod's theme is never wiped
    try {
      const t = themeOf((await $.store.get(KEY)) as string | undefined)
      if (t) await apply($, t)
    } catch { /* a theme that does not draw leaves the app's own look */ }
    return r
  })

  on('command.run', { command: 'theme-studio' }, async ($, e) => {
    const word = String(e.args ?? '').trim().toLowerCase().replace(/\s+/g, '-')
    const saved = (await $.store.get(KEY)) as string | undefined
    if (!word || word === 'list') return { text: `Theme now: ${themeOf(saved)?.title ?? 'the app\'s own'}.\n${USAGE}` }
    if (word === 'off' || word === 'none' || word === 'default') {
      await $.store.delete(KEY)
      picked = { id: undefined, at: Date.now() }
      try { await $.theme.clear() } catch { /* nothing was set */ }
      return { text: 'Theme off: the app\'s own look is back.' }
    }
    const t = themeOf(word) ?? THEMES.find(x => x.title.toLowerCase().replace(/\s+/g, '-') === word || x.id.startsWith(word))
    if (!t) return { text: `No theme "${word}".\n${USAGE}` }
    try {
      const partial = await apply($, t)
      await $.store.set(KEY, t.id)
      picked = { id: t.id, at: Date.now() }
      return { text: `${t.title} theme on${partial}. It stays for new chats; turn its sound on in the app if you want it.` }
    } catch (err) {
      return { text: `${t.title} did not draw: ${err instanceof Error ? err.message : String(err)}` }
    }
  })

  // The spinner row: each theme has its own small animated drawing, label colour and words. On the desktop the row is
  // drawn whole (so the engine's own time and token count are not on it); a terminal only gets the words and the ending.
  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {
    try {
      // the spinner redraws many times a second: the pick is read from the store at most every few seconds
      const now = Date.now()
      if (!picked || now - picked.at > PICK_TTL_MS) picked = { id: (await $.store.get(KEY)) as string | undefined, at: now }
      const t = themeOf(picked.id)
      if (!t) return next(e)
      const props = e.props as { word: string; mode: string }
      const doing = props.mode === 'tool-use' || props.mode === 'tool-input'
      let hash = 0
      for (const c of String(props.word)) hash = (hash * 31 + c.charCodeAt(0)) >>> 0
      const label = doing ? String(props.word) : t.spinner.words[hash % t.spinner.words.length]
      if (e.surface === 'desktop') {
        const { Box, Text, Svg } = $.ui.resolve(e)
        let svg = spinnerSvgs.get(t.id)
        if (svg === undefined) spinnerSvgs.set(t.id, (svg = t.spinner.svg()))
        return (
          <Box flexDirection="row" alignItems="center" gap={1}>
            <Svg alt={`${t.title} spinner while Claude works`} source={svg} width={30} height={30} />
            <Text color={t.spinner.color}>{label}…</Text>
          </Box>
        )
      }
      return next({ ...e, props: { ...e.props, word: label, suffix: t.spinner.end } } as typeof e)
    } catch {
      return next(e)
    }
  })

  // the scene behind the chat; only the desktop window has a backdrop
  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    const props = e.props as { plugin?: string; scene?: unknown; id?: unknown }
    if (props.plugin !== PLUGIN || e.surface !== 'desktop') return next(e)
    const name = typeof props.scene === 'string' ? props.scene : typeof props.id === 'string' ? props.id : undefined
    const t = themeOf(name)
    if (!t) return next(e)
    const { Svg } = $.ui.resolve(e)
    return <Svg alt={`${t.title}: ${t.blurb}`} source={t.scene()} />
  })
}
