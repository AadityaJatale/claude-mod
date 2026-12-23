import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import {
  addTokens,
  advanceOnStep,
  advanceOnTool,
  apply,
  cells,
  BARS_CEILING,
  DEFAULT_KEEP,
  finishPrompts,
  fmtElapsed,
  foldTask,
  fraction,
  GUIDE,
  INPUT_SCHEMA,
  mark,
  shortTitle,
  pad,
  fmtTokens,
  startPrompt,
  summary,
} from './bars'
import type { Bar, Change, Helper } from './bars'

// Progress Bars. Two kinds of bar sit above the prompt:
//  - a prompt bar, opened the moment you send a prompt. It counts time and tokens, follows the steps Claude reports
//    with the progress tool, and stays after the answer so you can see how long it took and what it cost;
//  - a task bar from the tool, when no prompt is running.
// /progress-bars switches them on or off and sets how many stay; the ✕ on a bar closes it.

const COMMAND = 'progress-bars'
const TOOL = 'progress'
const OFF_KEY = 'off'
const MAX_KEY = 'max'
const AUTOCLOSE_KEY = 'autoclose'
const AGENTS_KEY = 'agents'
const AGENT_TOOLS = new Set(['Agent', 'Task'])
const PERSON_ORIGINS = new Set(['composer', 'bridge', 'sdk', 'slack-ping'])
const DONE = '#22c55e'
const ACTIVE = '#f59e0b'
const FAILED = '#ef4444'
const TICK_MS = 1000

const bars = atom({ plugin: 'progress-bars', key: 'bars' } as const, [] as Bar[])
const helpers = atom({ plugin: 'progress-bars', key: 'helpers' } as const, [] as Helper[])

let promptCount = 0

async function isOff($: EngineInterface): Promise<boolean> {
  return (await $.store.get(OFF_KEY)) === true
}

async function keepCount($: EngineInterface): Promise<number> {
  const v = await $.store.get(MAX_KEY)
  return typeof v === 'number' && v >= 1 && v <= BARS_CEILING ? Math.floor(v) : DEFAULT_KEEP
}

const flag = async ($: EngineInterface, key: string, fallback: boolean): Promise<boolean> => {
  const v = await $.store.get(key)
  return typeof v === 'boolean' ? v : fallback
}

// the bar draws on every tick: it reads the agents switch from here, kept in step with the store
let showAgents: boolean | undefined
async function agentsShown($: EngineInterface): Promise<boolean> {
  if (showAgents === undefined) showAgents = await flag($, AGENTS_KEY, true)
  return showAgents
}

async function runTool($: EngineInterface, input: Change): Promise<string> {
  if (await isOff($)) return 'Progress bars are off; carry on without them.'
  const now = await read($, bars)
  const out = foldTask(now, input) ?? apply(now, input)
  if ('error' in out) return out.error
  await update($, bars, () => out.bars)
  return summary(out.bar)
}

async function runCommand($: EngineInterface, args: string): Promise<string> {
  const [word = '', value = ''] = args.trim().toLowerCase().split(/\s+/)
  if (word === 'on' || word === 'off') {
    await $.store.set(OFF_KEY, word === 'off')
    if (word === 'off') await update($, bars, () => [])
    return `Progress bars are ${word}.`
  }
  if (word === 'clear') {
    await update($, bars, () => [])
    return 'Progress bars cleared.'
  }
  if (word === 'max') {
    const n = Number(value)
    if (!Number.isInteger(n) || n < 1 || n > BARS_CEILING) return `Say how many bars stay, 1 to ${BARS_CEILING}: /progress-bars max 5 (now ${await keepCount($)}).`
    await $.store.set(MAX_KEY, n)
    return `Up to ${n} bars stay above the prompt.`
  }
  if (word === 'autoclose' || word === 'agents') {
    const key = word === 'agents' ? AGENTS_KEY : AUTOCLOSE_KEY
    const now = value === 'on' ? true : value === 'off' ? false : !(await flag($, key, word === 'agents'))
    await $.store.set(key, now)
    if (key === AGENTS_KEY) showAgents = now
    return word === 'agents'
      ? `Helper agent rows are ${now ? 'shown' : 'hidden'}.`
      : `Finished bars ${now ? 'leave when you send the next prompt' : 'stay until you close them'}.`
  }
  const list = await read($, bars)
  const head = `Progress bars are ${(await isOff($)) ? 'off' : 'on'}; up to ${await keepCount($)} stay.`
  return list.length ? [head, ...list.map(summary)].join('\n') : `${head} No bars right now.`
}

