import type { EngineInterface, Register } from 'claude-code'

import { chipLabel, listing, SWITCHBOARD, remember, resolveName, SELF, switchOff, switchOn } from './panel'
import type { Seen } from './panel'

// Mod Panel: /mods lists the mods that load, and switches any of them off or on. A mod switched off is
// refused when it next loads, so none of its parts take effect; switching it on lets it load again.

const COMMAND = 'mods'
const OFF_KEY = 'off'
const SEEN_KEY = 'seen'
const INSTALLED_KEY = 'installed'
const RELOAD_DELAY_MS = 200

async function offList($: EngineInterface): Promise<string[]> {
  const v = await $.store.get(OFF_KEY)
  return Array.isArray(v) ? v.filter((n): n is string => typeof n === 'string') : []
}

async function seenList($: EngineInterface): Promise<Seen[]> {
  const v = await $.store.get(SEEN_KEY)
  const all = Array.isArray(v) ? (v as Seen[]).filter(m => m && typeof m.name === 'string') : []
  const inst = await $.store.get(INSTALLED_KEY)
  return Array.isArray(inst) && inst.length ? all.filter(m => inst.includes(m.name)) : all
}

// The mods installed for this person, read from Claude's own list, so the panel knows them before they load.
async function installedNames($: EngineInterface): Promise<string[]> {
  try {
    const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME')) || ''
    const raw = JSON.parse(String(await $.fs.read(`${home}/.claude/plugins/installed_plugins.json`)))
    return Object.keys(raw.plugins ?? {}).map(k => k.split('@')[0] ?? '').filter(n => n && n !== SELF)
  } catch {
    return []
  }
}

async function syncInstalled($: EngineInterface): Promise<void> {
  const names = await installedNames($)
  if (!names.length) return
  let seen = await seenList($)
  for (const n of names) if (!seen.some(m => m.name === n)) seen = remember(seen, { name: n, source: 'installed', tier: 'user' })
  await $.store.set(SEEN_KEY, seen)
  await $.store.set(INSTALLED_KEY, names)
  // a switch for something no longer installed is stale
  const off = await offList($)
  const keep = off.filter(n => names.includes(n))
  if (keep.length !== off.length) await $.store.set(OFF_KEY, keep)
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

// A footer button flips one mod; the footer redraws once the stored list changes.
async function flip($: EngineInterface, name: string): Promise<void> {
  const off = await offList($)
  await $.store.set(OFF_KEY, off.includes(name) ? switchOn(off, name) : switchOff(off, name))
  reload($)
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
    await syncInstalled($)
    await $.command.register({
      name: COMMAND,
      description: 'List mods and switch them on or off: /mods, /mods off <name>, /mods on <name>',
      argumentHint: '[on <name> | off <name>]',
      immediate: true,
    })
    return next(e)
  })

  // The row beside the folder and branch: one chip per mod (a cross marks one that is off) and Switchboard.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const below = await next(e)
    try {
      const { Box, Button, Text } = $.ui.resolve(e)
      const [seen, off] = await Promise.all([seenList($), offList($)])
      const names = [...new Set([...seen.map(m => m.name), ...off])].filter(n => n !== SELF).sort()
      const desk = e.surface === 'desktop'
      return (
        <Box flexDirection="row" alignItems="center" gap={1}>
          <Box flexDirection="row" alignItems="center" gap={0}>
            {desk ? null : <Text dimColor>⚙ </Text>}
            {names.map(n => (
              <Button key={`mod-${n}`} plain dimColor={off.includes(n)} label={chipLabel(n, off.includes(n), desk)} onPress={() => flip($, n)} />
            ))}
            <Button key="switchboard" plain dimColor label={desk ? SWITCHBOARD : ` ${SWITCHBOARD} `} onPress={() => $.ui.toast(listing(seen, off))} />
          </Box>
          {below}
        </Box>
      )
    } catch {
      return below
    }
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await runCommand($, e.args), isTextDisplayOnly: true }))
}
