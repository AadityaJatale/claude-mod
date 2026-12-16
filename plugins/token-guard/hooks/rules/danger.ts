import { CONFIG } from '../config.ts'
import { norm } from './paths.ts'

// Redirections that write nothing useful (2>&1, >/dev/null, >nul) are removed
// before looking for a write.
const NOISE_REDIRECT = /\d?>&\d|\d?>>?\s*(\/dev\/null|nul)\b/gi

const WRITES =
  /(^|[\s;&|(])(rm|rmdir|rd|del|erase|mv|move|ren|rename|move-item|remove-item|ri|set-content|add-content|out-file|clear-content|truncate|tee|cp|copy|copy-item|xcopy|robocopy|sqlite3|python3?|py|node|sed\s+-i|git\s+(checkout|restore|clean|reset|stash|rm|mv))\b|>/i

const RULES: Array<[RegExp, string]> = [
  [/(^|[\s;&|(])rm\s+(?:[^;&|\n]*\s)?(-[a-z]*r[a-z]*|--recursive)(\s|$)/i, 'recursive rm'],
  [/(remove-item|(^|[\s;&|(])(ri|rm|del|erase|rmdir))\b[^;&|\n]*\s-recurse\b/i, 'Remove-Item -Recurse'],
  [/(^|[\s;&|(])(rmdir|rd|del|erase)\s+[^;&|\n]*\/s\b/i, 'recursive delete (/s)'],
  [/\bgit\s+(?:-\w+\s+\S+\s+)*reset\s+(?:[^;&|\n]*\s)?--hard\b/i, 'git reset --hard'],
  [/\bgit\s+(?:-\w+\s+\S+\s+)*clean\b/i, 'git clean'],
]

export function touchesProtected(text: string, extra: readonly string[] = []): string | null {
  const t = norm(text)
  return [...CONFIG.protectedPaths, ...extra].find(p => t.includes(p)) ?? null
}

// Feature 5, shell commands. Returns why the command needs confirming, or null.
export type Extra = { danger?: readonly string[]; protect?: readonly string[] }

export function dangerOf(command: string, extra: Extra = {}): string | null {
  for (const [re, why] of RULES) if (re.test(command)) return why
  const lower = command.toLowerCase()
  const mine = (extra.danger ?? []).find(t => lower.includes(t))
  if (mine) return `your danger list matches "${mine}"`
  const cleaned = command.replace(NOISE_REDIRECT, ' ')
  const hit = touchesProtected(cleaned, extra.protect)
  if (hit && WRITES.test(cleaned)) return `it changes ${hit}`
  return null
}

// Feature 5, Write/Edit/NotebookEdit.
export function dangerOfPath(filePath: string, extra: Extra = {}): string | null {
  const hit = touchesProtected(filePath, extra.protect)
  return hit ? `it edits ${hit}` : null
}
