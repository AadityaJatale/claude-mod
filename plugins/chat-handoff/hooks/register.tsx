import type { EngineInterface, Register } from 'claude-code'

import { filesTouched, noteFrom, promptFor } from './note'
import type { Row } from './note'

// Chat Handoff: /chat-handoff-refresh writes a handoff prompt of this chat and puts it in this chat's prompt box.
// Nothing is kept for another chat or session.

const COMMAND = 'chat-handoff-refresh'
// what 1.4.x kept for a new session; cleared at start so no other session takes it
const OLD_KEYS = ['pendingNote', 'pendingNoteAt', 'pendingNoteFrom']
const LAST_KEY = 'lastNote'
const PRESS_DELAY_MS = 200
const SELF = 'chat-handoff'
let working = false
let switchedOff = false
let poll: { cancel: () => void } | undefined

// Mod Panel's On/Off switch for this mod is { "chat-handoff": false } in <config>/mods/switches.json. The mod stays
// loaded and reads that file twice a second, so the bar hides or shows as soon as the switch moves.
const SWITCH_POLL_MS = 500

async function readSwitchedOff($: EngineInterface): Promise<boolean> {
  try {
    const text = String(await $.fs.read(`${$.plugin.root}/hooks/hooks.json`))
    if (!text.includes('register')) return true
  } catch {
    // no hooks.json to read: go by the switches file
  }
  try {
    const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME')) || ''
    const all = JSON.parse(String(await $.fs.read(`${home}/.claude/mods/switches.json`))) as Record<string, unknown>
    return all[SELF] === false
  } catch {
    return false
  }
}

async function refreshSwitch($: EngineInterface): Promise<void> {
  const off = await readSwitchedOff($)
  if (off === switchedOff) return
  switchedOff = off
  $.ui.invalidate('ui.render')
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
  if (switchedOff) return 'Chat Handoff is off. Switch it on in Mod Panel (/mods on chat-handoff).'
  if (/^paste\b/i.test(args.trim())) {
    const last = await $.store.get(LAST_KEY)
    if (typeof last !== 'string' || !last) return 'No handoff note yet. Run /chat-handoff-refresh first.'
    await $.prompt.fill({ text: last })
    return 'The last handoff note is in the prompt box. Send it to start from it.'
  }
  const isPreview = /^preview\b/i.test(args.trim())
  const focus = args.trim().replace(/^preview\b/i, '').trim()
  $.ui.toast('Chat Handoff: writing the handoff prompt…')
  const note = await writeNote($, focus)
  if (!note) return 'Chat Handoff could not write a note (the chat is too short, or the model did not answer). Nothing changed.'
  await $.store.set(LAST_KEY, note)
  if (isPreview) return note

  // the prompt goes in this chat's box, ready to send or edit
  const r = await $.prompt.fill({ text: note })
  if (!r.isFilled && r.refusal !== 'unanswered') {
    return `The prompt box did not take the handoff prompt, so here it is to copy:\n\n${note}`
  }
  $.ui.toast('Chat Handoff: the handoff prompt is in the prompt box.')
  return 'Handoff prompt written and put in the prompt box. (/chat-handoff-refresh paste puts it back; preview shows it.)'
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Write a handoff prompt of this chat into the prompt box. Add a focus, or preview / paste.',
      argumentHint: '[preview | paste] [focus]',
    })
    for (const key of OLD_KEYS) await $.store.delete(key)
    switchedOff = await readSwitchedOff($)
    poll?.cancel()
    poll = $.clock.every(SWITCH_POLL_MS, () => void refreshSwitch($).catch(() => undefined))
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await handOff($, e.args), isTextDisplayOnly: true }))

  // A bar above the prompt: one press writes the handoff prompt into this chat's box.
  on('ui.press', { plugin: SELF, element: 'ch-new' }, async ($, e) => {
    if (!working && !switchedOff) {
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
    if (e.props.hasSurvey || switchedOff) return next(e)
    const rest = await next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {rest}
        <Box flexDirection="row" gap={2}>
          <Button key="ch-new" plain label={working ? '⤴ Writing the handoff prompt…' : '⤴ Handoff prompt'} onPress={() => undefined} />
          <Text dimColor>puts a full handoff prompt of this chat in the box below</Text>
        </Box>
      </Box>
    )
  })
}
