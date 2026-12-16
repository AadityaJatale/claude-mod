import { expect, mock, test } from 'claude-code/testing'

import { checkBrief, isWorthShaping, parseQuestions, wordCount } from './shape'

const LONG = Array.from({ length: 160 }, (_, i) => `word${i}`).join(' ')
const BRIEF = `## Goal\n${Array.from({ length: 40 }, (_, i) => `point${i}`).join(' ')}`
const USAGE = { input_tokens: 1, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const QUESTIONS = '[{"question":"Which database?","options":["Postgres","SQLite"]}]'

test('only prompts of 150 words that are not mostly code are shaped; questions parse', async () => {
  expect(wordCount('  two words ')).toBe(2)
  expect(isWorthShaping(LONG.split(' ').slice(0, 149).join(' '), 150)).toBe(false)
  expect(isWorthShaping(LONG, 150)).toBe(true)
  expect(isWorthShaping(`${'x '.repeat(160)}\n\`\`\`\n${'code();\n'.repeat(400)}\`\`\``, 150)).toBe(false)
  expect(checkBrief(LONG, '')).toBeUndefined()
  expect(checkBrief(LONG, BRIEF)).toBe(BRIEF)
  expect(parseQuestions(QUESTIONS)).toEqual([{ question: 'Which database?', options: ['Postgres', 'SQLite'] }])
  expect(parseQuestions('[]')).toEqual([])
  expect(parseQuestions('not json')).toEqual([])
})

test('auto asks then sends the brief; ask fills the box; off and short prompts pass as typed', async ($, on) => {
  mock.store(on)
  on('command.register', () => ({ value: { command: 'prompt-shaper' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  let calls = 0
  on('model.complete', () => {
    calls += 1
    return { value: { isAnswered: true, text: calls % 2 === 1 ? QUESTIONS : BRIEF, usage: USAGE, model: 'haiku' } }
  })
  ;(on as unknown as (e: string, p: object, h: (_: unknown, e: { questions: { question: string }[] }) => unknown) => void)('tool.call', { tool: 'AskUserQuestion' }, (_, e) => ({
    result: { questions: e.questions, answers: { [e.questions[0]?.question ?? '']: 'Postgres' } },
  }))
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

  await $.command.run({ command: 'prompt-shaper', args: 'ask' } as never)
  const dropped = (await $.prompt.submit({ text: LONG } as never)) as { drop?: string }
  expect(dropped.drop).toContain('prompt box')
  expect(filled).toBe(BRIEF)

  await $.command.run({ command: 'prompt-shaper', args: 'undo' } as never)
  expect(filled).toBe(LONG)

  await $.command.run({ command: 'prompt-shaper', args: 'off' } as never)
  expect((await $.prompt.submit({ text: LONG } as never)).text).toBe(LONG)
})
