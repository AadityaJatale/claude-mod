import { atom, read, update } from "claude-code"
import type { Register } from "claude-code"
import { dangerOf, dangerOfPath } from "./rules/danger.ts"
import { formatOverhead } from "./rules/overhead.ts"
import { dupMessage, Tracker } from "./rules/tracker.ts"
import { CONFIG } from './config.ts'
import { readGuard } from './rules/read-guard.ts'
import { AGENT_SPECS } from './rules/agents.ts'
import { bookTurn, classifyTask, dayOf, formatLedger, LEDGER_KEY, sanitizeLedger, totals, type TaskType } from './rules/ledger.ts'
import { askText, checkSearch, isSearchTool, newBudget, STOP_MESSAGE } from './rules/search-budget.ts'
import { commandFor, runnerFor, summarizeRun, testCandidates } from './rules/targeted-tests.ts'
import { usageText, usageView, type UsageView } from './rules/usage-view.ts'
import { addLimitSample, addMiss, addStep, addTool, bookModels, emptyInsights, endPrompt, isMiss, MODEL_LEDGER_KEY, modelTotals, sanitizeInsights, sanitizeModelLedger, shortModel, startPrompt, type Insights } from './rules/insights.ts'
import { isNoisy, rewritePytest, trimOutput } from './rules/trim.ts'
import { emptyLists, runGuardCommand, sanitize, STORE_KEY, type UserLists } from './rules/user-list.ts'

const tracker = new Tracker()

// ---- Phase 4: ledger, search budget, targeted tests, subagent types, usage pane ----
const TESTS_KEY = 'targeted-tests' // default off
const AGENTS_KEY = 'subagents' // default off
const PANE = 'token-guard-usage'
const usageTick = atom({ plugin: 'token-guard', key: 'usageTick' } as const, 0)
let budget = newBudget()
let turnStart: { usd: number; type: TaskType } | null = null
let agentDisposers: Array<() => Promise<void>> = []
let searchesStopped = 0
// Per-request detail for /token-guard-spend, kept in $.state so a reload keeps it.
const insightsAtom = atom({ plugin: 'token-guard', key: 'insights' } as const, emptyInsights())
let lastCost: number | null = null // the session's cost after the last model request
let pendingModels: Record<string, number> = {} // spend per model since the last booking

async function track($: any, fn: (s: Insights) => Insights): Promise<void> {
  try {
    await update($, insightsAtom, (s: unknown) => fn(sanitizeInsights(s)))
  } catch {}
}

// The size of what a tool handed back to the model, in characters.
function resultChars(r: any): number {
  try {
    if (!r || r.deny) return 0
    if (typeof r.text === 'string') return r.text.length
    const body = r.content ?? r.result
    return typeof body === 'string' ? body.length : JSON.stringify(body ?? '').length
  } catch {
    return 0
  }
}

async function bump($: any): Promise<void> {
  try {
    await update($, usageTick, (n: number) => n + 1)
  } catch {}
}

async function loadLedger($: any) {
  try {
    return sanitizeLedger(await $.store.get(LEDGER_KEY))
  } catch {
    return sanitizeLedger(null)
  }
}

async function costNow($: any): Promise<number> {
  try {
    return (await $.session.usage()).cost?.usd ?? 0
  } catch {
    return 0
  }
}

async function enableAgents($: any): Promise<string> {
  if (agentDisposers.length) return 'already on'
  const names: string[] = []
  for (const spec of AGENT_SPECS) {
    const r = await $.agent.register(spec)
    agentDisposers.push(r.dispose)
    names.push(r.agent)
  }
  return `on: ${names.join(', ')} (usable from the next turn)`
}

async function disableAgents(): Promise<void> {
  const list = agentDisposers
  agentDisposers = []
  for (const d of list) {
    try {
      await d()
    } catch {}
  }
}

