// Pure parts of Progress Bars: the bars, how one tool call changes them, and the text the model reads.

export type StepStatus = 'pending' | 'active' | 'done' | 'failed'
export type Step = { title: string; status: StepStatus }
export type BarState = 'running' | 'done' | 'error'
/** A bar is a task the model tracks, or one the mod opens for each prompt (kind 'prompt') and keeps after the answer. */
export type Bar = {
  id: string
  title: string
  steps: Step[]
  state: BarState
  note?: string
  kind?: 'prompt'
  startedAt?: number
  endedAt?: number
  tokens?: number
  /** For a prompt bar: the id the model gave its own task bar, folded into this one. */
  taskId?: string
}
export type Helper = { id: string; label: string }

export type Change = {
  id: string
  title?: string
  steps?: string[]
  next?: boolean
  done?: string[]
  active?: string
  failed?: string
  state?: BarState
  note?: string
}

export const MAX_BARS = 4
export const BARS_CEILING = 5
export const DEFAULT_KEEP = 5
const MAX_STEPS = 12

/** Applies one call of the tool. Returns the new list, or an error the model reads. */
export function apply(bars: readonly Bar[], c: Change): { bars: Bar[]; bar: Bar } | { error: string } {
  if (!c.id || typeof c.id !== 'string') return { error: 'Give the bar an id.' }
  const old = bars.find(b => b.id === c.id)
  if (!old && !c.steps?.length) return { error: `No bar "${c.id}" yet: create it with title and steps.` }

  let steps: Step[] = old ? old.steps.map(s => ({ ...s })) : []
  if (c.steps?.length) {
    const before = new Map(steps.map(s => [s.title, s.status]))
    steps = c.steps.slice(0, MAX_STEPS).map(title => ({ title: String(title), status: before.get(String(title)) ?? 'pending' }))
  }
  const find = (title: string) => steps.find(s => s.title.toLowerCase() === title.toLowerCase())

  for (const title of c.done ?? []) {
    const s = find(title)
    if (s) s.status = 'done'
  }
  if (c.failed) {
    const s = find(c.failed)
    if (s) s.status = 'failed'
  }
  if (c.next) {
    const current = steps.find(s => s.status === 'active')
    if (current) current.status = 'done'
    const following = steps.find(s => s.status === 'pending')
    if (following) following.status = 'active'
  }
  if (c.active) {
    const s = find(c.active)
    if (!s) return { error: `No step "${c.active}" in bar "${c.id}".` }
    for (const other of steps) if (other.status === 'active') other.status = 'pending'
    s.status = 'active'
  }
  if (!steps.some(s => s.status === 'active' || s.status === 'failed')) {
    const first = steps.find(s => s.status === 'pending')
    if (first && !old) first.status = 'active'
  }

  const allDone = steps.length > 0 && steps.every(s => s.status === 'done')
  const state: BarState = c.state ?? (c.failed ? 'error' : allDone ? 'done' : 'running')
  if (state === 'done') for (const s of steps) if (s.status !== 'failed') s.status = 'done'

  const bar: Bar = { id: c.id, title: c.title ?? old?.title ?? c.id, steps, state, ...(c.note ? { note: c.note } : {}) }
  const rest = bars.filter(b => b.id !== c.id)
  const kept: Bar = { ...bar, ...(old?.kind ? { kind: old.kind } : {}), ...(old?.startedAt !== undefined ? { startedAt: old.startedAt } : {}), ...(old?.endedAt !== undefined ? { endedAt: old.endedAt } : {}), ...(old?.tokens ? { tokens: old.tokens } : {}), ...(old?.taskId ? { taskId: old.taskId } : {}) }
  return { bars: [...rest, kept].slice(-BARS_CEILING), bar: kept }
}

export function doneCount(bar: Bar): number {
  return bar.steps.filter(s => s.status === 'done').length
}

export function summary(bar: Bar): string {
  const active = bar.steps.find(s => s.status === 'active')
  return `${bar.id}: ${doneCount(bar)}/${bar.steps.length}, ${bar.state}${active ? `, active "${active.title}"` : ''}`
}

