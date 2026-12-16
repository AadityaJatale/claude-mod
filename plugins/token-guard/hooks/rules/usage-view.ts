// Phase 4: what the /token-guard-spend view shows, as plain data. Pure: the card only lays it out.
import type { Row, TaskType } from './ledger.ts'
import { cacheHit, burnRate, duration, LIMIT_NAME, MISS_TEXT, recommend, type Insights, type Limit, type Tip } from './insights.ts'

export const LABEL: Record<TaskType, string> = {
  crawl: 'Scraping',
  ocr: 'OCR',
  web: 'Website',
  research: 'Research',
  code: 'Coding',
  other: 'Other',
}

export function bar(part: number, whole: number, width = 10): string {
  const n = whole > 0 ? Math.round((Math.max(0, part) / whole) * width) : 0
  const filled = Math.min(width, part > 0 ? Math.max(1, n) : 0)
  return '█'.repeat(filled) + '░'.repeat(width - filled)
}

export const money = (n: number) => (n > 0 && n < 0.01 ? '<$0.01' : `$${n.toFixed(2)}`)
export const tokens = (n: number) => (n >= 1_000_000 ? `${(n / 1e6).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`)
const pct = (part: number, whole: number) => (whole > 0 ? `${Math.round((part / whole) * 100)}%` : '—')

export type Tone = 'success' | 'warning' | 'error'
export type TaskLine = { label: string; bar: string; usd: string; share: string }
export type HelperLine = { name: string; model: string; tokens: string; working: boolean }
export type LimitLine = { label: string; pct: string; bar: string; tone: Tone; note: string }
export type ModelLine = { name: string; usd: string; bar: string; share: string; detail: string }
export type ToolLine = { name: string; tokens: string; bar: string; detail: string }
export type PromptLine = { usd: string; text: string; detail: string }

export type UsageView = {
  session: string
  searches: { bar: string; text: string; tone: Tone }
  week: TaskLine[]
  weekTotal: string
  today: string
  helpers: HelperLine[]
  testsOn: boolean
  agentsOn: boolean
  limits: LimitLine[]
  models: ModelLine[]
  split: string | null
  cache: string | null
  tools: ToolLine[]
  prompts: PromptLine[]
  tips: Tip[]
  weekModels: TaskLine[]
  weekTasks: string
}

const modelName = (m: unknown) => {
  const s = String(m ?? '').toLowerCase()
  return s.includes('haiku') ? 'Haiku' : s.includes('sonnet') ? 'Sonnet' : s.includes('opus') ? 'Opus' : s.includes('fable') ? 'Fable' : s ? s.replace(/^claude-/, '') : '—'
}