// Runs the one test file matching an edited file; null when there is none or it cannot run.
let lastTest = 'none yet' // what the last edit's test lookup did
async function runTargeted($: any, edited: string): Promise<string | null> {
  if ((await $.store.get(TESTS_KEY)) !== true) {
    lastTest = 'off'
    return null
  }
  lastTest = `no test file found for ${edited}`
  let test: string | null = null
  for (const c of testCandidates(edited)) {
    try {
      if ((await $.fs.stat(c)).kind === 'file') {
        test = c
        break
      }
    } catch {}
  }
  if (!test) return null
  let pkg: string | undefined
  if (!/\.py$/i.test(test)) {
    try {
      pkg = await $.fs.read('package.json')
    } catch {}
  }
  const runner = runnerFor(test, pkg)
  if (!runner) {
    lastTest = `no runner for ${test}`
    return null
  }
  lastTest = `running ${test}`
  try {
    const r = await $.process.run(commandFor(runner, test), { timeoutMs: CONFIG.testTimeoutMs })
    const report = summarizeRun(test, r.exitCode, `${r.stdout}\n${r.stderr}`)
    lastTest = report.split('\n')[0] ?? report
    return report
  } catch (err) {
    lastTest = `could not run ${test}: ${String(err).slice(0, 160)}`
    return `[token-guard tests] ${lastTest}`
  }
}

// A call that might wait on the engine gets a deadline, so a command always answers.
function within<T>($: any, p: Promise<T>, ms: number, fallback: T): Promise<T> {
  const late: Promise<T> = $.clock.sleep(ms).then(() => fallback, () => fallback)
  return Promise.race([p.catch(() => fallback), late])
}

async function buildUsageView($: any) {
  const now = await $.clock.now()
  const ledger = await loadLedger($)
  let agents: any[] = []
  try {
    if (agentsSeen && now - agentsSeen.at < 3000) agents = agentsSeen.list
    else {
      agents = await within($, $.agent.list(), 1500, [])
      agentsSeen = { at: now, list: agents }
    }
  } catch {}
  let usage: any = {}
  try {
    usage = await $.session.usage()
  } catch {}
  const sessionUsd = usage.cost?.usd ?? 0
  let insights = emptyInsights()
  try {
    insights = sanitizeInsights(await read($, insightsAtom))
  } catch {}
  let modelLedger = sanitizeModelLedger(null)
  try {
    modelLedger = sanitizeModelLedger(await $.store.get(MODEL_LEDGER_KEY))
  } catch {}
  return usageView({
    insights,
    limits: Array.isArray(usage.rateLimits) ? usage.rateLimits : [],
    now,
    contextPct: usage.context?.percent,
    contextTokens: usage.context?.tokens,
    weekModels: modelTotals(modelLedger, dayOf(now - 6 * 86_400_000)),
    sessionUsd,
    used: budget.used,
    limit: budget.limit,
    today: totals(ledger, dayOf(now)),
    week: totals(ledger, dayOf(now - 6 * 86_400_000)),
    agents,
    testsOn: (await $.store.get(TESTS_KEY)) === true,
    agentsOn: agentDisposers.length > 0,
  })
}

async function searchHook($: any, e: any, next: any) {
  try {
    if (!isSearchTool(e.tool)) return next(e)
    if (checkSearch(budget) === 'ask') {
      const what = String(e.query ?? e.url ?? e.prompt ?? '')
      let answer = `Allow ${CONFIG.searchExtra} more`
      try {
        answer = await $.ui.ask(askText(budget, e.tool, what), { options: [`Allow ${CONFIG.searchExtra} more`, 'Stop searching'], header: 'Search cap' })
      } catch {} // nobody to ask: let it through
      if (answer === 'Stop searching') {
        searchesStopped++
        return { deny: STOP_MESSAGE }
      }
      budget.limit += CONFIG.searchExtra
    }
    budget.used++
    void bump($)
  } catch {}
  return next(e)
}

// Every hook fails open: a throw inside a rule is swallowed and the call goes
// through untouched. Only a deliberate answer (deny / confirm) stops a call.

