// Run: node --test "tests/*.spec.ts"
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AGENT_SPECS } from '../hooks/rules/agents.ts'
import { bookTurn, classifyTask, dayOf, emptyLedger, formatLedger, sanitizeLedger, totals } from '../hooks/rules/ledger.ts'
import { checkSearch, isSearchTool, newBudget } from '../hooks/rules/search-budget.ts'
import { commandFor, isTestFile, runnerFor, summarizeRun, testCandidates } from '../hooks/rules/targeted-tests.ts'

// ---- ledger ----------------------------------------------------------------
test('classifyTask buckets prompts by keyword', () => {
  const cases: [string, string][] = [
    ['scrape the listings with playwright', 'crawl'],
    ['fix pagination in the spider', 'crawl'],
    ['run tesseract on the scanned invoices', 'ocr'],
    ['extract text from this pdf', 'ocr'],
    ['make the hero component responsive in tailwind', 'web'],
    ['add a next.js route handler for /api/items', 'web'],
    ['research the best python OCR libraries and compare them', 'ocr'], // ocr wins: earlier rule
    ['compare vector databases and list sources', 'research'],
    ['fix the bug in the parser', 'code'],
    ['hello there', 'other'],
  ]
  for (const [text, want] of cases) assert.equal(classifyTask(text), want, text)
})

test('bookTurn adds up, keeps 30 days, ignores bad spend', () => {
  let l = emptyLedger()
  l = bookTurn(l, '2026-12-13', 'crawl', 0.5)
  l = bookTurn(l, '2026-12-13', 'crawl', 0.25)
  l = bookTurn(l, '2026-12-13', 'web', NaN)
  assert.deepEqual(l.days['2026-12-13'].crawl, { turns: 2, usd: 0.75 })
  assert.deepEqual(l.days['2026-12-13'].web, { turns: 1, usd: 0 })
  for (let i = 0; i < 40; i++) l = bookTurn(l, dayOf(Date.UTC(2026, 0, 1) + i * 86_400_000), 'code', 1)
  assert.equal(Object.keys(l.days).length, 30)
})

test('totals and formatLedger', () => {
  let l = emptyLedger()
  l = bookTurn(l, '2026-12-10', 'ocr', 1)
  l = bookTurn(l, '2026-12-13', 'crawl', 2)
  l = bookTurn(l, '2026-12-13', 'web', 0.5)
  assert.deepEqual(totals(l, '2026-12-13').map(r => r.type), ['crawl', 'web'])
  assert.equal(totals(l, '2026-12-07').length, 3)
  const text = formatLedger(l, '2026-12-13', '2026-12-07')
  assert.ok(text.includes('crawl') && text.includes('$2.00') && text.includes('last 7 days'))
  assert.ok(formatLedger(emptyLedger(), '2026-12-13', '2026-12-07').includes('nothing booked yet'))
})

test('sanitizeLedger drops junk from the store', () => {
  assert.deepEqual(sanitizeLedger(null), { days: {} })
  assert.deepEqual(sanitizeLedger({ days: { bad: {}, '2026-12-13': { crawl: { turns: 1, usd: 2 }, nope: 1, web: { turns: 'x' } } } }), {
    days: { '2026-12-13': { crawl: { turns: 1, usd: 2 } } },
  })
})

// ---- search budget -----------------------------------------------------------
test('search tools and budget', () => {
  for (const t of ['WebSearch', 'WebFetch', 'mcp__firecrawl__scrape', 'mcp__brave__web_search', 'mcp__x__fetch_url']) assert.ok(isSearchTool(t), t)
  for (const t of ['Read', 'Grep', 'Bash', 'mcp__supabase__execute_sql']) assert.ok(!isSearchTool(t), t)
  const b = newBudget()
  assert.equal(b.limit, 8)
  b.used = 7
  assert.equal(checkSearch(b), 'go')
  b.used = 8
  assert.equal(checkSearch(b), 'ask')
})

// ---- targeted tests ------------------------------------------------------------
test('testCandidates for Python and TS, Windows paths too', () => {
  assert.deepEqual(testCandidates('F:\\proj\\src\\parser.py').slice(0, 3), ['F:/proj/src/test_parser.py', 'F:/proj/src/tests/test_parser.py', 'F:/proj/tests/test_parser.py'])
  assert.ok(testCandidates('/Users/me/app/lib/price.ts').includes('/Users/me/app/lib/price.test.ts'))
  assert.ok(testCandidates('/Users/me/app/lib/Card.tsx').includes('/Users/me/app/lib/__tests__/Card.test.tsx'))
  assert.deepEqual(testCandidates('tests/test_parser.py'), ['tests/test_parser.py'])
  assert.deepEqual(testCandidates('parser.py')[0], 'test_parser.py')
  assert.deepEqual(testCandidates('README.md'), [])
  assert.ok(isTestFile('a/b.spec.ts') && isTestFile('test_x.py') && !isTestFile('x.py'))
})

