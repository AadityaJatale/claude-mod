import type { EngineInterface, Register } from 'claude-code'

import { filesTouched, noteFrom, promptFor } from './note'
import type { Row } from './note'

// Chat Handoff: /chat-handoff-refresh writes a handoff note of the long chat and starts a fresh chat from it.
// Where the host cannot swap the chat for a mod, the note waits and fills the prompt box after /clear.

const COMMAND = 'chat-handoff-refresh'
const PENDING_KEY = 'pendingNote'
const LAST_KEY = 'lastNote'
const SWAP_DELAY_MS = 200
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
  $.ui.toast('Chat Handoff: writing the handoff note…')
  const note = await writeNote($, focus)
  if (!note) return 'Chat Handoff could not write a note (the chat is too short, or the model did not answer). Nothing changed.'
  await $.store.set(LAST_KEY, note)
  if (isPreview) return note

  // A command cannot swap the conversation it runs in: the swap waits until the command has returned.
  await $.store.set(PENDING_KEY, note)
  $.clock.after(SWAP_DELAY_MS, () => {
    void swap($, note)
  })
  return 'Handoff note written. Moving to a fresh chat that starts from it… (/chat-handoff-refresh preview shows the note.)'
}

async function swap($: EngineInterface, note: string): Promise<void> {
  try {
    const moved = await $.session.load({ messages: [{ role: 'user', text: note, toolUses: [] }] })
    if (moved.skip === undefined) {
      await $.store.delete(PENDING_KEY)
      return
    }
  } catch {
    // this host cannot swap the chat from a mod: the note waits for /clear
  }
  // this host cannot load the note into a chat: clear for the person, and the note fills the box after the clear
  try {
    await $.command.run({ command: 'clear', args: '' })
  } catch {
    $.ui.toast('Chat Handoff: run /clear. The fresh chat opens with the handoff note in the prompt box. If the box is empty, run /chat-handoff-refresh paste.', {
      timeoutMs: 15_000,
    })
  }
}

async function fillPending($: EngineInterface): Promise<void> {
  const note = await $.store.get(PENDING_KEY)
  if (typeof note !== 'string' || !note) return
  const r = await $.prompt.fill({ text: note })
  if (r.isFilled) await $.store.delete(PENDING_KEY)
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Move this long chat to a fresh one, carried over by a handoff note. Add a focus, or preview.',
      argumentHint: '[preview | paste] [focus for the fresh chat]',
    })
    // /clear may start a new session instead of reloading this one: a waiting note fills the box when it opens
    const waiting = await $.store.get(PENDING_KEY)
    if (typeof waiting === 'string' && waiting) {
      for (const ms of [400, 1500, 4000]) $.clock.after(ms, () => void fillPending($).catch(() => undefined))
    }
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await handOff($, e.args), isTextDisplayOnly: true }))

  // A bar above the prompt: one press starts a fresh chat from this discussion.
  on('ui.press', { plugin: SELF, element: 'ch-new' }, async ($, e) => {
    if (!working) {
      working = true
      $.ui.invalidate('ui.render')
      $.clock.after(SWAP_DELAY_MS, () => {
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
          <Button key="ch-new" plain label={working ? '⤴ Writing the handoff note…' : '⤴ New chat from this discussion'} onPress={() => undefined} />
          <Text dimColor>carries this chat over in a handoff note</Text>
        </Box>
      </Box>
    )
  })

  // After /clear no session.start fires: the same process goes on, so the box is filled when the old chat ends.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') for (const ms of [300, 1000, 2500, 5000]) $.clock.after(ms, () => void fillPending($).catch(() => undefined))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.load', async ($, e, next) => {
    const result = await next(e)
    const isClear = e.id === undefined && (e.messages?.length ?? 0) === 0
    if (isClear && result.skip === undefined) await fillPending($).catch(() => undefined)
    return result
  }).catch(($, e, next) => next(e))
}
