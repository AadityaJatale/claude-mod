import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  addLimitSample, addMiss, addStep, addTool, bookModels, burnRate, cacheHit, duration, emptyInsights, endPrompt,
  isMiss, modelTotals, recommend, sanitizeInsights, shortModel, startPrompt, toolGroup,
} from '../hooks/rules/insights.ts'
import { money, tokens, usageText, usageView } from '../hooks/rules/usage-view.ts'

const U = (input: number, output: number, read: number, write: number) => ({ input_tokens: input, output_tokens: output, cache_read_input_tokens: read, cache_creation_input_tokens: write })

test('model names and tool groups', () => {
  assert.equal(shortModel('claude-opus-5-5'), 'Opus 5.5')
  assert.equal(shortModel('claude-sonnet-4-20250514'), 'Sonnet 4')
  assert.equal(shortModel('claude-haiku-4-5-20251001'), 'Haiku 4.5')
  assert.equal(shortModel('gpt-x'), 'gpt-x')
  assert.equal(toolGroup('mcp__github__list_issues'), 'MCP github')
  assert.equal(toolGroup('Read'), 'Read')
})

test('steps add up per model, main vs helpers, and per prompt', () => {
  let s = startPrompt(emptyInsights(), 'Build the   report\nnow')
  s = addStep(s, 'claude-opus-5-5', U(100, 50, 9000, 0), 0.3, false)
  s = addStep(s, 'claude-haiku-5-5', U(100, 800, 0, 2000), 0.01, true)
  s = addTool(s, 'Read', 4000)
  assert.equal(s.models['Opus 5.5'].steps, 1)
  assert.equal(s.models['Opus 5.5'].shortSteps, 1)
  assert.equal(s.models['Haiku 5.5'].shortSteps, 0)
  assert.equal(s.mainUsd, 0.3)
  assert.equal(s.helperUsd, 0.01)
  assert.deepEqual(s.tools.Read, { calls: 1, tokens: 1000 })
  assert.equal(s.current?.text, 'Build the report now')
  s = endPrompt(s)
  assert.equal(s.prompts.length, 1)
  assert.equal(s.prompts[0].steps, 2)
  assert.equal(endPrompt(startPrompt(s, 'nothing ran')).prompts.length, 1) // a prompt with no request is dropped
  assert.equal(addStep(s, 'x', U(1, 1, 0, 0), NaN, false).mainUsd, s.mainUsd) // bad cost counts as 0
})

test('cache: hit rate and what counts as a miss', () => {
  assert.equal(isMiss(U(10, 0, 0, 8000)), true)
  assert.equal(isMiss(U(10, 0, 8000, 500)), false)
  assert.equal(isMiss(U(10, 0, 0, 3000)), false) // small prompts are ignored
  let s = addStep(emptyInsights(), 'claude-opus-5-5', U(0, 0, 9000, 1000), 0, false)
  assert.equal(cacheHit(s.models), 0.9)
  assert.equal(cacheHit(emptyInsights().models), null)
  s = addMiss(addMiss(s, ['model_changed']), [])
  assert.deepEqual(s.misses, { model_changed: 1, unknown: 1 })
})

test('limit samples and burn rate', () => {
  const t0 = 1_000_000_000
  let s = addLimitSample(emptyInsights(), 'five_hour', 20, t0)
  s = addLimitSample(s, 'five_hour', 20, t0 + 60_000) // same value within 10 min: skipped
  assert.equal(s.limits.five_hour.length, 1)
  s = addLimitSample(s, 'five_hour', 30, t0 + 30 * 60_000)
  assert.equal(burnRate(s.limits.five_hour, t0 + 30 * 60_000), 20) // 10 points in half an hour
  assert.equal(burnRate(s.limits.five_hour.slice(0, 1), t0), null)
  assert.equal(duration(90 * 60_000), '1h 30m')
  assert.equal(duration(3 * 86_400_000), '3d')
})

