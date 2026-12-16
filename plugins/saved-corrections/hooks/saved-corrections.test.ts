import { expect, mock, test } from 'claude-code/testing'

import { addRule, looksLikeCorrection, ruleFrom, sectionText } from './rules'

test('corrections are spotted and answers are checked', async () => {
  expect(looksLikeCorrection("No, don't use npm here, use pnpm")).toBe(true)
  expect(looksLikeCorrection('From now on write tests first')).toBe(true)
  expect(looksLikeCorrection('add a login page')).toBe(false)
  expect(looksLikeCorrection('/corrections list')).toBe(false)
  expect(ruleFrom('NONE', [])).toBeUndefined()
  expect(ruleFrom('- "Use pnpm, not npm."', [])).toBe('Use pnpm, not npm.')
  expect(ruleFrom('use PNPM, not npm', ['Use pnpm, not npm.'])).toBeUndefined()
  expect(addRule(['a'], 'a')).toEqual(['a'])
  expect(sectionText([])).toBeUndefined()
  expect(sectionText(['Use pnpm'])).toContain('- Use pnpm')
})

test('a correction becomes a rule in the system prompt; the command edits the list', async ($, on) => {
  mock.store(on)
  const clock = mock.clock(on)
  on('command.register', () => ({ value: { command: 'corrections' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => ({
    value: {
      isAnswered: true,
      text: 'Use pnpm, not npm.',
      model: 'haiku',
      usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    },
  }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('prompt.compose', () => ({ sections: [{ id: 'base', text: 'You are helpful.', scope: 'shared' as const }] }))
  on('ui.toast', () => ({ value: undefined }))
  on('session.waitUntil', () => ({ value: undefined }))
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  await $.prompt.submit({ text: "No, don't use npm, use pnpm", wait: true, origin: undefined } as never)
  // the rule is learnt in the background; give it a moment
  const listedNow = async () => (await $.command.run({ command: 'corrections', args: '' } as never)).text ?? ''
  for (let i = 0; i < 50 && !(await listedNow()).includes('pnpm'); i++) {
    await clock.advance(10)
  }
  const listed = await $.command.run({ command: 'corrections', args: '' } as never)
  expect(listed.text).toContain('1. Use pnpm, not npm.')

  const composed = await $.prompt.compose({
    model: 'claude-test',
    promptModel: 'claude-test',
    surfaces: ['terminal'],
    tools: [],
    outputStyle: null,
    traits: [],
  })
  expect(composed.sections.at(-1)?.text).toContain('- Use pnpm, not npm.')

  await $.command.run({ command: 'corrections', args: 'add Keep replies short' } as never)
  await $.command.run({ command: 'corrections', args: 'remove 1' } as never)
  const after = await $.command.run({ command: 'corrections', args: '' } as never)
  expect(after.text).toContain('1. Keep replies short')
  expect(after.text).not.toContain('pnpm')
})
