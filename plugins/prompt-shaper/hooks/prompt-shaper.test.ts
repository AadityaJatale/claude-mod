import { expect, mock, test } from 'claude-code/testing'

import { checkBrief, isWorthShaping, wordCount } from './shape'

const LONG = Array.from({ length: 130 }, (_, i) => `word${i}`).join(' ')
const BRIEF = `## Goal\n${Array.from({ length: 40 }, (_, i) => `point${i}`).join(' ')}`

test('only long prompts that are not mostly code are shaped', async () => {
  expect(wordCount('  two words ')).toBe(2)
  expect(isWorthShaping('short one', 120)).toBe(false)
  expect(isWorthShaping(LONG, 120)).toBe(true)
  expect(isWorthShaping(`${'x '.repeat(130)}\n\`\`\`\n${'code();\n'.repeat(400)}\`\`\``, 120)).toBe(false)
  expect(checkBrief(LONG, '')).toBeUndefined()
  expect(checkBrief(LONG, BRIEF)).toBe(BRIEF)
})

test('auto sends the brief; off and short prompts pass as typed; undo refills the box', async ($, on) => {
  mock.store(on)
  on('command.register', () => ({ value: { command: 'prompt-shaper' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('model.complete', () => ({ value: { isAnswered: true, text: BRIEF, usage: { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }, model: 'haiku' } }))
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('ui.toast', () => ({ value: undefined }))
  let filled = ''
  on('prompt.fill', (_, e) => {
    filled = e.text
    return { isFilled: true, text: e.text, cursor: e.text.length }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  expect((await $.prompt.submit({ text: 'fix the bug' } as never)).text).toBe('fix the bug')
  expect((await $.prompt.submit({ text: LONG } as never)).text).toBe(BRIEF)

  await $.command.run({ command: 'prompt-shaper', args: 'undo' } as never)
  expect(filled).toBe(LONG)

  await $.command.run({ command: 'prompt-shaper', args: 'off' } as never)
  expect((await $.prompt.submit({ text: LONG } as never)).text).toBe(LONG)
})
