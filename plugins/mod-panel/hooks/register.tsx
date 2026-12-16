import type { EngineInterface, Register } from 'claude-code'

import { EMPTY_HOOKS, INFO, OFF_BY_DEFAULT, order, SELF_SWITCHED, sheetOf, SHEETS, titleOf } from './catalog'
import type { Sheet } from './catalog'
import { FILES_ICON, listing, RELOAD_ICON, remember, resolveName, SELF, SWITCHBOARD, switchOff, switchOn } from './panel'
import type { Seen } from './panel'

// Mod Panel. The footer has two buttons: ↻ reloads the mods, ⚙ opens the Switchboard pane. The Switchboard lists
// every installed mod with an On/Off switch, and a Configure page for the mods that have settings. Off empties the
// mod's hooks/hooks.json (the original is kept beside it as hooks.json.on), so the mod goes quiet when Claude next
// reloads it, at the end of your next message; On puts it back. /mods does the same from the prompt.

const COMMAND = 'mods'
const OFF_KEY = 'off'
const SEEN_KEY = 'seen'
const INSTALLED_KEY = 'installed'
const PANE = 'mod-panel-switchboard'
const TITLE = 'Mod Switchboard'
const RELOAD_DELAY_MS = 200
const GOOD = '#16a34a'

// Module state lives for this session: the page the pane shows ('' is the list), the last note, install folders.
let configuring = ''
let note = ''
let dirs: Record<string, string> = {}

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

async function readText($: EngineInterface, path: string): Promise<string> {
  try {
    return String(await $.fs.read(path))
  } catch {
    return ''
  }
}

// The mods installed for this person and where each lives, from Claude's own list.
async function readInstalled($: EngineInterface): Promise<Record<string, string>> {
  try {
    const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME')) || ''
    const raw = JSON.parse(await readText($, `${home}/.claude/plugins/installed_plugins.json`))
    const out: Record<string, string> = {}
    for (const [key, entries] of Object.entries((raw.plugins ?? {}) as Record<string, unknown>)) {
      const name = key.split('@')[0] ?? ''
      const first = Array.isArray(entries) ? (entries[0] as { installPath?: unknown } | undefined) : undefined
      if (name && name !== SELF) out[name] = typeof first?.installPath === 'string' ? first.installPath.replace(/\\/g, '/') : ''
    }
    return out
  } catch {
    return {}
  }
}

async function syncInstalled($: EngineInterface): Promise<void> {
  dirs = await readInstalled($)
  const names = Object.keys(dirs)
  if (!names.length) return
  let seen = await seenList($)
  for (const n of names) if (!seen.some(m => m.name === n)) seen = remember(seen, { name: n, source: 'installed', tier: 'user' })
  await $.store.set(SEEN_KEY, seen)
  await $.store.set(INSTALLED_KEY, names)
  // a switch for something no longer installed is stale
  const off = await offList($)
  const keep = off.filter(n => names.includes(n))
  if (keep.length !== off.length) await $.store.set(OFF_KEY, keep)
  // first time a mod is seen: the ones that start off are switched off, once
  const doneV = await $.store.get('defaulted')
  const done = Array.isArray(doneV) ? doneV.filter((n): n is string => typeof n === 'string') : []
  for (const n of names) {
    if (done.includes(n)) continue
    done.push(n)
    if (OFF_BY_DEFAULT.includes(n) && !(await offList($)).includes(n)) await setSwitch($, n, true).catch(() => undefined)
  }
  await $.store.set('defaulted', done)
  // an update installs a fresh folder with a full hooks.json: switch the mods that are off off again there
  // (a mod that switches itself stays loaded, so its hooks.json is kept whole)
  for (const n of await offList($)) {
    await swapHooks($, n, !SELF_SWITCHED.includes(n)).catch(() => false)
    await writeSwitchFile($, n, true).catch(() => undefined)
  }
}

// <config>/mods/switches.json: { "<mod>": false } while a mod is off, read by mods that check their switch
// themselves (they see it at once, before a reload). Other keys in the file are kept.
async function writeSwitchFile($: EngineInterface, name: string, off: boolean): Promise<void> {
  const home = (await $.env.get('USERPROFILE')) || (await $.env.get('HOME')) || ''
  if (!home) return
  const path = `${home}/.claude/mods/switches.json`
  let all: Record<string, unknown> = {}
  try {
    const parsed = JSON.parse(await readText($, path))
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) all = parsed as Record<string, unknown>
  } catch {
    all = {}
  }
  if (off === (all[name] === false)) return
  if (off) all[name] = false
  else delete all[name]
  await $.fs.write(path, `${JSON.stringify(all, null, 2)}\n`)
}

