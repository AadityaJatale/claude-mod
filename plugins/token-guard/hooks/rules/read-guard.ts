import { CONFIG } from '../config.ts'
import { extOf, splitPath } from './paths.ts'
import { matchesBlock } from './user-list.ts'

const HINT: Record<string, string> = {
  pdf: 'Use the pdf skill, or Read with pages (e.g. "1-5").',
  parquet: 'Query it with a short script and print a summary.',
  sqlite: 'Query it with sqlite3/python and print a few rows.',
  sqlite3: 'Query it with sqlite3/python and print a few rows.',
  db: 'Query it with sqlite3/python and print a few rows.',
}

// Feature 1. Returns a deny message, or null to let the read through.
export function readGuard(filePath: string, o: { pages?: string } = {}, userBlock: readonly string[] = []): string | null {
  const parts = splitPath(filePath)
  const name = parts[parts.length - 1] ?? ''
  const dirs = parts.slice(0, -1)
  const ext = extOf(name)

  const mine = userBlock.find(e => matchesBlock(e, parts))
  if (mine) return `token-guard: ${mine} is on your block list. Ask the user if you really need it.`

  const dir = CONFIG.blockedDirs.find(d => dirs.includes(d))
  if (dir) {
    return `token-guard: ${dir}/ is blocked (huge, low value). Grep/Glob it, or ask the user for the exact file.`
  }
  if (ext === 'pdf' && o.pages) return null
  if ((CONFIG.blockedExts as readonly string[]).includes(ext)) {
    return `token-guard: .${ext} is blocked for Read. ${HINT[ext] ?? 'Extract what you need with a script.'}`
  }
  return null
}
