import type { EngineInterface, Register } from 'claude-code'

import { checkBrief, isWorthShaping, MIN_WORDS, parseMode, parseQuestions, promptFor, questionPrompt, SKIP, wordCount } from './shape'
import type { Answer, Mode } from './shape'

// Prompt Shaper. A prompt of 150 words or more is looked at before it is sent:
//  1. a small model lists the details that are missing, if any, and you answer them with a tap;
//  2. it writes a clear brief from your prompt and your answers;
//  3. auto sends the brief; ask puts it in the prompt box so you can read, change and send it yourself; off does nothing.
// Any failure sends your prompt as typed. /prompt-shaper undo puts your original back in the box.

const COMMAND = 'prompt-shaper'
const MODE_KEY = 'mode'
const LAST_KEY = 'lastOriginal'
const PLUGIN = 'prompt-shaper'
const MODE_LABEL: Record<Mode, string> = { auto: 'Auto', ask: 'Ask', off: 'Off' }

async function modeOf($: EngineInterface): Promise<Mode> {
  return parseMode(String((await $.store.get(MODE_KEY)) ?? '')) ?? 'auto'
}

async function small($: EngineInterface, prompt: string, maxTokens: number): Promise<string | undefined> {
  const r = await $.model.complete({ model: 'haiku', prompt, maxTokens, timeoutMs: 30_000 })
  return r.isAnswered ? r.text : undefined
}

async function askQuestions($: EngineInterface, text: string): Promise<Answer[]> {
  const reply = await small($, questionPrompt(text), 800)
  const answers: Answer[] = []
  for (const q of reply ? parseQuestions(reply) : []) {
    const pick = await $.ui.ask(q.question, { header: 'Prompt Shaper', options: [...q.options, SKIP] }).catch(() => SKIP)
    if (pick && pick !== SKIP) answers.push({ question: q.question, answer: String(pick) })
  }
  return answers
}

function statusText(mode: Mode): string {
  const how = {
    auto: 'asks what is missing, then sends a clear brief',
    ask: 'asks what is missing, then puts a clear brief in the prompt box for you to send',
    off: 'leaves prompts alone',
  }[mode]
  return `Prompt Shaper is ${mode}: for prompts of ${MIN_WORDS} words or more it ${how}.`
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Prompt Shaper for prompts of 150 words or more: auto, ask or off; undo puts your original back',
      argumentHint: '[auto | ask | off | undo]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const word = e.args.trim().toLowerCase().split(/\s+/)[0] ?? ''
    const mode = parseMode(word)
    if (mode) {
      await $.store.set(MODE_KEY, mode)
      $.ui.invalidate('ui.render')
      return { text: statusText(mode), isTextDisplayOnly: true }
    }
    if (word === 'undo') {
      const last = await $.store.get(LAST_KEY)
      if (typeof last !== 'string' || !last) return { text: 'No shaped prompt to undo yet.', isTextDisplayOnly: true }
      await $.prompt.fill({ text: last })
      return { text: 'Your last prompt, as you typed it, is back in the prompt box.', isTextDisplayOnly: true }
    }
    return { text: statusText(await modeOf($)), isTextDisplayOnly: true }
  })

  on('prompt.submit', async ($, e, next) => {
    if (e.command || e.isMeta || e.origin) return next(e)
    const mode = await modeOf($)
    if (mode === 'off' || !isWorthShaping(e.text, MIN_WORDS)) return next(e)

    const answers = await askQuestions($, e.text)
    const reply = await small($, promptFor(e.text, answers), 2000)
    const brief = reply ? checkBrief(e.text, reply) : undefined
    if (!brief) return next(e)
    await $.store.set(LAST_KEY, e.text)

    if (mode === 'ask') {
      await $.prompt.fill({ text: brief })
      $.ui.toast(`Prompt Shaper put a brief of your ${wordCount(e.text)}-word prompt in the box. Change it if you like, then send.`)
      return { drop: 'Prompt Shaper put a brief in the prompt box for you to send.' }
    }
    $.ui.toast('Prompt Shaper sent a brief of your prompt. /prompt-shaper undo puts the original back in the box.')
    return next({ ...e, text: brief })
  }).catch(($, e, next) => next(e))

  // The mode picker beside the folder and branch: Auto, Ask and Off, the current one marked.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const below = await next(e)
    try {
      const { Box, Button, Text } = $.ui.resolve(e)
      const mode = await modeOf($)
      return (
        <Box flexDirection="row" alignItems="center" gap={1}>
          <Box flexDirection="row" alignItems="center" gap={0}>
            <Text dimColor>Shaper </Text>
            {(['auto', 'ask', 'off'] as const).map(m => (
              <Button key={`ps-${m}`} plain dimColor={m !== mode} label={m === mode ? `[${MODE_LABEL[m]}]` : ` ${MODE_LABEL[m]} `} onPress={() => undefined} />
            ))}
          </Box>
          {below}
        </Box>
      )
    } catch {
      return below
    }
  })

  on('ui.press', { plugin: PLUGIN, element: /^ps-(auto|ask|off)$/ }, async ($, e) => {
    const mode = parseMode(e.element.slice('ps-'.length))
    if (mode) await $.store.set(MODE_KEY, mode)
    $.ui.invalidate('ui.render')
    return { element: e.element }
  })
}
