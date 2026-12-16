import { expect, mock, test } from 'claude-code/testing'

import { chipLabel, listing, remember, resolveName, switchOff, switchOn } from './panel'

test('names resolve, switches flip and the listing shows them', async () => {
  const names = ['privacy-mask', 'progress-bars', 'theme-studio']
  expect(resolveName('theme', names)).toBe('theme-studio')
  expect(resolveName('pr', names)).toEqual({ error: '"pr" matches privacy-mask, progress-bars. Use the full name.' })
  expect(resolveName('nope', names)).toEqual({ error: 'No mod named "nope". /mods lists them.' })
  expect(switchOn(switchOff([], 'theme-studio'), 'theme-studio')).toEqual([])

  const seen = remember(remember([], { name: 'theme-studio', source: 'theme-studio@aadit-mods', tier: 'user' }), {
    name: 'mod-panel',
    source: 'mod-panel@aadit-mods',
    tier: 'user',
  })
  const text = listing(seen, ['theme-studio'])
  expect(text).toContain('on (this panel)   mod-panel')
  expect(text).toContain('OFF               theme-studio')
})

test('/mods off and on store the switch and ask for a reload', async ($, on) => {
  const clock = mock.clock(on)
  mock.store(on, { seen: [{ name: 'theme-studio', source: 'theme-studio@aadit-mods', tier: 'user' }] })
  on('command.register', () => ({ value: { command: 'mods' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  const reloads: string[] = []
  on('command.run', { command: 'reload-plugins' } as never, (_, e) => {
    reloads.push(e.command)
    return { text: '' }
  })
  await $.session.start({ cwd: '/', surface: 'terminal', isInteractive: true })

  const off = await $.command.run({ command: 'mods', args: 'off theme' } as never)
  expect(off.text).toBe('theme-studio switched off. Reloading mods to apply it.')
  await clock.advance(500)
  expect((await $.command.run({ command: 'mods', args: '' } as never)).text).toContain('OFF               theme-studio')
  expect((await $.command.run({ command: 'mods', args: 'off mod-panel' } as never)).text).toContain('cannot switch itself off')

  const back = await $.command.run({ command: 'mods', args: 'on theme-studio' } as never)
  expect(back.text).toContain('theme-studio switched on.')
  await clock.advance(500)
  expect(reloads.length).toBe(2)
})

test('footer chips mark a mod that is off', () => {
  expect(chipLabel('theme-studio', true, true)).toBe('✕ theme-studio')
  expect(chipLabel('theme-studio', false, false)).toBe(' theme-studio ')
})
