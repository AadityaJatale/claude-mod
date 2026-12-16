// What the Switchboard knows about each mod: a title, a line on what it does, its commands, and for some
// a settings page whose buttons run the mod's own commands, so every setting still lives in that mod.

export type ModInfo = { title: string; what: string; tip: string }
export type Action = { label: string; command: string; args?: string }
export type Group = { name: string; actions: Action[] }
/** A text field: Enter runs `/<command> <prefix> <typed text>`. */
export type Field = { label: string; placeholder: string; command: string; prefix: string }
export type Sheet = { name: string; short: string; groups: Group[]; fields?: Field[] }

export const INFO: Record<string, ModInfo> = {
  'token-guard': { title: 'Token Guard', what: 'Blocks wasteful reads, trims long output, caps searches', tip: '/token-guard-spend, /token-guard, /token-guard-overhead' },
  effortless: { title: 'Model & Effort', what: 'Picks model and effort for the main chat and subagents', tip: '/model-effort main|helpers cheap|balanced|smart' },
  'prompt-shaper': { title: 'Prompt Shaper', what: 'Turns a long typed prompt into a clear brief before it is sent', tip: '/prompt-shaper auto|ask|off|undo|words <n>' },
  'progress-bars': { title: 'Progress Bars', what: 'A bar above the prompt for each prompt, with time and tokens, kept after the answer', tip: '/progress-bars on|off|clear|max <n>' },
  'theme-studio': { title: 'Theme Studio', what: 'Changes the look: backdrop, colours and spinner', tip: '/theme-studio <theme> | off' },
  'saved-corrections': { title: 'Saved Corrections', what: 'Keeps your corrections as lasting rules', tip: '/corrections' },
  filetree: { title: 'File Tree', what: 'File tree pane with git status and Claude activity', tip: '/file-tree' },
  'chat-handoff': { title: 'Chat Handoff', what: 'Moves a long chat to a fresh one with a summary', tip: '/chat-handoff-refresh' },
  'privacy-mask': { title: 'Privacy Mask', what: 'Hides emails, phone numbers and keys on screen', tip: '/privacy-mask' },
}

const levels = (which: 'main' | 'helpers'): Action[] =>
  ['Cheap', 'Balanced', 'Smart'].map(l => ({ label: l, command: 'model-effort', args: `${which} ${l.toLowerCase()}` }))

/** Settings pages, in the order the Switchboard lists them. */
export const SHEETS: readonly Sheet[] = [
  {
    name: 'token-guard',
    short: 'Guard',
    groups: [
      { name: 'Reports', actions: [{ label: 'Spend', command: 'token-guard-spend' }, { label: 'Overhead', command: 'token-guard-overhead' }] },
      { name: 'Your lists', actions: [{ label: 'Show', command: 'token-guard', args: 'list' }] },
    ],
    fields: [
      { label: 'Block a file', placeholder: 'path, *.ext or name, e.g. *.csv', command: 'token-guard', prefix: 'block' },
      { label: 'Block a command', placeholder: 'a risky command, e.g. rm -rf', command: 'token-guard', prefix: 'danger' },
      { label: 'Protect a path', placeholder: 'path, e.g. src/config', command: 'token-guard', prefix: 'protect' },
      { label: 'Remove an entry', placeholder: 'kind then entry, e.g. block *.csv', command: 'token-guard', prefix: 'remove' },
    ],
  },
  {
    name: 'prompt-shaper',
    short: 'Shaper',
    groups: [
      { name: 'Mode', actions: ['Auto', 'Ask', 'Off'].map(l => ({ label: l, command: 'prompt-shaper', args: l.toLowerCase() })) },
      { name: 'Last prompt', actions: [{ label: 'Undo the shaping', command: 'prompt-shaper', args: 'undo' }] },
    ],
    fields: [{ label: 'Shape prompts of at least', placeholder: 'words, 20 or more, e.g. 100', command: 'prompt-shaper', prefix: 'words' }],
  },
  {
    name: 'progress-bars',
    short: 'Progress',
    groups: [
      { name: 'Bars', actions: [{ label: 'Show', command: 'progress-bars', args: 'on' }, { label: 'Hide', command: 'progress-bars', args: 'off' }, { label: 'Clear all', command: 'progress-bars', args: 'clear' }] },
      { name: 'Helper agent rows', actions: [{ label: 'Fold or show', command: 'progress-bars', args: 'agents' }] },
      { name: 'Finished bars', actions: [{ label: 'Close on next prompt or keep', command: 'progress-bars', args: 'autoclose' }] },
    ],
    fields: [{ label: 'How many bars stay', placeholder: '1 to 8, e.g. 5', command: 'progress-bars', prefix: 'max' }],
  },
  {
    name: 'effortless',
    short: 'Model',
    groups: [
      { name: 'Main chat', actions: levels('main') },
      { name: 'Subagents', actions: levels('helpers') },
      { name: 'Auto', actions: [{ label: 'On', command: 'model-effort', args: 'auto on' }, { label: 'Off', command: 'model-effort', args: 'auto off' }] },
    ],
  },
  {
    name: 'theme-studio',
    short: 'Theme',
    groups: [
      {
        name: 'Theme',
        actions: [
          ['7Span', '7span'],
          ['Crimson Forge', 'crimson-forge'],
          ['Code Rain', 'code-rain'],
          ['Neon Night', 'neon-night'],
          ['Deep Space', 'deep-space'],
          ['Paper Light', 'paper-light'],
        ].map(([label, id]) => ({ label: label!, command: 'theme-studio', args: id! })),
      },
      { name: 'Back to normal', actions: [{ label: 'Off', command: 'theme-studio', args: 'off' }] },
    ],
  },
]

export const sheetOf = (name: string) => SHEETS.find(s => s.name === name)

export function titleOf(name: string): string {
  return INFO[name]?.title ?? name.split(/[-_]+/).filter(Boolean).map(w => w[0]!.toUpperCase() + w.slice(1)).join(' ')
}

/** Mods with a settings page first, in the pages' order, then the rest A to Z. */
export function order(names: readonly string[]): { configurable: string[]; plain: string[] } {
  const rank = (n: string) => SHEETS.findIndex(s => s.name === n)
  const configurable = names.filter(n => rank(n) >= 0).sort((a, b) => rank(a) - rank(b))
  const plain = names.filter(n => rank(n) < 0).sort((a, b) => titleOf(a).localeCompare(titleOf(b)))
  return { configurable, plain }
}

/** hooks.json for a mod switched off: it loads with nothing in it. */
export const EMPTY_HOOKS = '{ "modules": [], "hooks": {} }\n'
