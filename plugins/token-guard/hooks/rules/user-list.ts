import { norm } from './paths.ts'

// The user's own additions, kept in $.store and edited with /token-guard.
//   block   files the AI may not Read: "*.csv", "data/raw", "secrets"
//   danger  text that, found in a shell command, asks first: "docker system prune"
//   protect paths that any change to asks first: "data/final"
export type UserLists = { block: string[]; danger: string[]; protect: string[] }
export type Kind = keyof UserLists
export const KINDS: readonly Kind[] = ['block', 'danger', 'protect']
export const STORE_KEY = 'user-lists'
const MAX_ENTRIES = 200
const MAX_LEN = 200

export const emptyLists = (): UserLists => ({ block: [], danger: [], protect: [] })

// Anything read back from the store is untrusted: keep only short strings.
export function sanitize(v: unknown): UserLists {
  const out = emptyLists()
  if (!v || typeof v !== 'object') return out
  for (const k of KINDS) {
    const a = (v as Record<string, unknown>)[k]
    if (Array.isArray(a)) {
      out[k] = a.filter((x): x is string => typeof x === 'string' && x !== '' && x.length <= MAX_LEN).slice(0, MAX_ENTRIES)
    }
  }
  return out
}

export function normalizeEntry(kind: Kind, raw: string): string {
  let s = raw.trim().replace(/^["']|["']$/g, '').trim()
  if (kind === 'danger') return s.toLowerCase()
  s = norm(s).replace(/^\.\//, '').replace(/\/+$/, '')
  return s
}

// ---- matching, used by the rules -------------------------------------------

// "*.csv" / ".csv" -> extension; "a/b" -> path segments anywhere; "name" -> any segment.
export function matchesBlock(entry: string, parts: string[]): boolean {
  if (/^\*?\.[^/]+$/.test(entry)) {
    const ext = entry.replace(/^\*?\./, '')
    const name = parts[parts.length - 1] ?? ''
    return name.endsWith('.' + ext)
  }
  const segs = entry.split('/').filter(Boolean)
  if (segs.length === 0) return false
  for (let i = 0; i + segs.length <= parts.length; i++) {
    if (segs.every((s, j) => parts[i + j] === s)) return true
  }
  return false
}

// ---- the /token-guard command ------------------------------------------------------

export const GUARD_HELP = [
  '/token-guard                      show your lists',
  '/token-guard block <path|*.ext|name>   the AI may not Read it (e.g. data/raw, *.csv, secrets)',
  '/token-guard danger <text>        ask before any shell command containing <text>',
  '/token-guard protect <path>       ask before any change to <path>',
  '/token-guard remove <block|danger|protect> <entry>',
  '/token-guard tests [on|off]  targeted tests: after an edit, run only the matching test file (off by default)',
  '/token-guard agents [on|off] cheap-search (Haiku) and test-runner (Sonnet) subagent types (off by default)',
].join('\n')

export function formatLists(l: UserLists): string {
  const show = (title: string, a: string[]) => `${title}: ${a.length ? a.join(', ') : '(none)'}`
  return [show('block', l.block), show('danger', l.danger), show('protect', l.protect)].join('\n')
}

export function runGuardCommand(args: string, lists: UserLists): { text: string; lists: UserLists } {
  const [sub = '', ...rest] = args.trim().split(/\s+/).filter(Boolean)
  const next: UserLists = { block: [...lists.block], danger: [...lists.danger], protect: [...lists.protect] }

  if (sub === '' || sub === 'list') return { text: formatLists(lists), lists }

  if ((KINDS as readonly string[]).includes(sub)) {
    const kind = sub as Kind
    const entry = normalizeEntry(kind, rest.join(' '))
    if (!entry) return { text: `Nothing to add.\n${GUARD_HELP}`, lists }
    if (entry.length > MAX_LEN) return { text: 'Entry too long (200 characters max).', lists }
    if (next[kind].includes(entry)) return { text: `${kind}: "${entry}" is already on your list.`, lists }
    if (next[kind].length >= MAX_ENTRIES) return { text: `${kind}: list is full (${MAX_ENTRIES}).`, lists }
    next[kind].push(entry)
    return { text: `Added to ${kind}: ${entry}`, lists: next }
  }

  if (sub === 'remove') {
    const [kind, ...entryParts] = rest
    if (!kind || !(KINDS as readonly string[]).includes(kind)) return { text: GUARD_HELP, lists }
    const k = kind as Kind
    const entry = normalizeEntry(k, entryParts.join(' '))
    if (!next[k].includes(entry)) return { text: `${k}: "${entry}" is not on your list.`, lists }
    next[k] = next[k].filter(x => x !== entry)
    return { text: `Removed from ${k}: ${entry}`, lists: next }
  }

  return { text: GUARD_HELP, lists }
}