async function loadLists($: any): Promise<UserLists> {
  try {
    return sanitize(await $.store.get(STORE_KEY))
  } catch {
    return emptyLists()
  }
}

async function confirm($: any, what: string, why: string): Promise<{ deny: string } | null> {
  let answer: string
  tracker.stats.dangerAsked++
  try {
    answer = await $.ui.ask(`token-guard: ${why}. Allow this?\n${what.slice(0, 300)}`, ['Allow once', 'Block'])
  } catch {
    return { deny: `token-guard: ${why}; nobody confirmed it, so it was blocked.` }
  }
  if (answer === 'Allow once') return null
  tracker.stats.dangerBlocked++
  return { deny: `token-guard: blocked (${why}).` }
}

// The untrimmed output goes to the session scratchpad, so anything the trimmer
// hid can still be searched with Grep for about 20 tokens.
async function saveFull($: any, original: string): Promise<string | null> {
  try {
    const dir = (await $.session.info()).scratchpadDir
    if (!dir) return null
    const path = `${dir}/token-guard-logs/bash-${Date.now()}.log`
    await $.fs.write(path, original)
    return path
  } catch {
    return null
  }
}

async function trimResult($: any, ran: any): Promise<any> {
  const r = ran.result
  const result = r && typeof r === "object" ? { ...r } : r
  const out: any = { ...ran, result }
  let changed = false
  let original = ""
  let removed = 0
  if (result && typeof result === "object") {
    for (const k of ["stdout", "stderr", "output"]) {
      if (typeof result[k] === "string") {
        const t = trimOutput(result[k])
        if (t.changed) {
          original += result[k]
          result[k] = t.text
          removed += t.removed
          changed = true
        }
      }
    }
  }
  if (typeof ran.text === "string") {
    const t = trimOutput(ran.text)
    if (t.changed) {
      if (!original) original = ran.text
      out.text = t.text
      removed += t.removed
      changed = true
    }
  }
  if (!changed) return ran
  tracker.stats.trimmedCalls++
  tracker.stats.linesTrimmed += removed
  const path = await saveFull($, original)
  if (path) {
    const note = `[token-guard: ${removed} lines trimmed; full output: ${path}]`
    if (typeof out.text === "string") out.text += (out.text.endsWith("\n") ? "" : "\n") + note + "\n"
    else if (typeof result?.stdout === "string") result.stdout += (result.stdout.endsWith("\n") ? "" : "\n") + note + "\n"
  }
  return out
}

async function shellHook($: any, e: any, next: any) {
  let command: string = e.command
  try {
    const mine = await loadLists($)
    const why = dangerOf(command, mine)
    if (why) {
      const veto = await confirm($, command, why)
      if (veto) return veto
    }
    command = rewritePytest(command)
  } catch {
    command = e.command
  }

  const ran = await next(command === e.command ? e : { ...e, command })
  if (ran.deny !== undefined) return ran
  try {
    return isNoisy(e.command) ? await trimResult($, ran) : ran
  } catch {
    return ran
  }
}

async function pathHook($: any, e: any, next: any) {
  try {
    const path = e.file_path ?? e.notebook_path ?? ''
    const why = dangerOfPath(path, await loadLists($))
    if (why) {
      const veto = await confirm($, path, why)
      if (veto) return veto
    }
  } catch {}
  const ran = await next(e)
  try {
    if (ran.deny === undefined && !ran.isError) {
      tracker.recordEdit(e.file_path ?? e.notebook_path ?? '')
      const report = e.file_path ? await runTargeted($, e.file_path) : null
      // `text` only reports what the model read; `context` is what it reads after the result.
      if (report) return { ...ran, context: [...(ran.context ?? []), report] }
    }
  } catch {}
  return ran
}