// Off: keep the mod's hooks.json beside it and leave an empty one. On: put the kept one back.
async function swapHooks($: EngineInterface, name: string, off: boolean): Promise<boolean> {
  const dir = dirs[name]
  if (!dir) return false
  const live = `${dir}/hooks/hooks.json`
  const kept = `${live}.on`
  if (off) {
    const now = await readText($, live)
    if (!now.trim() || now.trim() === EMPTY_HOOKS.trim()) return true
    await $.fs.write(kept, now)
    await $.fs.write(live, EMPTY_HOOKS)
  } else {
    const was = await readText($, kept)
    if (!was.trim()) return true
    await $.fs.write(live, was)
    await $.fs.write(kept, '')
  }
  return true
}

async function setSwitch($: EngineInterface, name: string, wantOff: boolean): Promise<string> {
  const off = await offList($)
  await $.store.set(OFF_KEY, wantOff ? switchOff(off, name) : switchOn(off, name))
  if (SELF_SWITCHED.includes(name)) {
    // it watches the switches file and shows or hides itself at once; its hooks stay loaded
    await swapHooks($, name, false).catch(() => false)
    await writeSwitchFile($, name, wantOff).catch(() => undefined)
    return `${titleOf(name)} is ${wantOff ? 'off' : 'on'}.`
  }
  const swapped = await swapHooks($, name, wantOff).catch(() => false)
  await writeSwitchFile($, name, wantOff).catch(() => undefined)
  const when = swapped ? 'after your next message' : 'after a reload (↻)'
  return `${titleOf(name)} is ${wantOff ? 'off' : 'on'}. It takes effect ${when}.`
}

function reloadNow($: EngineInterface): void {
  $.command.run({ command: 'reload-plugins', args: '' }).catch(() => {
    $.ui.toast('Mod Panel: start a new chat to reload the mods.')
  })
}

// A command cannot run another while it holds the turn: the reload waits until /mods has answered.
function reloadLater($: EngineInterface): string {
  $.clock.after(RELOAD_DELAY_MS, () => reloadNow($))
  return 'Reloading mods to apply it.'
}

async function openBoard($: EngineInterface): Promise<void> {
  configuring = ''
  note = ''
  await syncInstalled($).catch(() => undefined)
  await $.ui.open({ id: PANE, title: TITLE })
}

function cut(s: string, n: number): string {
  return n <= 0 ? '' : s.length <= n ? s : `${s.slice(0, Math.max(0, n - 1))}…`
}

function oneLine(text: unknown, n: number): string {
  return cut(String(text ?? 'done').replace(/\s+/g, ' ').trim(), n)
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
  if (verb === 'off' && off.includes(name)) return `${name} is already off.`
  if (verb === 'on' && !off.includes(name)) return `${name} is already on.`
  const said = await setSwitch($, name, verb === 'off')
  return SELF_SWITCHED.includes(name) ? said : `${said} ${reloadLater($)}`
}

// A pane's drawing parts, as $.ui.resolve hands them over.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Parts = { Box: any; Text: any; Button: any; Input?: any }

function noteLine(ui: Parts) {
  const { Box, Text } = ui
  return note ? (
    <Box marginTop={1}>
      <Text color={note.startsWith('Could not') ? 'red' : GOOD} wrap="wrap">
        {note}
      </Text>
    </Box>
  ) : null
}

// One settings page: tabs across the top, then its buttons in groups, then its text fields.
function sheetView(ui: Parts, sheet: Sheet, cols: number, installed: readonly string[]) {
  const { Box, Text, Button, Input } = ui
  const noop = () => undefined
  return (
    <Box flexDirection="column" width={cols}>
      <Box marginBottom={1}>
        <Button key="mp-back" label="← Back" onPress={noop} />
      </Box>
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        {SHEETS.filter(s => installed.includes(s.name)).map(s => (
          <Button key={`mp-conf-${s.name}`} plain dimColor={s.name !== sheet.name} label={s.name === sheet.name ? `[${s.short}]` : s.short} onPress={noop} />
        ))}
      </Box>
      <Box marginTop={1} flexDirection="column">
        <Text bold>{titleOf(sheet.name)}</Text>
        <Text dimColor wrap="wrap">
          {INFO[sheet.name]?.what ?? ''}
        </Text>
      </Box>
      {sheet.groups.map((g, gi) => (
        <Box key={`grp-${gi}`} flexDirection="column" marginTop={1}>
          <Text dimColor>{g.name}</Text>
          <Box flexDirection="row" gap={1} flexWrap="wrap">
            {g.actions.map((a, ai) => (
              <Button key={`mp-run-${sheet.name}-${gi}-${ai}`} label={a.label} onPress={noop} />
            ))}
          </Box>
        </Box>
      ))}
      {Input && sheet.fields?.length ? (
        <Box flexDirection="column" marginTop={1}>
          <Text dimColor>Edit your lists (type, then Enter)</Text>
          {sheet.fields.map((f, fi) => (
            <Box key={`fld-${fi}`} marginTop={1}>
              <Input key={`mp-in-${sheet.name}-${fi}`} label={`${f.label}: `} placeholder={f.placeholder} value="" submitLabel="add" onSubmit={noop} />
            </Box>
          ))}
        </Box>
      ) : null}
      {noteLine(ui)}
    </Box>
  )
}

