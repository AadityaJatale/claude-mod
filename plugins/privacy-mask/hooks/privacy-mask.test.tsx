import { expect, mock, test } from 'claude-code/testing'

import { countPrivate, maskDeep, maskText } from './mask'

test('emails, phones and amounts are hidden; ordinary text stays', async () => {
  expect(maskText('Write to sam.lee+work@example.co.uk today')).toBe('Write to [email hidden] today')
  expect(maskText('Call +44 7700 900123 or (020) 7946 0958')).toBe('Call [phone hidden] or [phone hidden]')
  expect(maskText('It costs $1,200.50, or 499 USD, or ₹ 2,000')).toBe(
    'It costs [amount hidden], or [amount hidden], or [amount hidden]',
  )
  expect(maskText('Clone git@github.com:me/repo at 2026-12-16, v1.20.3, id 123456789')).toBe(
    'Clone git@github.com:me/repo at 2026-12-16, v1.20.3, id 123456789',
  )
})

test('counts and deep masking keep the shape', async () => {
  expect(countPrivate('a@b.io, $5 and +1 415 555 0100')).toEqual({ email: 1, amount: 1, phone: 1 })
  expect(maskDeep({ stdout: 'mail a@b.io', code: 0, lines: ['$9'] })).toEqual({
    stdout: 'mail [email hidden]',
    code: 0,
    lines: ['[amount hidden]'],
  })
})

const MESSAGE = {
  plugin: 'privacy-mask',
  component: 'AssistantMessage',
  props: { text: 'Reach me at jo@corp.dev', isFirstOfReply: true },
} as const

test('the command switches the mask, and messages draw masked while it is on', async ($, on) => {
  mock.store(on)
  on('command.register', () => ({ value: { command: 'privacy-mask' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('ui.status', () => ({ value: undefined }))
  on('ui.render', ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{(e.props as { text?: string }).text ?? ''}</Text>
  })
  await $.session.start({ cwd: '/', surface: 'desktop', isInteractive: true })


  // masked from the start: switching the mod on is enough
  for (const surface of ['terminal', 'desktop'] as const) {
    const m = await $.ui.mount({ ...MESSAGE, surface })
    expect((await m.find({ type: 'Text' }))?.text).toBe('Reach me at [email hidden]')
    await m.unmount()
  }

  const turnedOff = await $.command.run({ command: 'privacy-mask', args: 'off' } as never)
  expect(turnedOff.text).toBe('Privacy Mask is off.')
  const plain = await $.ui.mount({ ...MESSAGE, surface: 'desktop' })
  expect((await plain.find({ type: 'Text' }))?.text).toBe('Reach me at jo@corp.dev')
  await plain.unmount()

  const turnedOn = await $.command.run({ command: 'privacy-mask', args: 'on' } as never)
  expect(turnedOn.text).toContain('Privacy Mask is on')
})