// ---- the /token-guard-spend card (chat row and pane share it) ----
const spendViews = new Map<string, UsageView>()
// the pane redraws after every tool call: the agent list (up to 1.5 s to answer) is reused for 3 s
let agentsSeen: { at: number; list: any[] } | null = null
// The row's text comes back with the plugin's name put in front ("token-guard: ")
// and may be respaced as markdown, so compare with all whitespace removed.
const squash = (t: string) => t.replace(/\s+/g, '')
function findSpendView(rowText: string): UsageView | undefined {
  const row = squash(rowText)
  if (!row) return undefined
  let found: UsageView | undefined
  for (const [text, v] of spendViews) if (row.endsWith(squash(text))) found = v // latest wins
  return found
}

function drawUsage(Box: any, Text: any, v: UsageView) {
  const section = (key: string, label: string, aside: string | null, ...rows: any[]) => (
    <Box key={key} flexDirection="column">
      <Box flexDirection="row" columnGap={1}>
        <Text bold>{label}</Text>
        {aside ? <Text dimColor>{aside}</Text> : null}
      </Box>
      {rows}
    </Box>
  )
  const row = (key: string, label: string, ...cells: any[]) => (
    <Box key={key} flexDirection="row" columnGap={2}>
      <Box width={12} flexShrink={0}>
        <Text>{label}</Text>
      </Box>
      {cells}
    </Box>
  )
  const cell = (width: number, child: any) => (
    <Box width={width} flexShrink={0}>
      {child}
    </Box>
  )
  const toggle = (key: string, name: string, isOn: boolean, cmd: string) => (
    <Box key={key} flexDirection="row" columnGap={1}>
      <Text color={isOn ? 'success' : 'inactive'}>{isOn ? '●' : '○'}</Text>
      <Box width={20} flexShrink={0}>
        <Text dimColor={!isOn}>{name}</Text>
      </Box>
      <Text dimColor>{isOn ? 'on' : cmd}</Text>
    </Box>
  )
  const tip = (key: string, level: 'warn' | 'tip', text: string) => (
    <Box key={key} flexDirection="row" columnGap={1}>
      <Text bold color={level === 'warn' ? 'warning' : 'claude'}>
        {level === 'warn' ? '!' : '›'}
      </Text>
      <Text>{text}</Text>
    </Box>
  )
  return (
    <Box flexDirection="column" rowGap={1} borderStyle="round" borderColor="claude" paddingX={2} paddingY={0}>
      <Box flexDirection="row" columnGap={1}>
        <Text bold color="claude">
          {v.session}
        </Text>
        <Text>spent this session</Text>
        <Text dimColor>· estimate</Text>
      </Box>
      {v.limits.length
        ? section(
            'limits',
            'Plan limits',
            null,
            ...v.limits.map(l =>
              row(`limit-${l.label}`, l.label, cell(7, <Text bold color={l.tone}>{l.pct}</Text>), <Text color={l.tone}>{l.bar}</Text>, <Text dimColor>{l.note}</Text>),
            ),
          )
        : null}
      {v.tips.length ? section('tips', 'Do this next', null, ...v.tips.map((t, i) => tip(`tip-${i}`, t.level, t.text))) : null}
      {v.models.length
        ? section(
            'models',
            'By model',
            'this session',
            ...v.models.map(m =>
              row(`model-${m.name}`, m.name, cell(7, <Text bold>{m.usd}</Text>), <Text color="claude">{m.bar}</Text>, <Text>{m.share}</Text>, <Text dimColor>{m.detail}</Text>),
            ),
            ...(v.split ? [<Text key="split" dimColor>{v.split}</Text>] : []),
            ...(v.cache ? [<Text key="cache" dimColor>{`Cache: ${v.cache}`}</Text>] : []),
          )
        : null}
      {v.tools.length
        ? section(
            'tools',
            'What filled the context',
            'tool results, est. tokens',
            ...v.tools.map(t => row(`tool-${t.name}`, t.name, cell(7, <Text bold>{t.tokens}</Text>), <Text color="claude">{t.bar}</Text>, <Text dimColor>{t.detail}</Text>)),
          )
        : null}
      {v.prompts.length
        ? section(
            'prompts',
            'Costliest prompts',
            null,
            ...v.prompts.map((p, i) => (
              <Box key={`prompt-${i}`} flexDirection="row" columnGap={2}>
                {cell(7, <Text bold>{p.usd}</Text>)}
                <Text>{p.text}</Text>
                <Text dimColor>{p.detail}</Text>
              </Box>
            )),
          )
        : null}
      {section(
        'week',
        'Last 7 days',
        `${v.weekTotal} · ${v.today.toLowerCase()}`,
        ...(v.weekModels.length
          ? v.weekModels.map(r => row(`wm-${r.label}`, r.label, cell(7, <Text bold>{r.usd}</Text>), <Text color="claude">{r.bar}</Text>, <Text dimColor>{r.share}</Text>))
          : []),
        ...(v.weekTasks ? [<Text key="tasks" dimColor>{`By task: ${v.weekTasks}`}</Text>] : [<Text key="none" dimColor>Nothing yet.</Text>]),
      )}
      {section(
        'now',
        'This prompt',
        null,
        row('search', 'Searches', cell(7, <Text bold>{v.searches.text.replace(' of ', '/')}</Text>), <Text color={v.searches.tone}>{v.searches.bar}</Text>),
        ...v.helpers.map((a, i) =>
          row(`helper-${i}`, a.name, cell(7, <Text>{a.model}</Text>), <Text color={a.working ? 'success' : 'inactive'}>{a.working ? '● working' : '○ done'}</Text>, <Text dimColor>{a.tokens}</Text>),
        ),
      )}
      <Box flexDirection="column">
        {toggle('tests', 'Tests after edits', v.testsOn, '/token-guard tests on')}
        {toggle('agents', 'Cheap helper agents', v.agentsOn, '/token-guard agents on')}
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    try {
      await $.command.register({
        name: 'token-guard',
        description: 'token-guard: choose which files the AI may not read and which commands ask first',
        argumentHint: 'block|danger|protect <entry> | remove <kind> <entry> | list',
      })
      await $.command.register({ name: 'token-guard-overhead', description: 'token-guard: fixed token cost of CLAUDE.md, memory, MCP servers and skills' })
      await $.command.register({ name: 'token-guard-spend', description: 'token-guard: spend by model and tool, plan-limit pace, cache misses, costliest prompts, what to change' })
      $.clock.every(20_000, () => {
        void bump($)
      })
    } catch {}
    // The rest runs in the background with deadlines, so a slow call cannot hold
    // up the session's start.
    void (async () => {
      if ((await within($, $.store.get(AGENTS_KEY), 2000, false)) === true) await within($, enableAgents($), 5000, '')
    })().catch(() => {})
    return next(e)
  })

  on('command.run', { command: 'token-guard' }, async ($, e) => {
    try {
      const sw = /^\s*(tests|agents)(?:\s+(on|off))?\s*$/i.exec(e.args ?? '')
      if (sw) {
        const which = (sw[1] ?? '').toLowerCase()
        const key = which === 'tests' ? TESTS_KEY : AGENTS_KEY
        if (!sw[2]) {
          const isOn = (await $.store.get(key)) === true
          return { text: `token-guard: ${which} ${isOn ? 'on' : 'off'}.`, isTextDisplayOnly: true }
        }
        const turnOn = sw[2].toLowerCase() === 'on'
        await $.store.set(key, turnOn)
        if (which === 'agents') {
          if (turnOn) return { text: `token-guard: subagent types ${await enableAgents($)}.`, isTextDisplayOnly: true }
          await disableAgents()
        }
        return { text: `token-guard: ${which === 'tests' ? 'targeted tests' : 'subagent types'} ${turnOn ? 'on' : 'off'}.`, isTextDisplayOnly: true }
      }
      const { text, lists } = runGuardCommand(e.args, await loadLists($))
      await $.store.set(STORE_KEY, lists)
      return { text, isTextDisplayOnly: true }
    } catch (err) {
      return { text: `token-guard: could not update your lists (${String(err).slice(0, 120)}).`, isTextDisplayOnly: true }
    }
  })

  on("command.run", { command: "token-guard-overhead" }, async ($, e) => {
    try {
      const bd = (await $.session.usage({ breakdown: 'summary' })).context?.breakdown
      if (!bd) return { text: 'token-guard: no context breakdown yet; send a prompt first.', isTextDisplayOnly: true }
      const byServer = new Map<string, number>()
      for (const t of bd.mcpTools ?? []) byServer.set(t.serverName, (byServer.get(t.serverName) ?? 0) + t.tokens)
      const text = formatOverhead({
        categories: (bd.categories ?? []).map((c: any) => ({ name: c.name, tokens: c.tokens })),
        memory: (bd.memoryFiles ?? []).map((m: any) => ({ path: m.path, tokens: m.tokens })),
        mcp: [...byServer].map(([server, tokens]) => ({ server, tokens })),
        skillsTokens: bd.skills?.tokens,
        skillsCount: bd.skills?.includedSkills,
        agentsTokens: (bd.agents ?? []).reduce((a: number, x: any) => a + x.tokens, 0),
        showPaths: bd.isPersistedOffBox === false,
      })
      return { text, isTextDisplayOnly: true }
    } catch (err) {
      return { text: `token-guard: could not read the context breakdown (${String(err).slice(0, 120)}).`, isTextDisplayOnly: true }
    }
  })

  on('prompt.submit', async ($, e, next) => {
    try {
      tracker.prompts++
      tracker.turn = tracker.prompts
      // No model, new-session or vague-prompt suggestions here: effortless, chat-handoff and prompt-shaper own those.
      if (!e.command && !e.isMeta) {
        budget = newBudget()
        turnStart = { usd: await costNow($), type: classifyTask(String(e.text ?? '')) }
        await track($, s => startPrompt(s, String(e.text ?? '')))
      }
    } catch {}
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    try {
      // The main conversation's turn only; a subagent's turn.complete carries agentId.
      if (!(e as any).agentId && turnStart) {
        const start = turnStart
        turnStart = null
        const spent = (await costNow($)) - start.usd
        const now = await $.clock.now()
        await $.store.set(LEDGER_KEY, bookTurn(await loadLedger($), dayOf(now), start.type, spent))
        await track($, endPrompt)
        const spend = pendingModels
        pendingModels = {}
        if (Object.keys(spend).length) await $.store.set(MODEL_LEDGER_KEY, bookModels(sanitizeModelLedger(await $.store.get(MODEL_LEDGER_KEY)), dayOf(now), spend))
        await bump($)
      }
    } catch {}
    return next(e)
  })

  on('command.run', { command: 'token-guard-spend' }, async ($, e) => {
    // Answers in the chat, drawn as a card by the CommandOutput hook below. Not
    // $.ui.open: with no free pane seat it waits undrawn and the command never answers.
    // Every command.run hook here takes ($, e): with only ($) the engine never ran them.
    try {
      const v = await buildUsageView($)
      const text = usageText(v)
      spendViews.set(text, v)
      if (spendViews.size > 20) spendViews.delete(spendViews.keys().next().value as string)
      return { text, isTextDisplayOnly: true }
    } catch (err) {
      return { text: `token-guard: could not read usage (${String(err).slice(0, 120)}).`, isTextDisplayOnly: true }
    }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    try {
      await read($, usageTick) // redraw on every bump
      const { Box, Text } = $.ui.resolve(e)
      return drawUsage(Box, Text, await buildUsageView($))
    } catch {
      return next(e)
    }
  })

  // /token-guard-spend's chat row drawn as a card. The row keeps its plain text for the model;
  // a row from before a reload (its view no longer held) draws as that text.
  on('ui.render', { component: 'CommandOutput', props: { command: 'token-guard-spend' } }, async ($, e, next) => {
    try {
      const v = findSpendView(String((e.props as any)?.text ?? ''))
      if (!v) return next(e)
      const { Box, Text } = $.ui.resolve(e)
      return drawUsage(Box, Text, v)
    } catch {
      return next(e)
    }
  })

  // One unmatched tool.call hook (the engine allows one): the search budget first (any tool, filtered inside:
  // WebSearch, WebFetch, MCP search/fetch tools), then how big each tool result was, by tool.
  on('tool.call', async ($, e, next) => {
    const r = await searchHook($, e, next)
    try {
      const chars = resultChars(r)
      if (chars > 0) await track($, s => addTool(s, String((e as any).tool), chars))
    } catch {}
    return r
  })

  // Each model request: its model, tokens and cost (the session's /cost estimate
  // before and after), cache misses on the main chat, and the plan-limit readings.
  on('turn.step', async function* ($, e, next) {
    let before = lastCost
    if (before === null) before = await costNow($)
    const r: any = yield* next(e)
    try {
      const u = r?.usage
      if (u) {
        const usage: any = await $.session.usage()
        const after = usage.cost?.usd ?? before
        const usd = Math.max(0, after - (lastCost ?? before))
        lastCost = after
        const model = String(u.model ?? (e as any).model ?? 'unknown')
        const isHelper = Boolean((e as any).agentId)
        const name = shortModel(model)
        pendingModels[name] = (pendingModels[name] ?? 0) + usd
        const now = await $.clock.now()
        const miss = !isHelper && isMiss(u) // the session's first request always writes: skipped below
        const causes: string[] = usage.promptCache?.lastMissCauses ?? []
        await track($, s => {
          let n = addStep(s, model, u, usd, isHelper)
          if (miss && Object.keys(s.models).length > 0) n = addMiss(n, causes)
          for (const l of usage.rateLimits ?? []) if (Number.isFinite(l?.percentUsed)) n = addLimitSample(n, String(l.kind), l.percentUsed, now)
          return n
        })
      }
    } catch {}
    return r
  })

  // After a compaction, /clear or a rewind the earlier reads are gone from context.
  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    try {
      if (!(r as any).skip) tracker.forgetContext()
    } catch {}
    return r
  })
  on('session.load', async ($, e, next) => {
    const r = await next(e)
    try {
      if (!(r as any).skip) tracker.forgetContext()
    } catch {}
    return r
  })

  // No banner above the prompt: effortless draws the context gauge.

  on('tool.call', { tool: 'Read' }, async ($, e, next) => {
    let st: { mtimeMs: number; size: number } | null = null
    try {
      const block = readGuard(e.file_path, { pages: e.pages }, (await loadLists($)).block)
      if (block) {
        tracker.stats.readsBlocked++
        return { deny: block }
      }
      try {
        const s = await $.fs.stat(e.file_path)
        if (s.kind === 'file') st = { mtimeMs: s.mtimeMs, size: s.size }
      } catch {}
      if (st) {
        const d = tracker.checkDuplicate(e.file_path, st.mtimeMs, st.size, e.offset, e.limit)
        if (d.isDup) {
          tracker.stats.dupBlocked++
          return { deny: dupMessage(e.file_path, d.turn) }
        }
      }
    } catch {}
    const ran = await next(e)
    try {
      if (st && ran.deny === undefined && !ran.isError) tracker.recordRead(e.file_path, st.mtimeMs, st.size, e.offset, e.limit)
    } catch {}
    return ran
  })

  on('tool.call', { tool: 'Bash' }, shellHook)
  on('tool.call', { tool: 'PowerShell' }, shellHook)
  on('tool.call', { tool: 'Write' }, pathHook)
  on('tool.call', { tool: 'Edit' }, pathHook)
  on('tool.call', { tool: 'NotebookEdit' }, pathHook)
}