export function usageView(i: {
  sessionUsd: number
  used: number
  limit: number
  today: Row[]
  week: Row[]
  agents: any[]
  testsOn: boolean
  agentsOn: boolean
  insights?: Insights
  limits?: Limit[]
  now?: number
  contextPct?: number
  contextTokens?: number
  weekModels?: { model: string; usd: number }[]
}): UsageView {
  const weekSum = i.week.reduce((a, r) => a + r.usd, 0)
  const todaySum = i.today.reduce((a, r) => a + r.usd, 0)
  const todayTurns = i.today.reduce((a, r) => a + r.turns, 0)
  const left = i.limit - i.used
  const now = i.now ?? 0
  const s = i.insights

  const limits: LimitLine[] = (i.limits ?? [])
    .filter(l => Number.isFinite(l.percentUsed))
    .map(l => {
      const resetIn = l.resetsAt ? Date.parse(l.resetsAt) - now : NaN
      const rate = s ? burnRate(s.limits[l.kind] ?? [], now) : null
      const notes: string[] = []
      if (Number.isFinite(resetIn) && resetIn > 0) notes.push(`resets in ${duration(resetIn)}`)
      if (rate) notes.push(`+${rate >= 10 ? Math.round(rate) : rate.toFixed(1)}%/h, full in ~${duration(((100 - l.percentUsed) / rate) * 3_600_000)}`)
      return {
        label: LIMIT_NAME[l.kind] ?? l.kind,
        pct: `${Math.round(l.percentUsed)}%`,
        bar: bar(l.percentUsed, 100),
        tone: (l.percentUsed >= 85 ? 'error' : l.percentUsed >= 60 ? 'warning' : 'success') as Tone,
        note: notes.join(' · '),
      }
    })

  const modelRows = s ? Object.entries(s.models).sort((a, b) => b[1].usd - a[1].usd) : []
  const modelSum = modelRows.reduce((a, [, m]) => a + m.usd, 0)
  const models: ModelLine[] = modelRows.slice(0, 5).map(([name, m]) => {
    const inAll = m.input + m.cacheRead + m.cacheWrite
    return {
      name,
      usd: money(m.usd),
      bar: bar(m.usd, modelSum),
      share: pct(m.usd, modelSum),
      detail: `${m.steps} req · in ${tokens(inAll)} · out ${tokens(m.output)}${inAll > 0 ? ` · ${pct(m.cacheRead, inAll)} cached` : ''}`,
    }
  })

  const hit = s ? cacheHit(s.models) : null
  const misses = s ? Object.entries(s.misses).sort((a, b) => b[1] - a[1]) : []
  const missN = misses.reduce((a, [, n]) => a + n, 0)
  const cache =
    hit === null
      ? null
      : `${Math.round(hit * 100)}% of input read from cache · ${missN === 0 ? 'no misses' : `${missN} miss${missN === 1 ? '' : 'es'}: ${misses.slice(0, 3).map(([c, n]) => `${MISS_TEXT[c] ?? c} ×${n}`).join(', ')}`}`

  const toolRows = s ? Object.entries(s.tools).sort((a, b) => b[1].tokens - a[1].tokens) : []
  const toolSum = toolRows.reduce((a, [, t]) => a + t.tokens, 0)
  const tools: ToolLine[] = toolRows.slice(0, 5).map(([name, t]) => ({
    name,
    tokens: tokens(t.tokens),
    bar: bar(t.tokens, toolSum),
    detail: `${pct(t.tokens, toolSum)} · ${t.calls} call${t.calls === 1 ? '' : 's'}`,
  }))

  const allPrompts = s ? [...s.prompts, ...(s.current ? [s.current] : [])] : []
  const prompts: PromptLine[] = [...allPrompts]
    .sort((a, b) => b.usd - a.usd)
    .slice(0, 3)
    .filter(p => p.usd > 0)
    .map(p => ({ usd: money(p.usd), text: `"${p.text}"`, detail: `${p.steps} req · ${p.tools} tool calls` }))

  const split = s && s.helperUsd > 0 ? `Main chat ${money(s.mainUsd)} · subagents ${money(s.helperUsd)} (${pct(s.helperUsd, s.mainUsd + s.helperUsd)})` : null

  const tips = s
    ? recommend({ s, limits: i.limits ?? [], now, contextPct: i.contextPct, contextTokens: i.contextTokens, agentsOn: i.agentsOn, fmtMoney: money, fmtTokens: tokens })
    : []

  const wm = i.weekModels ?? []
  const wmSum = wm.reduce((a, r) => a + r.usd, 0)

  return {
    session: money(i.sessionUsd),
    searches: {
      bar: bar(i.used, i.limit),
      text: `${i.used} of ${i.limit}`,
      tone: left <= 0 ? 'error' : left <= 2 ? 'warning' : 'success',
    },
    week: i.week.map(r => ({
      label: LABEL[r.type],
      bar: bar(r.usd, weekSum),
      usd: money(r.usd),
      share: pct(r.usd, weekSum),
    })),
    weekTotal: money(weekSum),
    today: todayTurns === 0 ? 'Nothing yet today' : `Today ${money(todaySum)} over ${todayTurns} prompt${todayTurns === 1 ? '' : 's'}`,
    helpers: i.agents.slice(-6).map(a => ({
      name: String(a.type ?? a.description ?? 'agent').replace(/^token-guard:/, ''),
      model: modelName(a.model),
      tokens: `${tokens(a.tokenCount ?? 0)} tokens`,
      working: a.status === 'running',
    })),
    testsOn: i.testsOn,
    agentsOn: i.agentsOn,
    limits,
    models,
    split,
    cache,
    tools,
    prompts,
    tips,
    weekModels: wm.slice(0, 5).map(r => ({ label: r.model, bar: bar(r.usd, wmSum), usd: money(r.usd), share: pct(r.usd, wmSum) })),
    weekTasks: i.week.map(r => `${LABEL[r.type]} ${pct(r.usd, weekSum)}`).join(' · '),
  }
}

