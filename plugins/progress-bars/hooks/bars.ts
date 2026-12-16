// Pure parts of Progress Bars: the bars, how one tool call changes them, and the text the model reads.

export type StepStatus = 'pending' | 'active' | 'done' | 'failed'
export type Step = { title: string; status: StepStatus }
export type BarState = 'running' | 'done' | 'error'
export type Bar = { id: string; title: string; steps: Step[]; state: BarState; note?: string }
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
  return { bars: [...rest, bar].slice(-MAX_BARS), bar }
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
