import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import { apply, doneCount, GUIDE, INPUT_SCHEMA, labelOf, summary } from './bars'
import type { Bar, Change, Helper } from './bars'

// Progress Bars: Claude tracks multi-step work with a tool, and the person sees the bars above the prompt,
// with a line for each helper agent running. /progress-bars turns them on or off and clears them.

const COMMAND = 'progress-bars'
const TOOL = 'progress'
const OFF_KEY = 'off'
const AGENT_TOOLS = new Set(['Agent', 'Task'])

const bars = atom({ plugin: 'progress-bars', key: 'bars' } as const, [] as Bar[])
const helpers = atom({ plugin: 'progress-bars', key: 'helpers' } as const, [] as Helper[])

async function isOff($: EngineInterface): Promise<boolean> {
  return (await $.store.get(OFF_KEY)) === true
}

async function runTool($: EngineInterface, input: Change): Promise<string> {
  if (await isOff($)) return 'Progress bars are off; carry on without them.'
  const now = await read($, bars)
  const out = apply(now, input)
  if ('error' in out) return out.error
  await update($, bars, () => out.bars)
  return summary(out.bar)
}

async function runCommand($: EngineInterface, args: string): Promise<string> {
  const word = args.trim().toLowerCase()
  if (word === 'on' || word === 'off') {
    await $.store.set(OFF_KEY, word === 'off')
    if (word === 'off') await update($, bars, () => [])
    return `Progress bars are ${word}.`
  }
  if (word === 'clear') {
    await update($, bars, () => [])
    return 'Progress bars cleared.'
  }
  const list = await read($, bars)
  const head = `Progress bars are ${(await isOff($)) ? 'off' : 'on'}.`
  return list.length ? [head, ...list.map(summary)].join('\n') : `${head} No bars right now.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Progress bars above the prompt: on, off, clear, or no argument for the status',
      argumentHint: '[on | off | clear]',
      immediate: true,
    })
    await $.tool.register({
      name: TOOL,
      description: 'Shows a live progress bar above the prompt. Create with id, title and steps; update with next, done, active, failed or state.',
      inputSchema: INPUT_SCHEMA,
      isReadOnly: true,
      isConcurrencySafe: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await runCommand($, e.args), isTextDisplayOnly: true }))

  on('tool.run', { tool: 'mcp__progress-bars__progress' }, async ($, e) => ({ result: await runTool($, e as unknown as Change) }))

  on('tool.call', async ($, e, next) => {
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

  on('turn.complete', async ($, e, next) => {
    if (e.agentId === undefined) await update($, bars, list => list.filter(b => b.state !== 'done'))
    return next(e)
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    if (await isOff($)) return result
    return { sections: [...result.sections, { id: 'progress-bars', text: GUIDE, scope: 'session' as const }] }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    const list = await read($, bars)
    const running = await read($, helpers)
    if (e.props.hasSurvey || (!list.length && !running.length)) return next(e)
    const { Box, Progress, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {list.map(bar => (
          <Box key={bar.id} flexDirection="column">
            <Progress
              label={labelOf(bar)}
              value={doneCount(bar)}
              max={Math.max(bar.steps.length, 1)}
              valueText={`${doneCount(bar)} of ${bar.steps.length}`}
              color={bar.state === 'error' ? 'red' : bar.state === 'done' ? 'green' : undefined}
            />
            {bar.note ? <Text dimColor>{bar.note}</Text> : null}
          </Box>
        ))}
        {running.map(h => (
          <Progress key={h.id} label={`helper: ${h.label}`} />
        ))}
      </Box>
    )
  })
}
