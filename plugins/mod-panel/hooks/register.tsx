import type { EngineInterface, Register } from 'claude-code'

import { listing, remember, resolveName, SELF, switchOff, switchOn } from './panel'
import type { Seen } from './panel'

// Mod Panel: /mods lists the mods that load, and switches any of them off or on. A mod switched off is
// refused when it next loads, so none of its parts take effect; switching it on lets it load again.

const COMMAND = 'mods'
const OFF_KEY = 'off'
const SEEN_KEY = 'seen'
const RELOAD_DELAY_MS = 200

async function offList($: EngineInterface): Promise<string[]> {
  const v = await $.store.get(OFF_KEY)
  return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : []
}

async function seenList($: EngineInterface): Promise<Seen[]> {
  const v = await $.store.get(SEEN_KEY)
  return Array.isArray(v) ? (v as Seen[]).filter(m => m && typeof m.name === 'string') : []
}

// A command cannot run another while it holds the turn: the reload waits until /mods has answered.
function reload($: EngineInterface): string {
  $.clock.after(RELOAD_DELAY_MS, () => {
    $.command.run({ command: 'reload-plugins', args: '' }).catch(() => {
      $.ui.toast('Mod Panel: run /reload-plugins (or start a new chat) to apply the switch.')
    })
  })
  return 'Reloading mods to apply it.'
}

async function runCommand($: EngineInterface, args: string): Promise<string> {
  const [word = '', ...rest] = args.trim().split(/\s+/)
  const verb = word.toLowerCase()
  if (verb !== 'on' && verb !== 'off') return listing(await seenList($), await offList($))

  const off = await offList($)
  const names = [...new Set([SELF, ...(await seenList($)).map(m => m.name), ...off])]
  const name = resolveName(rest.join(' '), names)
  if (typeof name !== 'string') return name.error
  if (name === SELF) return 'Mod Panel cannot switch itself off. Disable it with /plugin instead.'

  if (verb === 'off') {
    if (off.includes(name)) return `${name} is already off.`
    await $.store.set(OFF_KEY, switchOff(off, name))
    return `${name} switched off. ${reload($)}`
  }
  if (!off.includes(name)) return `${name} is already on.`
  await $.store.set(OFF_KEY, switchOn(off, name))
  return `${name} switched on. ${reload($)}`
}

export const register: Register = on => {
  on('plugin.register', async ($, e, next) => {
    const mod: Seen = { name: e.name, source: e.provenance, tier: e.tier, ...(e.version ? { version: e.version } : {}) }
    await $.store.set(SEEN_KEY, remember(await seenList($), mod))
    if (e.name !== SELF && (await offList($)).includes(e.name)) {
      return { refuse: `switched off in Mod Panel; /mods on ${e.name} turns it back on` }
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'List mods and switch them on or off: /mods, /mods off <name>, /mods on <name>',
      argumentHint: '[on <name> | off <name>]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await runCommand($, e.args), isTextDisplayOnly: true }))
}
