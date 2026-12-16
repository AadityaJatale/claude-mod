// Phase 4: what each model request cost, per model, tool, prompt and cache miss,
// plus the rate-limit burn rate and plain-rule recommendations. Pure functions over
// plain JSON data (kept in $.state for the session, per-model days in $.store).

export type ModelStat = { usd: number; input: number; output: number; cacheRead: number; cacheWrite: number; steps: number; shortSteps: number }
export type PromptStat = { text: string; usd: number; steps: number; tools: number }
export type Sample = { t: number; pct: number }
export type Insights = {
  models: Record<string, ModelStat>
  mainUsd: number
  helperUsd: number
  tools: Record<string, { calls: number; tokens: number }>
  prompts: PromptStat[]
  current: PromptStat | null
  misses: Record<string, number>
  limits: Record<string, Sample[]>
}

export const emptyInsights = (): Insights => ({ models: {}, mainUsd: 0, helperUsd: 0, tools: {}, prompts: [], current: null, misses: {}, limits: {} })

const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) && n > 0 ? n : 0)

// Whatever was stored, as a well-formed Insights (an older version's value, or garbage).
export function sanitizeInsights(v: unknown): Insights {
  const s = emptyInsights()
  const o = v as any
  if (!o || typeof o !== 'object') return s
  for (const [k, m] of Object.entries(o.models ?? {})) {
    const x = m as any
    s.models[k] = { usd: num(x?.usd), input: num(x?.input), output: num(x?.output), cacheRead: num(x?.cacheRead), cacheWrite: num(x?.cacheWrite), steps: num(x?.steps), shortSteps: num(x?.shortSteps) }
  }
  s.mainUsd = num(o.mainUsd)
  s.helperUsd = num(o.helperUsd)
  for (const [k, t] of Object.entries(o.tools ?? {})) s.tools[k] = { calls: num((t as any)?.calls), tokens: num((t as any)?.tokens) }
  if (Array.isArray(o.prompts)) s.prompts = o.prompts.filter((p: any) => p && typeof p.text === 'string').slice(-40)
  if (o.current && typeof o.current.text === 'string') s.current = o.current
  for (const [k, n] of Object.entries(o.misses ?? {})) s.misses[k] = num(n)
  for (const [k, list] of Object.entries(o.limits ?? {})) if (Array.isArray(list)) s.limits[k] = list.filter((x: any) => Number.isFinite(x?.t) && Number.isFinite(x?.pct))
  return s
}

// 'claude-opus-5-5' → 'Opus 5.5'; 'claude-sonnet-4-20250514' → 'Sonnet 4'; else the id.
export function shortModel(id: string): string {
  const m = /(opus|sonnet|haiku|fable)-(\d+)(?:-(\d{1,2}))?(?!\d)/i.exec(id)
  if (!m) return id.replace(/^claude-/, '') || 'unknown'
  const fam = m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase()
  return `${fam} ${m[2]}${m[3] ? '.' + m[3] : ''}`
}

// MCP tools group by server: mcp__github__list_issues → 'MCP github'.
export function toolGroup(tool: string): string {
  const m = /^mcp__([^_]+(?:_[^_]+)*?)__/.exec(tool)
  if (!m) return tool
  const server = m[1].length > 20 ? m[1].slice(0, 8) : m[1] // a UUID-named connector
  return `MCP ${server}`
}

export type StepUsage = { input_tokens: number; output_tokens: number; cache_read_input_tokens: number; cache_creation_input_tokens: number }

export function addStep(s: Insights, model: string, u: StepUsage, usd: number, isHelper: boolean): Insights {
  const name = shortModel(model)
  const cur = s.models[name] ?? { usd: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, steps: 0, shortSteps: 0 }
  const spend = num(usd)
  const out = num(u.output_tokens)
  return {
    ...s,
    models: {
      ...s.models,
      [name]: {
        usd: cur.usd + spend,
        input: cur.input + num(u.input_tokens),
        output: cur.output + out,
        cacheRead: cur.cacheRead + num(u.cache_read_input_tokens),
        cacheWrite: cur.cacheWrite + num(u.cache_creation_input_tokens),
        steps: cur.steps + 1,
        shortSteps: cur.shortSteps + (out < 300 ? 1 : 0),
      },
    },
    mainUsd: s.mainUsd + (isHelper ? 0 : spend),
    helperUsd: s.helperUsd + (isHelper ? spend : 0),
    current: s.current ? { ...s.current, usd: s.current.usd + spend, steps: s.current.steps + 1 } : null,
  }
}

