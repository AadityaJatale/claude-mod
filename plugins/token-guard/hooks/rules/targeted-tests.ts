// Phase 4: targeted tests (opt-in). After an edit, find the one test file that
// matches the edited file, run only it, and keep only the failing lines. Pure functions.
import { norm } from './paths.ts'

export type Runner = 'pytest' | 'vitest' | 'jest' | 'node'

const dirOf = (p: string) => p.slice(0, Math.max(p.lastIndexOf('/'), 0))
const j = (d: string, f: string) => (d ? `${d}/${f}` : f)
const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1)

export function isTestFile(path: string): boolean {
  const b = baseOf(path.replace(/\\/g, '/')).toLowerCase()
  return /^test_.*\.py$|_test\.py$|\.(test|spec)\.[cm]?[jt]sx?$/.test(b)
}

// Candidate test files for an edited source file, nearest first. Paths keep the
// caller's spelling (forward slashes), so the result can be stat-ed directly.
export function testCandidates(edited: string): string[] {
  const p = edited.replace(/\\/g, '/')
  if (isTestFile(p)) return [p] // editing a test runs that test
  const dir = dirOf(p)
  const base = baseOf(p)
  const m = /^(.*)\.(py|[cm]?[jt]sx?)$/i.exec(base)
  if (!m) return []
  const [, stem, ext] = m
  const up = dirOf(dir)
  if (ext.toLowerCase() === 'py') {
    return [j(dir, `test_${stem}.py`), j(dir, `tests/test_${stem}.py`), j(up, `tests/test_${stem}.py`), j(dir, `${stem}_test.py`)]
  }
  return [j(dir, `${stem}.test.${ext}`), j(dir, `${stem}.spec.${ext}`), j(dir, `__tests__/${stem}.test.${ext}`), j(up, `tests/${stem}.test.${ext}`), j(up, `tests/${stem}.spec.${ext}`)]
}

export function runnerFor(testFile: string, pkgJson?: string): Runner | null {
  if (/\.py$/i.test(testFile)) return 'pytest'
  const deps = pkgJson ?? ''
  if (/"vitest"/.test(deps)) return 'vitest'
  if (/"jest"/.test(deps)) return 'jest'
  if (/\.(test|spec)\.[cm]?[jt]s$/.test(testFile)) return 'node'
  return null
}

export function commandFor(runner: Runner, testFile: string): string[] {
  switch (runner) {
    case 'pytest': return ['python', '-m', 'pytest', '-q', '--tb=line', '-x', '--no-header', testFile]
    case 'vitest': return ['npx', '--no-install', 'vitest', 'run', '--reporter=dot', testFile]
    case 'jest': return ['npx', '--no-install', 'jest', '--silent', testFile]
    case 'node': return ['node', '--test', testFile]
  }
}

const FAIL_LINE = /fail|error|assert|expected|received|traceback|exception|✗|✘|×|not ok|^E\s/i
const MAX_LINES = 15

// A one-block summary: pass/fail headline plus at most 15 failing lines.
export function summarizeRun(testFile: string, exitCode: number, out: string): string {
  const name = baseOf(norm(testFile))
  // eslint-disable-next-line no-control-regex
  const lines = out.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '').split(/\r?\n/).map(l => l.trimEnd()).filter(Boolean)
  if (exitCode === 0) {
    const tail = lines.filter(l => /pass|passed|ok\b/i.test(l)).slice(-1)[0] ?? 'all passed'
    return `[token-guard tests] ${name}: PASS (${tail.trim().slice(0, 100)})`
  }
  const fails = lines.filter(l => FAIL_LINE.test(l))
  const shown = (fails.length ? fails : lines.slice(-MAX_LINES)).slice(0, MAX_LINES)
  const more = fails.length > MAX_LINES ? `\n  … ${fails.length - MAX_LINES} more failing lines` : ''
  return `[token-guard tests] ${name}: FAIL (exit ${exitCode})\n${shown.map(l => '  ' + l.slice(0, 200)).join('\n')}${more}`
}