export function labelOf(bar: Bar): string {
  const active = bar.steps.find(s => s.status === 'active')
  const failed = bar.steps.find(s => s.status === 'failed')
  const tail = bar.state === 'done' ? 'done' : failed ? `failed: ${failed.title}` : active ? active.title : ''
  return tail ? `${bar.title} · ${tail}` : bar.title
}

export const GUIDE = [
  '# Progress bars',
  'The person sees a progress bar above the prompt for work you track with the progress tool',
  '(mcp__progress-bars__progress). For a task of three or more steps, create a bar once with id, title and',
  'steps (short titles), then move it with {id, next: true} as each step finishes, or {id, done, active}.',
  'Report a failed step with {id, failed, note}. Skip it for quick one-step answers.',
].join('\n')

export const INPUT_SCHEMA = {
  type: 'object',
  properties: {
    id: { type: 'string', description: 'Bar id; reuse it for updates' },
    title: { type: 'string', description: 'Bar title, when creating' },
    steps: { type: 'array', items: { type: 'string' }, description: 'Every step title, in order, when creating or replanning' },
    next: { type: 'boolean', description: 'The active step is finished: start the next one' },
    done: { type: 'array', items: { type: 'string' }, description: 'Step titles now finished' },
    active: { type: 'string', description: 'Step title now in progress' },
    failed: { type: 'string', description: 'Step title that failed' },
    state: { enum: ['running', 'done', 'error'], description: 'Set the whole bar' },
    note: { type: 'string', description: 'One line about a failure' },
  },
  required: ['id'],
} as const

/** The steps a prompt bar shows until Claude reports its own: sent, thinking, working with tools, replying. */
export const PHASES = ['Sent', 'Thinking', 'Working', 'Replying'] as const

const isPhaseBar = (b: Bar) => b.kind === 'prompt' && b.state === 'running' && !b.taskId

function moveOn(bars: readonly Bar[], from: string, to: string): Bar[] {
  return bars.map(b => {
    if (!isPhaseBar(b)) return b
    const at = b.steps.find(s => s.title === from)
    if (at?.status !== 'active') return b
    return { ...b, steps: b.steps.map(s => (s.title === from ? { ...s, status: 'done' as const } : s.title === to ? { ...s, status: 'active' as const } : s)) }
  })
}

/** A tool starts: thinking is over, working begins. */
export const advanceOnTool = (bars: readonly Bar[]): Bar[] => moveOn(bars, 'Thinking', 'Working')

/** A new model request starts after tools ran: working is over, replying begins. */
export const advanceOnStep = (bars: readonly Bar[]): Bar[] => moveOn(bars, 'Working', 'Replying')

/** The bar's steps as at most `max` cells, each done, active or pending (a long list is bucketed). */
export function cells(bar: Bar, max = 10): ('done' | 'active' | 'pending' | 'failed')[] {
  const list = bar.steps.map(s => s.status)
  if (list.length <= max) return list
  const size = list.length / max
  return Array.from({ length: max }, (_, i) => {
    const part = list.slice(Math.floor(i * size), Math.floor((i + 1) * size))
    return part.includes('failed') ? 'failed' : part.every(x => x === 'done') ? 'done' : part.some(x => x === 'active' || x === 'done') ? 'active' : 'pending'
  })
}

/** Pads with non-breaking spaces so the columns of every row line up. */
export const pad = (s: string, n: number): string => s.padStart(n, '\u00A0')

/** The bar's first-glance symbol: a circle filling with progress, a tick, or a cross. */
export function mark(bar: Bar): string {
  if (bar.state === 'done') return '✓'
  if (bar.state === 'error') return '✗'
  const f = fraction(bar) ?? 0
  return f >= 0.75 ? '◕' : f >= 0.5 ? '◑' : f > 0 ? '◔' : '○'
}