// A tool result's size in tokens, estimated at 4 characters a token.
export function addTool(s: Insights, tool: string, chars: number): Insights {
  const g = toolGroup(tool)
  const cur = s.tools[g] ?? { calls: 0, tokens: 0 }
  return {
    ...s,
    tools: { ...s.tools, [g]: { calls: cur.calls + 1, tokens: cur.tokens + Math.round(num(chars) / 4) } },
    current: s.current ? { ...s.current, tools: s.current.tools + 1 } : null,
  }
}

const snippet = (t: string) => {
  const one = t.replace(/\s+/g, ' ').trim()
  return one.length > 60 ? one.slice(0, 57) + '…' : one
}

export function startPrompt(s: Insights, text: string): Insights {
  return { ...endPrompt(s), current: { text: snippet(text), usd: 0, steps: 0, tools: 0 } }
}

export function endPrompt(s: Insights): Insights {
  if (!s.current) return s
  const done = s.current.steps > 0 ? [...s.prompts, s.current].slice(-40) : s.prompts
  return { ...s, prompts: done, current: null }
}

export function addMiss(s: Insights, causes: readonly string[]): Insights {
  const misses = { ...s.misses }
  for (const c of causes.length ? causes : ['unknown']) misses[c] = (misses[c] ?? 0) + 1
  return { ...s, misses }
}

// A step re-wrote most of a large prompt into the cache instead of reading it.
export function isMiss(u: StepUsage): boolean {
  const total = num(u.input_tokens) + num(u.cache_read_input_tokens) + num(u.cache_creation_input_tokens)
  return total >= 5000 && num(u.cache_creation_input_tokens) > total * 0.5
}

const KEEP_MS = 3 * 3_600_000
export function addLimitSample(s: Insights, kind: string, pct: number, t: number): Insights {
  const list = (s.limits[kind] ?? []).filter(x => t - x.t <= KEEP_MS)
  const last = list[list.length - 1]
  if (last && last.pct === pct && t - last.t < 600_000) return s
  return { ...s, limits: { ...s.limits, [kind]: [...list, { t, pct }].slice(-60) } }
}

// Percent per hour over the last 90 minutes; null without a rise over 10+ minutes.
export function burnRate(samples: Sample[], now: number): number | null {
  const recent = samples.filter(x => now - x.t <= 90 * 60_000)
  if (recent.length < 2) return null
  const a = recent[0]
  const b = recent[recent.length - 1]
  const hours = (b.t - a.t) / 3_600_000
  if (hours < 1 / 6 || b.pct <= a.pct) return null
  return (b.pct - a.pct) / hours
}

// The share of input tokens read from the prompt cache; null below 10k tokens.
export function cacheHit(models: Record<string, ModelStat>): number | null {
  let read = 0
  let all = 0
  for (const m of Object.values(models)) {
    read += m.cacheRead
    all += m.cacheRead + m.cacheWrite + m.input
  }
  return all >= 10_000 ? read / all : null
}

export function duration(ms: number): string {
  const min = Math.max(1, Math.round(ms / 60_000))
  if (min < 60) return `${min}m`
  const hrs = Math.floor(min / 60)
  if (hrs < 48) return `${hrs}h${min % 60 ? ` ${min % 60}m` : ''}`
  return `${Math.round(hrs / 24)}d`
}

export const LIMIT_NAME: Record<string, string> = { five_hour: '5-hour', seven_day: '7-day', spend_limit: 'Spend' }

