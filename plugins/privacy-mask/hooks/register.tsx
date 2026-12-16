import type { EngineInterface, Register } from 'claude-code'

import { maskDeep, maskText } from './mask'

// Privacy Mask: while on, the transcript draws emails, phone numbers and money amounts as labels.
// Only the drawing changes: the stored chat, what Claude reads and what /copy copies stay as they were.

const KEY = 'isOn'
const COMMAND = 'privacy-mask'

// read on every drawing, so it is kept here and refreshed from the store at start and on each change
// on by default: with the mod switched on, private details are hidden until you say /privacy-mask off
let isOn = true

async function setOn($: EngineInterface, want: boolean): Promise<void> {
  isOn = want
  await $.store.set(KEY, want)
  $.ui.status(want ? 'Privacy Mask on' : undefined)
  $.ui.invalidate('ui.render')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    isOn = (await $.store.get(KEY)) !== false
    await $.command.register({
      name: COMMAND,
      description: 'Hide emails, phone numbers and amounts on screen: on, off, or no word to switch',
      argumentHint: '[on | off | status]',
      immediate: true,
    })
    if (isOn) $.ui.status('Privacy Mask on')
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    const word = e.args.trim().toLowerCase()
    if (word === 'status') {
      return { text: `Privacy Mask is ${isOn ? 'on' : 'off'}.`, isTextDisplayOnly: true }
    }
    const want = word === 'on' ? true : word === 'off' ? false : !isOn
    await setOn($, want)
    return {
      text: want
        ? 'Privacy Mask is on: emails, phone numbers and amounts are hidden on screen. Claude still reads the real text.'
        : 'Privacy Mask is off.',
      isTextDisplayOnly: true,
    }
  })

  for (const component of ['UserMessage', 'AssistantMessage', 'ToolResult', 'ToolUse', 'Thinking'] as const) {
    on('ui.render', { component } as never, ($, e: { props: object }, next: (e: never) => unknown) =>
      isOn ? next({ ...e, props: maskDeep(e.props) } as never) : next(e as never),
    )
  }
}