async function countTokens($: EngineInterface, answer: unknown): Promise<void> {
  try {
    const a = answer as { usage?: Record<string, unknown>; message?: { usage?: Record<string, unknown> } } | undefined
    const u = a?.usage ?? a?.message?.usage
    if (!u) return
    const n = (k: string, alt: string) => Number(u[k] ?? u[alt]) || 0
    // everything the model read or wrote on this request, cached or not
    const used =
      n('input_tokens', 'inputTokens') +
      n('output_tokens', 'outputTokens') +
      n('cache_creation_input_tokens', 'cacheCreationInputTokens') +
      n('cache_read_input_tokens', 'cacheReadInputTokens')
    if (used > 0) {
      await update($, bars, list => addTokens(list, used))
      $.ui.invalidate('ui.render')
    }
  } catch {
    // a figure on a bar, nothing more
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Progress bars above the prompt: on, off, clear, max <n>, autoclose, agents; no argument shows the status',
      argumentHint: '[on | off | clear | max <n> | autoclose | agents]',
      immediate: true,
    })
    await $.tool.register({
      name: TOOL,
      description: 'Shows a live progress bar above the prompt. Create with id, title and steps; update with next, done, active, failed or state.',
      inputSchema: INPUT_SCHEMA,
      isReadOnly: true,
      isConcurrencySafe: true,
    })
    // the clock on a running bar ticks once a second
    $.clock.every(TICK_MS, () => {
      void read($, bars)
        .then(list => {
          if (list.some(b => b.state === 'running')) $.ui.invalidate('ui.render')
        })
        .catch(() => undefined)
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await runCommand($, e.args), isTextDisplayOnly: true }))

  on('tool.run', { tool: 'mcp__progress-bars__progress' }, async ($, e) => ({ result: await runTool($, e as unknown as Change) }))

  // The bar opens the moment a prompt is sent, before anything is answered.
  on('prompt.submit', async ($, e, next) => {
    try {
      const typed = (e.text ?? '').trim()
      if (typed && !typed.startsWith('/') && PERSON_ORIGINS.has(e.origin.kind) && !(await isOff($))) {
        const now = await $.clock.now()
        const keep = await keepCount($)
        const autoclose = await flag($, AUTOCLOSE_KEY, false)
        promptCount += 1
        await update($, bars, list => startPrompt(list, `prompt:${now}:${promptCount}`, typed, now, keep, autoclose))
      }
    } catch {
      // the bar is a view; never hold the prompt back for it
    }
    return next(e)
  })

  on('tool.call', async ($, e, next) => {
    if (e.agentId === undefined && e.tool !== 'mcp__progress-bars__progress') await update($, bars, list => advanceOnTool(list)).catch(() => undefined)
    if (!AGENT_TOOLS.has(String(e.tool)) || e.agentId !== undefined) return next(e)
    const id = String(e.tool_use_id ?? Math.random())
    const label = String((e as { description?: unknown }).description ?? 'helper agent').slice(0, 80)
    await update($, helpers, list => [...list, { id, label }])
    try {
      return await next(e)
    } finally {
      await update($, helpers, list => list.filter(h => h.id !== id))
    }
  }).catch(($, e, next) => next(e))

  // Every model request adds its tokens to the prompt bars that are running.
  on('turn.step', async function* ($, e, next) {
    await update($, bars, list => advanceOnStep(list)).catch(() => undefined)
    const answer = yield* next(e)
    await countTokens($, answer)
    return answer
  })

  // The prompt bar finishes with the turn, and stays.
  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) {
      const now = await $.clock.now()
      await update($, bars, list => finishPrompts(list, now, e.reason === 'answer'))
    }
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    if (await isOff($)) return result
    return { sections: [...result.sections, { id: 'progress-bars', text: GUIDE, scope: 'session' as const }] }
  })

  // ✕ closes one bar.
  on('ui.press', { plugin: 'progress-bars', element: /^pb-x-.+$/ }, async ($, e) => {
    const id = e.element.slice('pb-x-'.length)
    await update($, bars, list => list.filter(b => b.id !== id))
    return { element: e.element }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const list = await read($, bars)
    const running = (await agentsShown($)) ? await read($, helpers) : []
    if (e.props.hasSurvey || (!list.length && !running.length)) return next(e)
    const rest = await next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    const now = await $.clock.now()
    const tick = Math.floor(now / 400)
    return (
      <Box flexDirection="column">
        {rest}
        {list.map(bar => {
          const frac = fraction(bar)
          const tone = bar.state === 'done' ? DONE : bar.state === 'error' ? FAILED : ACTIVE
          const end = bar.endedAt ?? now
          const pct = frac === null ? '' : `${Math.round(frac * 100)}%`
          const time = bar.startedAt === undefined ? '' : fmtElapsed(end - bar.startedAt)
          return (
            <Box key={bar.id} flexDirection="column">
              <Box flexDirection="row" gap={2} alignItems="center" height={1}>
                <Text color={tone} bold>
                  {mark(bar)}
                </Text>
                <Box flexGrow={1} flexShrink={1} minWidth={6}>
                  <Text wrap="truncate-end" bold={bar.state === 'running'}>
                    {shortTitle(bar.title, 300)}
                  </Text>
                </Box>
                <Box flexDirection="row" flexShrink={0}>
                  {cells(bar).map((c, i) => (
                    <Text key={`c-${i}`} color={c === 'done' ? DONE : c === 'active' ? ACTIVE : c === 'failed' ? FAILED : undefined} dimColor={c === 'pending'}>
                      {c === 'pending' ? '▱' : '▰'}
                    </Text>
                  ))}
                </Box>
                {[pad(pct, 4), pad(time, 5), pad(bar.tokens ? fmtTokens(bar.tokens) : '', 5)].map((s, i) => (
                  <Box key={`s-${i}`} flexShrink={0}>
                    <Text color={i === 0 ? tone : undefined} dimColor={i > 0}>{s}</Text>
                  </Box>
                ))}
                <Button key={`pb-x-${bar.id}`} plain dimColor label="✕" onPress={() => undefined} />
              </Box>
              {bar.note ? <Text dimColor wrap="truncate-end">{`  ${bar.note}`}</Text> : null}
            </Box>
          )
        })}
        {running.map(h => (
          <Text key={h.id} dimColor wrap="truncate-end">{`  ◦ ${shortTitle(h.label, 40)}`}</Text>
        ))}
      </Box>
    )
  })
}
