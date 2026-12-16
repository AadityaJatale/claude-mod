import { CONFIG } from '../config.ts'

const NOISY =
  /(^|[\s;&|(])((python3?|py)\s+-m\s+)?(pytest|pip3?\s+install|uv\s+pip|npm\s+(run|install|i|ci|test)|pnpm|yarn|next\s+build|vite\s+build|webpack|tsc|scrapy|playwright)\b|crawl|scrape/i

export const isNoisy = (command: string): boolean => NOISY.test(command)

// Pytest: -q and --tb=line keep one line per failure plus the summary.
// A command that already picks its own verbosity is left alone.
export function rewritePytest(command: string): string {
  if (!/\bpytest(?=\s|$)/.test(command)) return command
  if (/(^|\s)(-v+|-s|--pdb|--trace|--co|--collect-only|--tb[= ]\S+)(\s|$)/.test(command)) return command
  const hasQ = /(^|\s)-q+(\s|$)/.test(command)
  return command.replace(/\bpytest(?=\s|$)/, hasQ ? 'pytest --tb=line' : 'pytest -q --tb=line')
}

// Any line matching this is kept, always. Errors must never be hidden.
const ERROR_LINE =
  /error|fail|fatal|exception|traceback|panic|denied|assertion|critical|cannot|unable to|not found|timed? ?out|exit(ed)? (code|with)|npm err|killed|out of memory|\boom\b|segfault|segmentation fault|rate.?limit|too many requests|no space left|permission|refused|unreachable|aborted|blocked|captcha|forbidden|unauthori[sz]ed|(http|status|code)\W{0,3}[45]\d\d\b|^E\s|✗|✘|✖|❌/i

const TRACEBACK = /^traceback \(most recent call last\)/i

// Pure noise: colour codes, carriage-return redraws, progress bars.
const ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]/g
const BAR = /(\d+(\.\d+)?%\s*[|\[#=\-> ]{3,})|([|\[]?[#=\-> █▏▎▍▌▋▊▉━╸╺]{8,}[|\]]?\s*\d+(\.\d+)?\s*(%|\/|[kmg]?b\b))|^[\s━╸╺█#=\-]{12,}$/i

const MARK = "[token-guard:"

export type Trimmed = { text: string; removed: number; changed: boolean }

function clean(lines: string[]): string[] {
  const out: string[] = []
  for (let raw of lines) {
    if (raw.includes("\r")) raw = raw.split("\r").filter(Boolean).pop() ?? ""
    const l = raw.replace(ANSI, "")
    if (BAR.test(l) && !ERROR_LINE.test(l)) continue
    if (l.trim() === "" && out.length && out[out.length - 1]!.trim() === "") continue
    out.push(l)
  }
  return out
}

const template = (l: string) =>
  l.replace(/https?:\/\/\S+/g, "<url>").replace(/0x[0-9a-f]+|[0-9a-f]{8,}/gi, "<h>").replace(/\d+/g, "<n>")

// Runs of 5+ lines with the same shape (crawl logs, "Downloading x", "Collecting y")
// become first line, a count, last line. An error line is never collapsed.
function collapse(lines: string[]): string[] {
  const out: string[] = []
  let i = 0
  while (i < lines.length) {
    const l = lines[i]!
    if (ERROR_LINE.test(l) || l.trim() === "") {
      out.push(l)
      i++
      continue
    }
    const tpl = template(l)
    let j = i + 1
    while (j < lines.length && !ERROR_LINE.test(lines[j]!) && template(lines[j]!) === tpl) j++
    const n = j - i
    if (n >= 5) {
      out.push(l, MARK + " " + (n - 2) + " similar lines like the one above]", lines[j - 1]!)
    } else for (let k = i; k < j; k++) out.push(lines[k]!)
    i = j
  }
  return out
}

function headTailErrors(lines: string[]): string[] {
  const n = lines.length
  const keep = new Array<boolean>(n).fill(false)
  for (let i = 0; i < Math.min(CONFIG.trimKeepHead, n); i++) keep[i] = true
  for (let i = Math.max(0, n - CONFIG.trimKeepTail); i < n; i++) keep[i] = true
  for (let i = 0; i < n; i++) {
    const line = lines[i]!
    if (line.startsWith(MARK)) { keep[i] = true; continue }
    if (!ERROR_LINE.test(line)) continue
    keep[i] = true
    if (i > 0) keep[i - 1] = true
    for (let k = 1; k <= 2 && i + k < n; k++) keep[i + k] = true
    if (TRACEBACK.test(line.trim())) {
      let j = i + 1
      while (j < n && /^\s/.test(lines[j]!)) keep[j++] = true
      if (j < n) keep[j] = true
    }
  }
  const out: string[] = []
  let gap = 0
  const flush = () => {
    if (gap > 0) out.push(MARK + " " + gap + " lines hidden, none look like errors]")
    gap = 0
  }
  for (let i = 0; i < n; i++) {
    if (keep[i]) { flush(); out.push(lines[i]!) } else gap++
  }
  flush()
  return out
}

// 1) strip pure noise, 2) collapse repeated shapes, 3) only if still long,
// keep head, tail and every error line with context.
export function trimOutput(text: string): Trimmed {
  const endsNl = text.endsWith("\n")
  const original = (endsNl ? text.slice(0, -1) : text).split("\n")
  let lines = clean(original)
  if (lines.length > CONFIG.trimMinLines) lines = collapse(lines)
  if (lines.length > CONFIG.trimMinLines) lines = headTailErrors(lines)
  const body = lines.join("\n") + (endsNl ? "\n" : "")
  const real = lines.filter(l => !l.startsWith(MARK)).length
  const removed = Math.max(0, original.length - real)
  return body === text ? { text, removed: 0, changed: false } : { text: body, removed, changed: true }
}