// The list: a row per mod with its title, what it does and its commands, then Configure and On/Off.
function listView(ui: Parts, names: readonly string[], off: readonly string[], cols: number) {
  const { Box, Text, Button } = ui
  const noop = () => undefined
  const { configurable, plain } = order(names)
  const row = (name: string) => {
    const isOff = off.includes(name)
    const info = INFO[name]
    const width = Math.max(10, cols - (sheetOf(name) ? 14 : 0) - 9)
    return (
      <Box key={`row-${name}`} flexDirection="row" alignItems="flex-start" gap={1} marginTop={1}>
        <Box flexDirection="column" flexGrow={1} flexShrink={1} minWidth={10}>
          <Text bold dimColor={isOff} wrap="truncate-end">
            {cut(titleOf(name), width)}
          </Text>
          {info?.what ? (
            <Text dimColor wrap="truncate-end">
              {cut(info.what, width)}
            </Text>
          ) : null}
          {info?.tip ? (
            <Text dimColor italic wrap="truncate-end">
              {cut(info.tip, width)}
            </Text>
          ) : null}
        </Box>
        <Box flexDirection="row" gap={1} flexShrink={0}>
          {sheetOf(name) ? isOff ? <Text dimColor>Configure</Text> : <Button key={`mp-conf-${name}`} label="Configure" onPress={noop} /> : null}
          <Button key={`mp-toggle-${name}`} variant={isOff ? 'secondary' : 'primary'} label={isOff ? ' Off ' : ' On '} onPress={noop} />
        </Box>
      </Box>
    )
  }
  return (
    <Box flexDirection="column" width={cols}>
      {configurable.length ? (
        <Text key="sec-cfg" bold dimColor>
          Configurable
        </Text>
      ) : null}
      {configurable.map(row)}
      {plain.length ? (
        <Box key="sec-plain" marginTop={2}>
          <Text bold dimColor>
            On / off only
          </Text>
        </Box>
      ) : null}
      {plain.map(row)}
      {noteLine(ui)}
      <Box marginTop={1} flexDirection="column">
        <Text dimColor wrap="wrap">
          Off means off in every chat, from your next message. ↻ in the footer reloads the mods now.
        </Text>
        <Text dimColor wrap="wrap">
          Every mod is on until you switch it off. New mods appear here by themselves.
        </Text>
      </Box>
    </Box>
  )
}