test('runner and command choice', () => {
  assert.equal(runnerFor('t/test_a.py'), 'pytest')
  assert.equal(runnerFor('a.test.ts', '{"devDependencies":{"vitest":"^2"}}'), 'vitest')
  assert.equal(runnerFor('a.test.ts', '{"devDependencies":{"jest":"^29"}}'), 'jest')
  assert.equal(runnerFor('a.test.ts', '{}'), 'node')
  assert.equal(runnerFor('a.test.tsx', '{}'), null)
  assert.deepEqual(commandFor('pytest', 'tests/test_a.py').slice(0, 3), ['python', '-m', 'pytest'])
})

test('summarizeRun keeps only failing lines', () => {
  assert.match(summarizeRun('tests/test_a.py', 0, '....\n4 passed in 0.1s\n'), /PASS \(4 passed/)
  const noisy = ['collected 40 items', ...Array.from({ length: 50 }, (_, i) => `tests/test_a.py::t${i} PASSED`), 'tests/test_a.py:12: AssertionError: expected 3, got 4', 'FAILED tests/test_a.py::t9 - assert 3 == 4', '1 failed, 49 passed'].join('\n')
  const s = summarizeRun('tests/test_a.py', 1, noisy)
  assert.ok(s.startsWith('[token-guard tests] test_a.py: FAIL (exit 1)'))
  assert.ok(s.includes('AssertionError') && s.includes('FAILED tests/test_a.py::t9'))
  assert.ok(!s.includes('t3 PASSED'))
  assert.ok(s.split('\n').length <= 17)
})

test('subagent specs are cheap and read-only where it matters', () => {
  const [search, runner] = AGENT_SPECS
  assert.equal(search.model, 'haiku')
  assert.ok(!search.tools.some(t => /Edit|Write|Bash/.test(t)))
  assert.equal(runner.model, 'sonnet')
  assert.ok(!runner.tools.some(t => /Edit|Write/.test(t)))
  for (const s of AGENT_SPECS) assert.match(s.name, /^[a-z-]{1,64}$/)
})

// ---- usage pane view -------------------------------------------------------------
import { bar, money, usageView } from '../hooks/rules/usage-view.ts'

test('usage pane view: plain labels, bars, shares', () => {
  assert.equal(bar(0, 10), '░░░░░░░░░░')
  assert.equal(bar(5, 10), '█████░░░░░')
  assert.equal(bar(0.001, 10), '█░░░░░░░░░') // any spend shows at least one block
  assert.equal(bar(20, 10), '██████████')
  assert.equal(money(0.004), '<$0.01')
  const v = usageView({
    sessionUsd: 1.42, used: 7, limit: 8,
    today: [{ type: 'crawl', turns: 2, usd: 0.4 }],
    week: [{ type: 'crawl', turns: 5, usd: 3 }, { type: 'code', turns: 2, usd: 1 }],
    agents: [{ type: 'token-guard:cheap-search', status: 'running', model: 'claude-haiku-5-5', tokenCount: 12345 }],
    testsOn: false, agentsOn: true,
  })
  assert.equal(v.session, '$1.42')
  assert.deepEqual(v.searches, { bar: '█████████░', text: '7 of 8', tone: 'warning' })
  assert.deepEqual(v.week.map(r => [r.label, r.usd, r.share]), [['Scraping', '$3.00', '75%'], ['Coding', '$1.00', '25%']])
  assert.equal(v.today, 'Today $0.40 over 2 prompts')
  assert.deepEqual(v.helpers, [{ name: 'cheap-search', model: 'Haiku', tokens: '12k tokens', working: true }])
  assert.equal(usageView({ sessionUsd: 0, used: 0, limit: 8, today: [], week: [], agents: [], testsOn: false, agentsOn: false }).today, 'Nothing yet today')
})

import { usageLine } from '../hooks/rules/usage-view.ts'
test('banner usage line', () => {
  assert.equal(usageLine(0, [], 0, 8), '$0.00 this session')
  assert.equal(usageLine(1.42, [{ type: 'crawl', turns: 3, usd: 0.75 }, { type: 'code', turns: 1, usd: 0.25 }], 3, 8), '$1.42 this session · mostly Scraping 75% · 3/8 searches')
})
