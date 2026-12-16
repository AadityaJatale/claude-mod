import { expect, mock, test } from 'claude-code/testing'

import { apply } from './bars'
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

test('the tool draws a bar above the prompt; off hides it', async ($, on) => {
  mock.store(on)
  on('command.register', () => ({ value: { command: 'progress-bars' } }))
  on('tool.register', () => ({ value: { tool: 'mcp__progress-bars__progress' } }) as never)
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.tool.call({ tool: 'mcp__progress-bars__progress', id: 'b', title: 'Build', steps: ['Plan', 'Code'] } as never)
  const moved = await $.tool.call({ tool: 'mcp__progress-bars__progress', id: 'b', next: true } as never)
  expect(JSON.stringify(moved)).toContain('b: 1/2, running')

  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface } as never)
    expect((await ui.find({ type: 'Text', text: /Build · Code/ }))?.text).toContain('1 of 2')
    await ui.unmount()
  }

  const off = await $.command.run({ command: 'progress-bars', args: 'off' } as never)
  expect(off.text).toBe('Progress bars are off.')
  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' } as never)
  expect(await ui.find({ type: 'Text', text: /Build/ })).toBeUndefined()
  await ui.unmount()
})