export const register: Register = on => {
  on('plugin.register', async ($, e, next) => {
    const mod: Seen = { name: e.name, source: e.provenance, tier: e.tier, ...(e.version ? { version: e.version } : {}) }
    await $.store.set(SEEN_KEY, remember(await seenList($), mod))
    if (e.name !== SELF && !SELF_SWITCHED.includes(e.name) && (await offList($)).includes(e.name)) {
      return { refuse: `switched off in Mod Panel; /mods on ${e.name} turns it back on` }
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    await syncInstalled($).catch(() => undefined)
    await $.command.register({
      name: COMMAND,
      description: 'List mods and switch them on or off: /mods, /mods off <name>, /mods on <name>',
      argumentHint: '[on <name> | off <name>]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await runCommand($, e.args), isTextDisplayOnly: true }))

  // The footer, beside the folder and branch: ↻ reloads the mods, ⚙ opens the Switchboard.
  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const below = await next(e)
    try {
      const { Box, Button, Text } = $.ui.resolve(e)
      const desk = e.surface === 'desktop'
      const noop = () => undefined
      // the file tree button shows while File Tree is installed and switched on
      const files = 'filetree' in dirs && !(await offList($)).includes('filetree')
      return (
        <Box flexDirection="row" alignItems="center" gap={1}>
          <Box flexDirection="row" alignItems="center" gap={0}>
            {desk ? null : <Text dimColor>mods </Text>}
            <Button key="mp-reload" plain dimColor label={desk ? RELOAD_ICON : ` ${RELOAD_ICON} `} onPress={noop} />
            <Button key="mp-board" plain dimColor label={desk ? SWITCHBOARD : ` ${SWITCHBOARD} `} onPress={noop} />
            {files ? <Button key="mp-files" plain dimColor label={desk ? FILES_ICON : ` ${FILES_ICON} `} onPress={noop} /> : null}
          </Box>
          {below}
        </Box>
      )
    } catch {
      return below
    }
  })

  // Presses arrive here by the button's key: a closure passed to onPress lives for one drawing only.
  on('ui.press', { plugin: SELF, element: 'mp-reload' }, async ($, e) => {
    reloadNow($)
    return { element: e.element }
  })

  on('ui.press', { plugin: SELF, element: 'mp-board' }, async ($, e) => {
    void openBoard($).catch(() => $.ui.toast('Mod Panel: no free pane for the Switchboard. Close a side pane and try again.'))
    return { element: e.element }
  })

  on('ui.press', { plugin: SELF, element: 'mp-files' }, async ($, e) => {
    $.command.run({ command: 'file-tree', args: '' }).then(
      r => {
        const said = oneLine((r as { text?: unknown }).text, 160)
        if (said && !said.startsWith('File tree')) $.ui.toast(said)
      },
      () => $.ui.toast('Mod Panel: File Tree did not answer. Run /file-tree.'),
    )
    return { element: e.element }
  })

  on('ui.press', { plugin: SELF, element: /^mp-toggle-.+$/ }, async ($, e) => {
    const name = e.element.slice('mp-toggle-'.length)
    try {
      note = await setSwitch($, name, !(await offList($)).includes(name))
    } catch (err) {
      note = `Could not change ${titleOf(name)}: ${oneLine(err instanceof Error ? err.message : err, 160)}`
    }
    $.ui.invalidate('ui.render')
    return { element: e.element }
  })

  on('ui.press', { plugin: SELF, element: /^mp-conf-.+$/ }, async ($, e) => {
    const name = e.element.slice('mp-conf-'.length)
    if (sheetOf(name)) {
      configuring = name
      note = ''
      $.ui.invalidate('ui.render')
    }
    return { element: e.element }
  })

  on('ui.press', { plugin: SELF, element: 'mp-back' }, async ($, e) => {
    configuring = ''
    note = ''
    $.ui.invalidate('ui.render')
    return { element: e.element }
  })

  // A settings button runs the mod's own command; its answer becomes the note.
  on('ui.press', { plugin: SELF, element: /^mp-run-.+$/ }, async ($, e) => {
    const [, name, g, a] = /^mp-run-(.+)-(\d+)-(\d+)$/.exec(e.element) ?? []
    const action = sheetOf(name ?? '')?.groups[Number(g)]?.actions[Number(a)]
    if (!action) return { element: e.element }
    const typed = `/${action.command}${action.args ? ` ${action.args}` : ''}`
    note = `Ran ${typed}`
    $.ui.invalidate('ui.render')
    void $.command
      .run({ command: action.command, args: action.args ?? '' })
      .then(r => {
        note = `${typed}: ${oneLine(r?.text, 220)}`
      })
      .catch(err => {
        note = `Could not run ${typed}: ${oneLine(err instanceof Error ? err.message : err, 160)}`
      })
      .finally(() => $.ui.invalidate('ui.render'))
    return { element: e.element }
  })

  // A settings field's Enter runs its command with the typed text.
  on('ui.input', { plugin: SELF, element: /^mp-in-.+$/ }, async ($, e, next) => {
    if (e.kind !== 'submit') return next(e)
    const [, name, i] = /^mp-in-(.+)-(\d+)$/.exec(e.element) ?? []
    const field = sheetOf(name ?? '')?.fields?.[Number(i)]
    const text = e.value.trim()
    if (!field || !text) return { element: e.element, value: e.value }
    const args = `${field.prefix} ${text}`
    try {
      const r = await $.command.run({ command: field.command, args })
      note = oneLine(r?.text, 260)
    } catch (err) {
      note = `Could not run /${field.command} ${args}: ${oneLine(err instanceof Error ? err.message : err, 160)}`
    }
    $.ui.invalidate('ui.render')
    return { element: e.element, value: e.value }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e, next) => {
    try {
      const ui = $.ui.resolve(e) as Parts
      const cols = Math.max(24, e.props.bodyColumns)
      const [seen, off] = await Promise.all([seenList($), offList($)])
      const names = [...new Set([...Object.keys(dirs), ...seen.map(m => m.name), ...off])].filter(n => n !== SELF)
      const sheet = configuring ? sheetOf(configuring) : undefined
      return sheet ? sheetView(ui, sheet, cols, names) : listView(ui, names, off, cols)
    } catch {
      return next(e)
    }
  })
}
