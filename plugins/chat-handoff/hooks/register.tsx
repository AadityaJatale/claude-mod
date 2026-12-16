import type { EngineInterface, Register } from 'claude-code'

import { filesTouched, noteFrom, promptFor } from './note'
import type { Row } from './note'

// Chat Handoff: /chat-handoff-refresh writes a handoff note of the long chat for a new session.
// This chat is left as it is: the note waits and fills the prompt box of the next session that opens.

const COMMAND = 'chat-handoff-refresh'
const PENDING_KEY = 'pendingNote'
const PENDING_AT_KEY = 'pendingNoteAt'
const PENDING_FOR_MS = 60 * 60 * 1000
const LAST_KEY = 'lastNote'
const PRESS_DELAY_MS = 200
const SELF = 'chat-handoff'
let working = false
let switchedOff = false
let checkedAt = 0

// Mod Panel switches a mod off by emptying its hooks.json; an open chat keeps the hooks it loaded,
// so the bar looks at that file itself and hides as soon as it is emptied.
async function isSwitchedOff($: EngineInterface): Promise<boolean> {
  const now = Date.now()
  if (now - checkedAt < 1000) return switchedOff
  checkedAt = now
  try {
    const text = String(await $.fs.read(`${$.plugin.root}/hooks/hooks.json`))
    switchedOff = !text.includes('register')
  } catch {
    switchedOff = false
  }
  return switchedOff
}

async function writeNote($: EngineInterface, focus: string): Promise<string | undefined> {
  const read = await $.session.messages({ last: 400 })
  if ('deny' in read) return undefined
  const rows: Row[] = read.map(m => ({ role: m.role, text: m.text, toolUses: m.toolUses }))
  if (rows.length < 2) return undefined
  const r = await $.model.complete({ model: 'sonnet', prompt: promptFor(rows, focus), maxTokens: 3000, timeoutMs: 90_000 })
  return r.isAnswered ? noteFrom(r.text, filesTouched(rows)) : undefined
}

async function handOff($: EngineInterface, args: string): Promise<string> {
  if (/^paste\b/i.test(args.trim())) {
    const last = await $.store.get(LAST_KEY)
    if (typeof last !== 'string' || !last) return 'No handoff note yet. Run /chat-handoff-refresh first.'
    await $.prompt.fill({ text: last })
    return 'The last handoff note is in the prompt box. Send it to start from it.'
  }
  const isPreview = /^preview\b/i.test(args.trim())
  const focus = args.trim().replace(/^preview\b/i, '').trim()
  $.ui.toast('Chat Handoff: writing the handoff noteâ€¦')
  const note = await writeNote($, focus)
  if (!note) return 'Chat Handoff could not write a note (the chat is too short, or the model did not answer). Nothing changed.'
  await $.store.set(LAST_KEY, note)
  if (isPreview) return note

  // A mod cannot open another session: the note waits, and the next session that opens fills its prompt box with it.
  await $.store.set(PENDING_KEY, note)
  await $.store.set(PENDING_AT_KEY, Date.now())
  $.ui.toast('Chat Handoff: note ready. Open a new session; the note fills its prompt box. This chat stays as it is.', { timeoutMs: 15_000 })
  return 'Handoff note written. Open a new session: the note fills its prompt box, ready to send. This chat stays as it is. (/chat-handoff-refresh paste puts it in any prompt box; preview shows it.)'
}

async function fillPending($: EngineInterface): Promise<void> {
  const note = await $.store.get(PENDING_KEY)
  if (typeof note !== 'string' || !note) return
  const at = await $.store.get(PENDING_AT_KEY)
  if (typeof at !== 'number' || Date.now() - at > PENDING_FOR_MS) {
    // an old note is not for this session; /chat-handoff-refresh paste still brings it back
    await $.store.delete(PENDING_KEY)
    return
  }
  const r = await $.prompt.fill({ text: note })
  if (r.isFilled) {
    await $.store.delete(PENDING_KEY)
    await $.store.delete(PENDING_AT_KEY)
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Write a handoff note of this chat for a new session. Add a focus, or preview / paste.',
      argumentHint: '[preview | paste] [focus for the new session]',
    })
    // a new session opens: a waiting note fills its prompt box
    const waiting = await $.store.get(PENDING_KEY)
    if (typeof waiting === 'string' && waiting) {
      for (const ms of [400, 1500, 4000]) $.clock.after(ms, () => void fillPending($).catch(() => undefined))
    }
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await handOff($, e.args), isTextDisplayOnly: true }))

  // A bar above the prompt: one press writes the note for the next new session.
  on('ui.press', { plugin: SELF, element: 'ch-new' }, async ($, e) => {
    if (!working) {
      working = true
      $.ui.invalidate('ui.render')
      $.clock.after(PRESS_DELAY_MS, () => {
        void handOff($, '')
          .then(msg => {
            if (msg.startsWith('Chat Handoff could not')) $.ui.toast(msg)
          })
          .catch(() => $.ui.toast('Chat Handoff could not write a note. Nothing changed.'))
          .finally(() => {
            working = false
            $.ui.invalidate('ui.render')
          })
      })
    }
    return { element: e.element }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await isSwitchedOff($))) return next(e)
    const rest = await next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {rest}
        <Box flexDirection="row" gap={2}>
          <Button key="ch-new" plain label={working ? 'â¤´ Writing the handoff noteâ€¦' : 'â¤´ Handoff note for a new session'} onPress={() => undefined} />
          <Text dimColor>this chat stays; the new session opens with the note</Text>
        </Box>
      </Box>
    )
  })
}