/** The bar the mod opens when you send a prompt: it counts time and tokens, and stays after the answer. */
export function startPrompt(bars: readonly Bar[], id: string, text: string, now: number, keep: number, autoclose: boolean): Bar[] {
  const title = text.replace(/\s+/g, ' ').trim().slice(0, 60) || 'Prompt'
  const bar: Bar = { id, title, steps: PHASES.map((t, i) => ({ title: t, status: i === 0 ? ('done' as const) : i === 1 ? ('active' as const) : ('pending' as const) })), state: 'running', kind: 'prompt', startedAt: now }
  const before = autoclose ? bars.filter(b => b.state === 'running') : [...bars]
  return [...before, bar].slice(-Math.max(1, keep))
}

/** The turn ended: every running prompt bar finishes (done on an answer, error when stopped). */
export function finishPrompts(bars: readonly Bar[], now: number, answered: boolean): Bar[] {
  return bars.map(b => {
    if (b.kind !== 'prompt' || b.state !== 'running') return b
    const steps = answered ? b.steps.map(s => (s.status === 'failed' ? s : { ...s, status: 'done' as const })) : b.steps
    return { ...b, steps, state: answered ? 'done' : 'error', endedAt: now, ...(answered ? {} : { note: 'Stopped' }) }
  })
}

export function addTokens(bars: readonly Bar[], used: number): Bar[] {
  return bars.map(b => (b.kind === 'prompt' && b.state === 'running' ? { ...b, tokens: (b.tokens ?? 0) + used } : b))
}

/** A model task bar folds into the prompt bar that is running, so one bar shows the whole prompt. */
export function foldTask(bars: readonly Bar[], c: Change): { bars: Bar[]; bar: Bar } | { error: string } | null {
  const host = [...bars].reverse().find(b => b.kind === 'prompt' && b.state === 'running' && (!b.taskId || b.taskId === c.id))
  if (!host) return null
  const virtual: Bar = { id: c.id, title: host.title, steps: host.steps, state: 'running' }
  const out = apply(host.taskId ? [virtual] : [], c)
  if ('error' in out) return out
  const merged: Bar = { ...host, steps: out.bar.steps, taskId: c.id, ...(c.note ? { note: c.note } : {}) }
  return { bars: bars.map(b => (b.id === host.id ? merged : b)), bar: { ...out.bar, id: c.id } }
}

/** 0 to 1; null while a running bar has no steps to count. */
export function fraction(bar: Bar): number | null {
  if (bar.state === 'done') return 1
  if (!bar.steps.length) return null
  return doneCount(bar) / bar.steps.length
}

export function fmtTokens(n: number): string {
  return n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${(n / 1000).toFixed(n >= 10_000 ? 0 : 1)}k` : String(n)
}

export function fmtElapsed(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000))
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.floor(s / 60)}m${String(s % 60).padStart(2, '0')}s` : `${Math.floor(s / 3600)}h${String(Math.floor(s / 60) % 60).padStart(2, '0')}m`
}

/** A bar's title cut to a few words, so a narrow window keeps every bar on one line. */
export const TITLE_CHARS = 28
export function shortTitle(title: string, max = TITLE_CHARS): string {
  const t = title.replace(/\s+/g, ' ').trim()
  return t.length <= max ? t : `${t.slice(0, max - 1).trimEnd()}…`
}

/** The figures at a bar's right end, as one short piece of text: "100% 3m43s 2.5M". */
export function stats(pct: string, time: string, tokens: number | undefined): string {
  return [pct, time, tokens ? fmtTokens(tokens) : ''].filter(Boolean).join(' ')
}

/** A track of block characters: filled to the fraction, or a moving stretch while the length is unknown. */
export function track(width: number, frac: number | null, tick: number): string {
  if (frac !== null) {
    const full = Math.round(Math.min(1, Math.max(0, frac)) * width)
    return '█'.repeat(full) + '░'.repeat(width - full)
  }
  const span = Math.max(3, Math.floor(width / 5))
  const at = tick % (width + span)
  return Array.from({ length: width }, (_, i) => (i >= at - span && i < at ? '█' : '░')).join('')
}

export type Setting = { max: number; autoclose: boolean; agents: boolean }