export const MISS_TEXT: Record<string, string> = {
  model_changed: 'model switched',
  effort_changed: 'effort changed',
  fast_mode_changed: 'fast mode toggled',
  thinking_mode_changed: 'thinking mode changed',
  tools_changed: 'tools changed (MCP connected or dropped)',
  system_prompt_changed: 'system prompt changed',
  messages_rewritten: 'history rewritten (compact or rewind)',
  ttl_expired_5m: 'idle over 5 min',
  ttl_expired_1h: 'idle over 1 hour',
  auto_mode_changed: 'auto mode toggled',
  likely_server_side: 'server side',
  unknown: 'unknown',
}

const TOOL_TIP: Record<string, string> = {
  Read: 'Read big files with offset/limit, or Grep for the part you need first.',
  Bash: 'Trim command output (| head, --quiet, -q) before it reaches the model.',
  PowerShell: 'Trim command output (Select-Object -First) before it reaches the model.',
  WebFetch: 'Fetch fewer pages, or lower the search cap.',
  WebSearch: 'Ask for fewer searches, or lower the search cap.',
  Grep: 'Narrow Grep with a glob or path, and use files_with_matches first.',
  Agent: 'Subagent reports are large; ask them for a short summary.',
}

export type Limit = { kind: string; percentUsed: number; resetsAt?: string }
export type Tip = { level: 'warn' | 'tip'; text: string }

export function recommend(i: {
  s: Insights
  limits: Limit[]
  now: number
  contextPct?: number
  contextTokens?: number
  agentsOn: boolean
  fmtMoney: (n: number) => string
  fmtTokens: (n: number) => string
}): Tip[] {
  const out: Tip[] = []
  const { s } = i

  for (const l of i.limits) {
    const name = LIMIT_NAME[l.kind] ?? l.kind
    const resetIn = l.resetsAt ? Date.parse(l.resetsAt) - i.now : NaN
    const rate = burnRate(s.limits[l.kind] ?? [], i.now)
    const eta = rate ? ((100 - l.percentUsed) / rate) * 3_600_000 : NaN
    if (l.percentUsed >= 90) {
      out.push({ level: 'warn', text: `${name} limit at ${l.percentUsed}%${Number.isFinite(resetIn) ? `; resets in ${duration(resetIn)}` : ''}. Keep the rest for what needs Opus.` })
    } else if (Number.isFinite(eta) && (!Number.isFinite(resetIn) || eta < resetIn)) {
      out.push({ level: 'warn', text: `At this pace the ${name} limit runs out in ~${duration(eta)}${Number.isFinite(resetIn) ? `, before it resets in ${duration(resetIn)}` : ''}. Move routine steps to Sonnet (/model sonnet).` })
    }
  }

  const models = Object.entries(s.models)
  const modelUsd = models.reduce((a, [, m]) => a + m.usd, 0)
  const opus = models.filter(([n]) => n.startsWith('Opus'))
  const opusUsd = opus.reduce((a, [, m]) => a + m.usd, 0)
  const opusSteps = opus.reduce((a, [, m]) => a + m.steps, 0)
  const opusShort = opus.reduce((a, [, m]) => a + m.shortSteps, 0)
  if (modelUsd >= 0.5 && opusUsd / modelUsd >= 0.6 && opusSteps >= 6 && opusShort / opusSteps >= 0.5) {
    out.push({ level: 'tip', text: `Opus made ${Math.round((opusUsd / modelUsd) * 100)}% of the spend, and ${Math.round((opusShort / opusSteps) * 100)}% of its steps were short tool calls. Sonnet does those for less: /model sonnet, back to Opus for hard design.` })
  }

  if ((i.contextPct ?? 0) >= 60) {
    out.push({ level: 'tip', text: `Context is ${i.contextPct}% full, so every request re-sends ~${i.fmtTokens(i.contextTokens ?? 0)} tokens. /compact now, or /clear before the next unrelated task.` })
  }

  const hit = cacheHit(s.models)
  const causes = Object.entries(s.misses).sort((a, b) => b[1] - a[1])
  const missCount = causes.reduce((a, [, n]) => a + n, 0)
  const causeText = causes.slice(0, 2).map(([c, n]) => `${MISS_TEXT[c] ?? c} ×${n}`).join(', ')
  if (hit !== null && hit < 0.7) {
    out.push({ level: 'tip', text: `Only ${Math.round(hit * 100)}% of input came from the prompt cache${causeText ? ` (misses: ${causeText})` : ''}. Keep one model per session and avoid long pauses mid-task.` })
  } else if ((s.misses.model_changed ?? 0) + (s.misses.effort_changed ?? 0) >= 2) {
    out.push({ level: 'tip', text: `Switching model or effort re-sent the whole context ${missCount} times (${causeText}). Pick one per session where you can.` })
  }

  const tools = Object.entries(s.tools).sort((a, b) => b[1].tokens - a[1].tokens)
  const toolSum = tools.reduce((a, [, t]) => a + t.tokens, 0)
  const top = tools[0]
  if (top && top[1].tokens >= 20_000 && top[1].tokens / toolSum >= 0.4) {
    const base = top[0].startsWith('MCP ') ? 'Ask that server for fewer results or fields.' : TOOL_TIP[top[0]] ?? ''
    out.push({ level: 'tip', text: `${top[0]} results added ${i.fmtTokens(top[1].tokens)} tokens, ${Math.round((top[1].tokens / toolSum) * 100)}% of all tool output. ${base}`.trim() })
  }

  const spend = s.mainUsd + s.helperUsd
  if (spend >= 0.5 && s.helperUsd / spend >= 0.3 && !i.agentsOn) {
    out.push({ level: 'tip', text: `Subagents made ${Math.round((s.helperUsd / spend) * 100)}% of the spend. /token-guard agents on adds a Haiku search helper they can use instead.` })
  }

  const prompts = [...s.prompts, ...(s.current ? [s.current] : [])]
  const pSum = prompts.reduce((a, p) => a + p.usd, 0)
  const big = [...prompts].sort((a, b) => b.usd - a.usd)[0]
  if (big && prompts.length >= 3 && pSum >= 0.5 && big.usd / pSum >= 0.3) {
    out.push({ level: 'tip', text: `One prompt made ${Math.round((big.usd / pSum) * 100)}% of the spend ("${big.text}", ${big.steps} steps). Splitting big asks keeps the context small.` })
  }

  return [...out.filter(t => t.level === 'warn'), ...out.filter(t => t.level === 'tip')].slice(0, 3)
}