test('recommendations: limit pace first, then the biggest wins, at most 3', () => {
  const now = Date.parse('2026-12-13T12:00:00Z')
  let s = emptyInsights()
  s = addLimitSample(s, 'five_hour', 40, now - 60 * 60_000)
  s = addLimitSample(s, 'five_hour', 70, now)
  for (let i = 0; i < 8; i++) s = addStep(s, 'claude-opus-5-5', U(10, 100, 1000, 9000), 0.5, false)
  s = addTool(s, 'Read', 200_000)
  const tips = recommend({
    s, now, agentsOn: false, contextPct: 72, contextTokens: 210_000, fmtMoney: money, fmtTokens: tokens,
    limits: [{ kind: 'five_hour', percentUsed: 70, resetsAt: '2026-12-13T15:00:00Z' }],
  })
  assert.equal(tips.length, 3)
  assert.equal(tips[0].level, 'warn')
  assert.match(tips[0].text, /5-hour limit runs out in ~1h, before it resets in 3h/)
  assert.match(tips[1].text, /^Opus made 100% of the spend/)
  assert.match(tips[2].text, /Context is 72% full/)
  assert.deepEqual(recommend({ s: emptyInsights(), now, agentsOn: false, limits: [], fmtMoney: money, fmtTokens: tokens }), [])
})

test('model ledger by day', () => {
  let l = bookModels({ days: {} }, '2026-12-12', { 'Opus 5.5': 2, 'Haiku 5.5': 0 })
  l = bookModels(l, '2026-12-13', { 'Opus 5.5': 1, 'Sonnet 5.5': 3 })
  assert.deepEqual(modelTotals(l, '2026-12-12').map(r => r.usd), [3, 3])
  assert.deepEqual(modelTotals(l, '2026-12-13').map(r => r.model), ['Sonnet 5.5', 'Opus 5.5'])
})

test('sanitize survives garbage and old shapes', () => {
  assert.deepEqual(sanitizeInsights(null), emptyInsights())
  const s = sanitizeInsights({ models: { X: { usd: 'a', steps: 2 } }, prompts: [{ text: 'hi', usd: 1, steps: 1, tools: 0 }, 5], misses: { a: -1 } })
  assert.equal(s.models.X.usd, 0)
  assert.equal(s.models.X.steps, 2)
  assert.equal(s.prompts.length, 1)
  assert.equal(s.misses.a, 0)
})

test('full report view and text', () => {
  const now = Date.parse('2026-12-13T12:00:00Z')
  let s = startPrompt(emptyInsights(), 'Improve the UI of the spend card')
  s = addStep(s, 'claude-opus-5-5', U(500, 2000, 120_000, 4000), 1.2, false)
  s = addStep(s, 'claude-haiku-5-5', U(300, 400, 0, 6000), 0.02, true)
  s = addTool(s, 'Read', 80_000)
  s = addTool(s, 'mcp__github__search', 20_000)
  const v = usageView({
    sessionUsd: 1.22, used: 2, limit: 8, today: [{ type: 'web', turns: 1, usd: 1.22 }], week: [{ type: 'web', turns: 1, usd: 1.22 }],
    agents: [], testsOn: false, agentsOn: false, insights: s, now, contextPct: 30, contextTokens: 90_000,
    limits: [{ kind: 'five_hour', percentUsed: 42, resetsAt: '2026-12-13T14:10:00Z' }, { kind: 'seven_day', percentUsed: 18 }],
    weekModels: [{ model: 'Opus 5.5', usd: 6 }, { model: 'Haiku 5.5', usd: 2 }],
  })
  assert.deepEqual(v.limits.map(l => [l.label, l.pct, l.note]), [['5-hour', '42%', 'resets in 2h 10m'], ['7-day', '18%', '']])
  assert.deepEqual(v.models.map(m => [m.name, m.usd, m.share]), [['Opus 5.5', '$1.20', '98%'], ['Haiku 5.5', '$0.02', '2%']])
  assert.match(v.models[0].detail, /1 req · in 125k · out 2k · 96% cached/)
  assert.equal(v.split, 'Main chat $1.20 · subagents $0.02 (2%)')
  assert.match(v.cache ?? '', /^9\d% of input read from cache · no misses$/)
  assert.deepEqual(v.tools.map(t => [t.name, t.tokens]), [['Read', '20k'], ['MCP github', '5k']])
  assert.deepEqual(v.prompts, [{ usd: '$1.22', text: '"Improve the UI of the spend card"', detail: '2 req · 2 tool calls' }])
  assert.deepEqual(v.weekModels.map(r => [r.label, r.share]), [['Opus 5.5', '75%'], ['Haiku 5.5', '25%']])
  assert.equal(v.weekTasks, 'Website 100%')
  const text = usageText(v)
  for (const h of ['PLAN LIMITS', 'BY MODEL', 'WHAT FILLED THE CONTEXT', 'COSTLIEST PROMPTS', 'LAST 7 DAYS']) assert.ok(text.includes(h), h)
  assert.ok(!text.includes('```'))
})
