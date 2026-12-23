import { expect, mock, test } from 'claude-code/testing'

import { advanceOnStep, advanceOnTool, apply, cells, fmtElapsed, shortTitle, startPrompt, stats } from './bars'
import type { Bar } from './bars'

test('a bar is created, moved on and finished', async () => {
  const made = apply([], { id: 'b', title: 'Build', steps: ['Plan', 'Code', 'Test'] })
  if ('error' in made) throw new Error(made.error)
  expect(made.bar.steps.map(s => s.status)).toEqual(['active', 'pending', 'pending'])

  const moved = apply(made.bars, { id: 'b', next: true })
  if ('error' in moved) throw new Error(moved.error)
  expect(moved.bar.steps.map(s => s.status)).toEqual(['done', 'active', 'pending'])

  const failed = apply(moved.bars, { id: 'b', failed: 'Code', note: 'type error' })
  if ('error' in failed) throw new Error(failed.error)
  expect(failed.bar.state).toBe('error')

  const finished = apply(moved.bars, { id: 'b', state: 'done' })
  if ('error' in finished) throw new Error(finished.error)
  expect(finished.bar.steps.every(s => s.status === 'done')).toBe(true)

  expect(apply([], { id: 'x', next: true })).toEqual({ error: 'No bar "x" yet: create it with title and steps.' })
  expect('error' in apply(made.bars as Bar[], { id: 'b', active: 'Nope' })).toBe(true)
})

const BAND = { plugin: 'progress-bars', component: 'AbovePrompt', props: {} } as const

test('a prompt opens a bar at once, follows the steps, and stays after the answer', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on)
  on('command.register', () => ({ value: { command: 'progress-bars' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__progress-bars__progress' } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('prompt.submit', (_, e) => ({ text: e.text }) as never)
  on('turn.complete', () => ({ text: '' }) as never)
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.prompt.submit({ text: 'fix the login bug', origin: { kind: 'composer' } } as never)
  await $.tool.call({ tool: 'mcp__progress-bars__progress', id: 'b', title: 'Build', steps: ['Plan', 'Code'] } as never)
  const moved = await $.tool.call({ tool: 'mcp__progress-bars__progress', id: 'b', next: true } as never)
  expect(JSON.stringify(moved)).toContain('b: 1/2, running')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    expect(await ui.find({ type: 'Text', text: /fix the login bug/ })).toBeDefined()
    expect(await ui.find({ type: "Text", text: /2\/2 · Code/ })).toBeUndefined()
    await ui.unmount()
  }

  await clock.advance(2000)
  await $.turn.complete({ answer: 'ok', reason: 'answer' } as never)
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
  expect(await ui.find({ type: 'Text', text: /fix the login bug/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /100%/ })).toBeDefined()
  expect(await ui.find({ type: 'Text', text: /2s/ })).toBeDefined()
  await ui.unmount()

  const off = await $.command.run({ command: 'progress-bars', args: 'off' } as never)
  expect(off.text).toBe('Progress bars are off.')
  const gone = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
  expect(await gone.find({ type: 'Text', text: /fix the login bug/ })).toBeUndefined()
  await gone.unmount()
})

test('a prompt bar moves through sent, thinking, working and replying', async () => {
  const one = startPrompt([], 'p', 'hello there', 0, 5, false)
  expect(cells(one[0]!)).toEqual(['done', 'active', 'pending', 'pending'])
  const tool = advanceOnTool(one)
  expect(cells(tool[0]!)).toEqual(['done', 'done', 'active', 'pending'])
  const replying = advanceOnStep(tool)
  expect(cells(replying[0]!)).toEqual(['done', 'done', 'done', 'active'])
})

test('a bar stays one short line in a narrow window', () => {
  expect(shortTitle('What I want is to use the Claude other models with the different effort level')).toBe('What I want is to use the C…')
  expect(shortTitle('Short one')).toBe('Short one')
  expect(fmtElapsed(223_000)).toBe('3m43s')
  expect(fmtElapsed(37_000)).toBe('37s')
  expect(stats('100%', '3m43s', 2_500_000)).toBe('100% 3m43s 2.5M')
  expect(stats('', '5s', undefined)).toBe('5s')
})
