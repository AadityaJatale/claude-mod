import type { EngineInterface, Register } from 'claude-code'

import { maskDeep, maskText } from './mask'

// Privacy Mask: while on, the transcript draws emails, phone numbers and money amounts as labels.
// Only the drawing changes: the stored chat, what Claude reads and what /copy copies stay as they were.

const KEY = 'isOn'
const COMMAND = 'privacy-mask'

// read on every drawing, so it is kept here and refreshed from the store at start and on each change
let isOn = false

async function setOn($: EngineInterface, want: boolean): Promise<void> {
  isOn = want
  await $.store.set(KEY, want)
  $.ui.status(want ? 'Privacy Mask on' : undefined)
  $.ui.invalidate('ui.render')
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    isOn = (await $.store.get(KEY)) === true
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

  on('ui.render', { component: 'UserMessage' }, ($, e, next) =>
    isOn ? next({ ...e, props: { ...e.props, text: maskText(e.props.text) } }) : next(e),
  )

  on('ui.render', { component: 'AssistantMessage' }, ($, e, next) =>
    isOn ? next({ ...e, props: { ...e.props, text: maskText(e.props.text) } }) : next(e),
  )

  on('ui.render', { component: 'ToolResult' }, ($, e, next) =>
    isOn && e.props.output !== undefined
      ? next({ ...e, props: { ...e.props, output: maskDeep(e.props.output) as typeof e.props.output } })
      : next(e),
  )
}
