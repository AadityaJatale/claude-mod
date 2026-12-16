import type { EngineInterface, Register } from 'claude-code'

import { checkBrief, DEFAULT_MIN_WORDS, isWorthShaping, parseMode, promptFor, wordCount } from './shape'
import type { Mode } from './shape'

// Prompt Shaper: a long prompt is rewritten into a brief by a small model before the main model reads it.
// auto rewrites, ask offers the choice, off leaves prompts alone. Any failure sends the prompt as typed.

const COMMAND = 'prompt-shaper'
const MODE_KEY = 'mode'
const WORDS_KEY = 'minWords'
const LAST_KEY = 'lastOriginal'

async function modeOf($: EngineInterface): Promise<Mode> {
  return parseMode(String((await $.store.get(MODE_KEY)) ?? '')) ?? 'auto'
}

async function minWordsOf($: EngineInterface): Promise<number> {
  const n = Number(await $.store.get(WORDS_KEY))
  return Number.isFinite(n) && n >= 20 ? n : DEFAULT_MIN_WORDS
}

async function briefOf($: EngineInterface, text: string): Promise<string | undefined> {
  const r = await $.model.complete({
    model: 'haiku',
    prompt: promptFor(text),
    maxTokens: 2000,
    timeoutMs: 30_000,
  })
  return r.isAnswered ? checkBrief(text, r.text) : undefined
}

async function status($: EngineInterface): Promise<string> {
  const mode = await modeOf($)
  const words = await minWordsOf($)
  const how = { auto: 'rewrites', ask: 'offers to rewrite', off: 'leaves alone' }[mode]
  return `Prompt Shaper is ${mode}: it ${how} prompts of ${words} words or more.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Shape long prompts into a brief: auto, ask, off, undo, or words <n>',
      argumentHint: '[auto | ask | off | undo | words <n>]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const [word = '', value = ''] = e.args.trim().toLowerCase().split(/\s+/)
    const mode = parseMode(word)
    if (mode) {
      await $.store.set(MODE_KEY, mode)
      return { text: await status($), isTextDisplayOnly: true }
    }
    if (word === 'words') {
      const n = Number(value)
      if (!Number.isInteger(n) || n < 20) return { text: 'Give a whole number of 20 or more: /prompt-shaper words 150', isTextDisplayOnly: true }
      await $.store.set(WORDS_KEY, n)
      return { text: await status($), isTextDisplayOnly: true }
    }
    if (word === 'undo') {
      const last = await $.store.get(LAST_KEY)
      if (typeof last !== 'string' || !last) return { text: 'No shaped prompt to undo yet.', isTextDisplayOnly: true }
      await $.prompt.fill({ text: last })
      return { text: 'Your last prompt, as you typed it, is back in the prompt box.', isTextDisplayOnly: true }
    }
    return { text: await status($), isTextDisplayOnly: true }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || e.origin) return next(e)
    const mode = await modeOf($)
    if (mode === 'off' || !isWorthShaping(e.text, await minWordsOf($))) return next(e)

    if (mode === 'ask') {
      const pick = await $.ui.ask(`This prompt is ${wordCount(e.text)} words. Shape it into a brief first?`, [
        'Shape it',
        'Send as typed',
      ])
      if (pick !== 'Shape it') return next(e)
    }

    const brief = await briefOf($, e.text)
    if (!brief) return next(e)
    await $.store.set(LAST_KEY, e.text)
    $.ui.toast('Prompt Shaper sent a brief of your prompt. /prompt-shaper undo puts the original back in the box.')
    return next({ ...e, text: brief })
  }).catch(($, e, next) => next(e))
}
