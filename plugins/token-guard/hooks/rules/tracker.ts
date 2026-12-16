import { norm } from './paths.ts'

type ReadRec = { mtimeMs: number; size: number; offset?: number; limit?: number; turn: number; full: boolean }

export type Stats = {
  readsBlocked: number
  dupBlocked: number
  dangerAsked: number
  dangerBlocked: number
  trimmedCalls: number
  linesTrimmed: number
}

const zeroStats = (): Stats => ({ readsBlocked: 0, dupBlocked: 0, dangerAsked: 0, dangerBlocked: 0, trimmedCalls: 0, linesTrimmed: 0 })

// What this session has read and edited. Pure data, no engine calls, so it is
// testable and a hot reload (which empties it) can only cause a missed warning,
// never a false one.
export class Tracker {
  turn = 0
  prompts = 0
  lastActivity = 0
  stats: Stats = zeroStats()
  readCounts = new Map<string, number>() // whole session, survives compaction
  editedCount = new Set<string>()
  private reads = new Map<string, ReadRec[]>() // what is in context right now
  private deniedOnce = new Set<string>()

  // After /compact, /clear or a rewind the old reads are no longer in context.
  forgetContext(): void {
    this.reads.clear()
    this.deniedOnce.clear()
  }

  recordRead(path: string, mtimeMs: number, size: number, offset?: number, limit?: number): void {
    const k = norm(path)
    this.readCounts.set(k, (this.readCounts.get(k) ?? 0) + 1)
    const full = offset == null && limit == null
    const list = this.reads.get(k) ?? []
    list.push({ mtimeMs, size, offset, limit, turn: this.turn, full })
    this.reads.set(k, list)
  }

  // Our own edits change the file, so what was read is stale.
  recordEdit(path: string): void {
    const k = norm(path)
    this.editedCount.add(k)
    this.reads.delete(k)
    this.deniedOnce.delete(k)
  }

  // A read is a duplicate when the same bytes (same mtime and size) were read
  // whole, or the same range, earlier. It is refused once per read: asking again
  // goes through, so a wrong guess can never loop.
  checkDuplicate(path: string, mtimeMs: number, size: number, offset?: number, limit?: number): { isDup: boolean; turn?: number } {
    const k = norm(path)
    const hit = (this.reads.get(k) ?? []).find(
      r => r.mtimeMs === mtimeMs && r.size === size && (r.full || (r.offset === offset && r.limit === limit)),
    )
    if (!hit) return { isDup: false }
    const key = `${k}|${offset ?? ''}|${limit ?? ''}`
    if (this.deniedOnce.has(key)) {
      this.deniedOnce.delete(key)
      return { isDup: false }
    }
    this.deniedOnce.add(key)
    return { isDup: true, turn: hit.turn }
  }

  rereads(): Array<[string, number]> {
    return [...this.readCounts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1])
  }
}

export function dupMessage(path: string, turn: number | undefined): string {
  const name = path.split(/[\\/]/).pop()
  return (
    `token-guard: ${name} was already read${turn === undefined ? '' : ` in turn ${turn}`} and is unchanged, so it is still in context. ` +
    `Use that copy, or read a specific range with offset/limit. Repeat the same read to override.`
  )
}