// ---- per-model spend by day, kept 30 days in $.store ----
export type ModelLedger = { days: Record<string, Record<string, number>> }
export const MODEL_LEDGER_KEY = 'model-ledger'

export function sanitizeModelLedger(v: unknown): ModelLedger {
  const out: ModelLedger = { days: {} }
  const days = (v as any)?.days
  if (!days || typeof days !== 'object') return out
  for (const [d, m] of Object.entries(days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || !m || typeof m !== 'object') continue
    const clean: Record<string, number> = {}
    for (const [k, n] of Object.entries(m as any)) if (num(n) > 0) clean[k] = n as number
    out.days[d] = clean
  }
  return out
}

export function bookModels(l: ModelLedger, day: string, spend: Record<string, number>): ModelLedger {
  const days = { ...l.days }
  const cur = { ...(days[day] ?? {}) }
  for (const [m, usd] of Object.entries(spend)) if (num(usd) > 0) cur[m] = (cur[m] ?? 0) + usd
  days[day] = cur
  const keep = Object.keys(days).sort().slice(-30)
  return { days: Object.fromEntries(keep.map(d => [d, days[d]])) }
}

export function modelTotals(l: ModelLedger, fromDay: string): { model: string; usd: number }[] {
  const sum: Record<string, number> = {}
  for (const [d, m] of Object.entries(l.days)) if (d >= fromDay) for (const [k, n] of Object.entries(m)) sum[k] = (sum[k] ?? 0) + n
  return Object.entries(sum)
    .map(([model, usd]) => ({ model, usd }))
    .sort((a, b) => b.usd - a.usd)
}
