// Phase 4: usage ledger. Each turn's cost (the engine's own /cost estimate) is booked
// under a task type guessed from the prompt. Kept 30 days in $.store. Pure functions.

export type TaskType = 'crawl' | 'ocr' | 'web' | 'research' | 'code' | 'other'
export const TASK_TYPES: TaskType[] = ['crawl', 'ocr', 'web', 'research', 'code', 'other']

export type Bucket = { turns: number; usd: number }
export type Ledger = { days: Record<string, Partial<Record<TaskType, Bucket>>> }
export const LEDGER_KEY = 'ledger'
const KEEP_DAYS = 30

const RULES: [TaskType, RegExp][] = [
  ['crawl', /\b(crawl\w*|scrap\w*|spider|playwright|selenium|scrapy|listings?|pagination|robots\.txt|sitemap)\b/i],
  ['ocr', /\b(ocr|tesseract|paddle\w*|easyocr|scan(ned)?|pdf|image to text|bounding box)\b/i],
  ['web', /\b(next\.?js|react|tailwind|component|page\.tsx|layout|css|vercel|frontend|route handler|ui)\b/i],
  ['research', /\b(research|compare|investigate|look up|find out|sources?|papers?|summari[sz]e (the )?(web|articles?))\b/i],
  ['code', /\b(fix|bug|refactor|test|function|class|module|error|rename|implement|parser|script)\b/i],
]

export function classifyTask(text: string): TaskType {
  for (const [type, re] of RULES) if (re.test(text)) return type
  return 'other'
}

export function emptyLedger(): Ledger {
  return { days: {} }
}

export function sanitizeLedger(v: unknown): Ledger {
  const out = emptyLedger()
  const days = (v as any)?.days
  if (!days || typeof days !== 'object') return out
  for (const [day, buckets] of Object.entries(days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !buckets || typeof buckets !== 'object') continue
    const clean: Partial<Record<TaskType, Bucket>> = {}
    for (const t of TASK_TYPES) {
      const b = (buckets as any)[t]
      if (b && Number.isFinite(b.turns) && Number.isFinite(b.usd)) clean[t] = { turns: b.turns, usd: b.usd }
    }
    out.days[day] = clean
  }
  return out
}

export const dayOf = (ms: number): string => new Date(ms).toISOString().slice(0, 10)

export function bookTurn(l: Ledger, day: string, type: TaskType, usd: number): Ledger {
  const spend = Number.isFinite(usd) && usd > 0 ? usd : 0
  const days = { ...l.days }
  const cur = { ...(days[day] ?? {}) }
  const b = cur[type] ?? { turns: 0, usd: 0 }
  cur[type] = { turns: b.turns + 1, usd: b.usd + spend }
  days[day] = cur
  const keep = Object.keys(days).sort().slice(-KEEP_DAYS)
  return { days: Object.fromEntries(keep.map(d => [d, days[d]])) }
}

export type Row = { type: TaskType; turns: number; usd: number }

export function totals(l: Ledger, fromDay: string): Row[] {
  const sum: Record<string, Row> = {}
  for (const [day, buckets] of Object.entries(l.days)) {
    if (day < fromDay) continue
    for (const t of TASK_TYPES) {
      const b = buckets[t]
      if (!b) continue
      const r = (sum[t] ??= { type: t, turns: 0, usd: 0 })
      r.turns += b.turns
      r.usd += b.usd
    }
  }
  return Object.values(sum).sort((a, b) => b.usd - a.usd)
}

const money = (n: number) => `$${n.toFixed(2)}`

export function formatLedger(l: Ledger, today: string, weekAgo: string): string {
  const fmt = (rows: Row[]) =>
    rows.length === 0 ? '  nothing booked yet' : rows.map(r => `  ${r.type.padEnd(9)} ${money(r.usd).padStart(8)}  ${r.turns} turn${r.turns === 1 ? '' : 's'}  (${money(r.usd / r.turns)}/turn)`).join('\n')
  return [`Spend by task type (estimate, from /cost):`, `today`, fmt(totals(l, today)), `last 7 days`, fmt(totals(l, weekAgo))].join('\n')
}