// The same report as plain text: what the model reads, and what a surface shows when
// the card hook does not draw.
export function usageText(v: UsageView): string {
  const pad = (x: string, n = 12) => x.padEnd(n)
  const out: string[] = [`${v.session} spent this session (estimate)`]
  if (v.limits.length) out.push('', 'PLAN LIMITS', ...v.limits.map(l => `${pad(l.label)}${l.pct.padStart(4)}  ${l.bar}  ${l.note}`))
  if (v.tips.length) out.push('', 'DO THIS NEXT', ...v.tips.map(t => `${t.level === 'warn' ? '!' : '›'} ${t.text}`))
  if (v.models.length) {
    out.push('', 'BY MODEL · THIS SESSION', ...v.models.map(m => `${pad(m.name)}${m.usd.padStart(7)}  ${m.bar}  ${m.share.padStart(4)}  ${m.detail}`))
    if (v.split) out.push(v.split)
    if (v.cache) out.push(`Cache: ${v.cache}`)
  }
  if (v.tools.length) out.push('', 'WHAT FILLED THE CONTEXT · TOOL RESULTS', ...v.tools.map(t => `${pad(t.name)}${t.tokens.padStart(6)}  ${t.bar}  ${t.detail}`))
  if (v.prompts.length) out.push('', 'COSTLIEST PROMPTS', ...v.prompts.map(p => `${p.usd.padStart(7)}  ${p.text}  ${p.detail}`))
  out.push('', `LAST 7 DAYS · ${v.weekTotal} · ${v.today.toLowerCase()}`)
  if (v.weekModels.length) out.push(...v.weekModels.map(r => `${pad(r.label)}${r.usd.padStart(7)}  ${r.bar}  ${r.share}`))
  if (v.weekTasks) out.push(`By task: ${v.weekTasks}`)
  if (!v.weekModels.length && !v.weekTasks) out.push('Nothing yet.')
  out.push('', `Searches this prompt ${v.searches.text}`)
  if (v.helpers.length) out.push(...v.helpers.map(a => `Helper ${a.name}: ${a.working ? 'working' : 'done'} · ${a.model} · ${a.tokens}`))
  out.push(
    `${v.testsOn ? '●' : '○'} Tests after edits ${v.testsOn ? 'on' : 'off · /token-guard tests on'}`,
    `${v.agentsOn ? '●' : '○'} Cheap helper agents ${v.agentsOn ? 'on' : 'off · /token-guard agents on'}`,
  )
  return out.join('\n')
}

// One short line for the banner above the prompt: session spend, the main task type
// today, and searches once any were made this prompt.
export function usageLine(sessionUsd: number, today: Row[], used: number, limit: number): string {
  const parts = [`${money(sessionUsd)} this session`]
  const sum = today.reduce((a, r) => a + r.usd, 0)
  const top = today[0] // totals() sorts by spend
  if (top && sum > 0) parts.push(`mostly ${LABEL[top.type]} ${Math.round((top.usd / sum) * 100)}%`)
  if (used > 0) parts.push(`${used}/${limit} searches`)
  return parts.join(' · ')
}
