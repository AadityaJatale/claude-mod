// Pure parts of Mod Panel: the catalogue of mods it has seen, the switches, and the listing.

export const SELF = 'mod-panel'

export type Seen = { name: string; version?: string; source: string; tier: string }

/** Adds or refreshes one mod in the catalogue, sorted by name. */
export function remember(list: readonly Seen[], mod: Seen): Seen[] {
  return [...list.filter(m => m.name !== mod.name), mod].sort((a, b) => a.name.localeCompare(b.name))
}

/** The name the person meant: exact, else the one mod whose name starts with or contains it. */
export function resolveName(input: string, names: readonly string[]): string | { error: string } {
  const want = input.trim().toLowerCase()
  if (!want) return { error: 'Name a mod: /mods off <name>.' }
  const exact = names.find(n => n.toLowerCase() === want)
  if (exact) return exact
  const hits = names.filter(n => n.toLowerCase().startsWith(want))
  const loose = hits.length ? hits : names.filter(n => n.toLowerCase().includes(want))
  if (loose.length === 1 && loose[0]) return loose[0]
  if (loose.length > 1) return { error: `"${input}" matches ${loose.join(', ')}. Use the full name.` }
  return { error: `No mod named "${input}". /mods lists them.` }
}

export function switchOff(off: readonly string[], name: string): string[] {
  return off.includes(name) ? [...off] : [...off, name].sort()
}

export function switchOn(off: readonly string[], name: string): string[] {
  return off.filter(n => n !== name)
}

export function listing(seen: readonly Seen[], off: readonly string[]): string {
  const names = new Set([...seen.map(m => m.name), ...off])
  if (!names.size) return 'Mod Panel has not seen any mods load yet. Run /reload-plugins, then /mods.'
  const rows = [...names].sort().map(name => {
    const mod = seen.find(m => m.name === name)
    const state = name === SELF ? 'on (this panel)' : off.includes(name) ? 'OFF' : 'on'
    const version = mod?.version ? ` ${mod.version}` : ''
    const source = mod ? `  ${mod.source}` : ''
    return `${state.padEnd(18)}${name}${version}${source}`
  })
  return ['Mods', ...rows, '', '/mods off <name> switches one off, /mods on <name> back on. Changes apply at the next reload.'].join('\n')
}

// One monochrome symbol per mod (text presentation, U+FE0E), so it takes the footer's muted ink.
const V = '\uFE0E'
export const ICONS: Record<string, string> = {
  'token-guard': '⛨', effortless: '⚡', filetree: '☰', 'theme-studio': '◐', 'prompt-shaper': '✎',
  'progress-bars': '▥', 'saved-corrections': '✓', 'chat-handoff': '⇄', 'privacy-mask': '◉',
}
export const SWITCHBOARD = '⏻' + V

/** A footer chip: the mod's icon (first letter if it has none), a cross before it when the mod is off. */
export function chipLabel(name: string, isOff: boolean, desk: boolean): string {
  const icon = ICONS[name] ? ICONS[name] + V : (name[0] ?? '?').toUpperCase()
  const text = `${isOff ? '✕' : ''}${icon}`
  return desk ? text : ` ${text} `
}
