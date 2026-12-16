// Run: node --test "tests/*.spec.ts"   (Node 22.18+, runs TypeScript directly)
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { dangerOf, dangerOfPath } from '../hooks/rules/danger.ts'
import { readGuard } from '../hooks/rules/read-guard.ts'
import { isNoisy, rewritePytest, trimOutput } from '../hooks/rules/trim.ts'

// ---- Feature 1: read guard -------------------------------------------------
test('read guard blocks raw/, node_modules, .next on Windows and macOS paths', () => {
  for (const p of [
    'F:\\proj\\raw\\2024\\a.html',
    'F:\\proj\\data\\RAW\\a.json',
    '/Users/me/proj/raw/a.html',
    'raw/a.txt',
    'C:\\proj\\node_modules\\react\\index.js',
    '/Users/me/proj/node_modules/react/index.js',
    'F:\\site\\.next\\server\\app.js',
    '/Users/me/site/.next/cache/x',
  ]) assert.ok(readGuard(p), p)
})
test('read guard blocks binary/data extensions, case-insensitive', () => {
  for (const p of ['a.parquet', 'F:\\d\\W.SQLITE', '/x/y.sqlite3', 'a.db', 'F:\\d\\Doc.PDF', 'a.zip', 'a.tar', 'a.gz', 'a.7z'])
    assert.ok(readGuard(p), p)
})
test('read guard lets normal files through', () => {
  for (const p of ['F:\\proj\\src\\app.py', '/Users/me/proj/README.md', 'F:\\proj\\rawdata.py', 'F:\\proj\\drawer\\a.ts', 'notes.txt', 'data.json'])
    assert.equal(readGuard(p), null, p)
})
test('a PDF read with pages is allowed, without pages is blocked', () => {
  assert.equal(readGuard('a.pdf', { pages: '1-3' }), null)
  assert.ok(readGuard('a.pdf'))
})
test('a raw/ dir inside node_modules path is still blocked once', () => {
  assert.match(readGuard('x/node_modules/raw/a.js')!, /token-guard/)
})

// ---- Feature 3: output trimmer --------------------------------------------
test('pytest gets -q --tb=line, unless the user chose verbosity', () => {
  assert.equal(rewritePytest('pytest tests/'), 'pytest -q --tb=line tests/')
  assert.equal(rewritePytest('python -m pytest tests/x.py'), 'python -m pytest -q --tb=line tests/x.py')
  assert.equal(rewritePytest('pytest -q tests/'), 'pytest --tb=line -q tests/')
  assert.equal(rewritePytest('pytest -vv'), 'pytest -vv')
  assert.equal(rewritePytest('pytest --tb=long'), 'pytest --tb=long')
  assert.equal(rewritePytest('pytest -s'), 'pytest -s')
  assert.equal(rewritePytest('pytest --pdb'), 'pytest --pdb')
  assert.equal(rewritePytest('cat pytest.ini'), 'cat pytest.ini')
  assert.equal(rewritePytest('cd x && pytest'), 'cd x && pytest -q --tb=line')
  assert.equal(rewritePytest('ls'), 'ls')
})
test('noisy command detection', () => {
  for (const c of ['pytest', 'npm run build', 'npm install', 'next build', 'pip install -r r.txt', 'python crawl.py', 'python -m pytest', 'pnpm i', 'python scrape_all.py'])
    assert.equal(isNoisy(c), true, c)
  for (const c of ['ls', 'git status', 'cat a.txt', 'python app.py'])
    assert.equal(isNoisy(c), false, c)
})
const lines = (n: number, f = (i: number) => `line ${i}`) => Array.from({ length: n }, (_, i) => f(i)).join("\n") + "\n"
const distinct = (i: number) => `step ${i} ${["alpha", "beta", "gamma", "delta", "omega"][i % 5]}${"x".repeat(i % 7)} word${"y".repeat(i % 3)}`

test("short output is untouched", () => {
  const t = lines(100)
  assert.deepEqual(trimOutput(t), { text: t, removed: 0, changed: false })
})
test("long uniform output collapses to first, count, last", () => {
  const r = trimOutput(lines(500))
  assert.ok(r.removed > 400)
  assert.ok(r.text.includes("line 0\n"))
  assert.ok(r.text.includes("line 499\n"))
  assert.match(r.text, /\[token-guard: 498 similar lines/)
  assert.ok(r.text.split("\n").length < 10)
})
test("long varied output keeps head, last 40 lines, hides the middle", () => {
  const t = lines(500, distinct)
  const r = trimOutput(t)
  assert.ok(r.removed > 300)
  assert.ok(r.text.includes(distinct(0) + "\n"))
  assert.ok(r.text.includes(distinct(499) + "\n"))
  assert.ok(r.text.includes(distinct(465) + "\n"))
  assert.ok(!r.text.includes(distinct(250) + "\n"))
  assert.match(r.text, /\[token-guard: \d+ lines hidden/)
  assert.ok(r.text.endsWith("\n"))
})
test("NEVER hides an error line, wherever it is", () => {
  const errs = ["ERROR: could not build wheel", "FAILED tests/a.py::t - AssertionError", "npm ERR! code ELIFECYCLE", "Fatal: out of memory", "E   assert 1 == 2", "Connection timed out", "ModuleNotFoundError: no module named x", "build failed ✗", "Killed", "page blocked by captcha", "HTTP 429 slow down", "No space left on device", "Segmentation fault (core dumped)", "status: 503"]
  for (const e of errs) {
    for (const mk of [(i: number) => (i === 200 ? e : "ok " + i), (i: number) => (i === 200 ? e : distinct(i))]) {
      const r = trimOutput(lines(400, mk))
      assert.ok(r.text.includes(e), e)
      assert.ok(r.removed > 250, e)
    }
  }
})
test("an error inside a repeated run splits the run, nothing lost", () => {
  const r = trimOutput(lines(300, i => (i === 150 ? "GET /x failed 500" : `GET /page/${i} ok`)))
  assert.ok(r.text.includes("GET /x failed 500"))
  assert.ok(r.text.includes("GET /page/0 ok"))
  assert.ok(r.text.includes("GET /page/299 ok"))
})
test("many errors are all kept", () => {
  const t = lines(600, i => (i % 50 === 7 ? `error number ${i}` : distinct(i)))
  const r = trimOutput(t)
  for (let i = 7; i < 600; i += 50) assert.ok(r.text.includes(`error number ${i}\n`), String(i))
})
test("error context: one line before, two after", () => {
  const r = trimOutput(lines(400, i => (i === 200 ? "boom: fatal" : distinct(i))))
  for (const k of [199, 201, 202]) assert.ok(r.text.includes(distinct(k) + "\n"), String(k))
})
test("a whole traceback and its exception line survive", () => {
  const tb = ["Traceback (most recent call last):", "  File \"a.py\", line 3, in <module>", "    main()", "  File \"b.py\", line 9, in main", "    1/0", "ZeroDivisionError: division by zero"]
  const r = trimOutput(lines(300, i => (i >= 100 && i < 106 ? tb[i - 100]! : distinct(i))))
  for (const l of tb) assert.ok(r.text.includes(l), l)
})
test("ANSI colours, CR progress redraws and progress bars are stripped", () => {
  const t = "\x1b[32mok\x1b[0m start\n" + "50%|█████     | 5/10\rdone 10/10\n" + "━━━━━━━━━━━━━━━━━━━━ 3.2/3.2 MB\n" + "end\n"
  const r = trimOutput(t)
  assert.equal(r.text, "ok start\ndone 10/10\nend\n")
  assert.equal(r.changed, true)
})
test("an error on a progress line is not stripped", () => {
  const r = trimOutput("━━━━━━━━━━━━━━━━━━━━ 1.0/3.2 MB failed to download\nx\n")
  assert.ok(r.text.includes("failed to download"))
})
test("output with no trailing newline keeps its shape", () => {
  const t = lines(300, distinct).slice(0, -1)
  assert.ok(!trimOutput(t).text.endsWith("\n"))
})

// ---- Feature 5: danger check ----------------------------------------------
test('dangerous commands are flagged', () => {
  for (const c of [
    'rm -rf build', 'rm -r dist', 'rm -fr x', 'rm -Rf x', 'rm -f -r x', 'rm --recursive x', 'cd x && rm -rf .',
    'Remove-Item -Recurse -Force C:\\x', 'Remove-Item C:\\x -Recurse', 'ri -Recurse x', 'rm x -Recurse',
    'rmdir /s /q build', 'rd /s /q build', 'del /s *.tmp',
    'git reset --hard', 'git reset --hard HEAD~1', 'git reset HEAD --hard', 'git -C repo reset --hard',
    'git clean -fd', 'git clean -fdx', 'git -C x clean -n',
  ]) assert.ok(dangerOf(c), c)
})
test('safe commands are not flagged', () => {
  for (const c of [
    'rm file.txt', 'rm -f file.txt', 'rm --force x', 'ls -la', 'git status', 'git reset --soft HEAD~1', 'git reset file.txt',
    'git diff', 'Remove-Item a.txt', 'npm run build', 'pytest -q', 'firm -rf', 'grep -r foo .', 'cat x | grep rm',
  ]) assert.equal(dangerOf(c), null, c)
})
test('protected paths: writes ask, reads do not', () => {
  assert.ok(dangerOf('rm data/latest/a.json'))
  assert.ok(dangerOf('mv data\\latest data\\old'))
  assert.ok(dangerOf('python crawl.py data/latest'))
  assert.ok(dangerOf('sqlite3 work/Work.sqlite "delete from t"'))
  assert.ok(dangerOf('echo hi > F:\\proj\\work\\Work.sqlite'))
  assert.ok(dangerOf('Set-Content data\\latest\\x.json "{}"'))
  assert.ok(dangerOf('cp new.db work/work.sqlite'))
  assert.equal(dangerOf('ls data/latest'), null)
  assert.equal(dangerOf('dir data\\latest'), null)
  assert.equal(dangerOf('cat data/latest/a.json'), null)
  assert.equal(dangerOf('ls data/latest 2>&1'), null)
  assert.equal(dangerOf('ls data/latest > /dev/null'), null)
  assert.equal(dangerOf('ls work/Work.sqlite 2>nul'), null)
  assert.equal(dangerOf('ls data/other'), null)
})
test('Write/Edit of protected files ask', () => {
  assert.ok(dangerOfPath('F:\\proj\\data\\latest\\a.json'))
  assert.ok(dangerOfPath('/Users/me/proj/work/Work.sqlite'))
  assert.equal(dangerOfPath('F:\\proj\\src\\a.py'), null)
})

// ---- User lists (/token-guard) ---------------------------------------------------
import { emptyLists, matchesBlock, runGuardCommand, sanitize } from '../hooks/rules/user-list.ts'

test('/token-guard block adds, dedupes, removes, lists', () => {
  let r = runGuardCommand('block data\\Raw\\', emptyLists())
  assert.deepEqual(r.lists.block, ['data/raw'])
  r = runGuardCommand('block "./data/raw/"', r.lists)
  assert.match(r.text, /already/)
  r = runGuardCommand('block *.CSV', r.lists)
  assert.deepEqual(r.lists.block, ['data/raw', '*.csv'])
  assert.match(runGuardCommand('', r.lists).text, /block: data\/raw, \*\.csv/)
  r = runGuardCommand('remove block data/raw', r.lists)
  assert.deepEqual(r.lists.block, ['*.csv'])
  assert.match(runGuardCommand('remove block nope', r.lists).text, /not on your list/)
})
test('/token-guard danger and protect', () => {
  let r = runGuardCommand('danger Docker System Prune', emptyLists())
  assert.deepEqual(r.lists.danger, ['docker system prune'])
  r = runGuardCommand('protect F:\\proj\\Data\\Final', r.lists)
  assert.deepEqual(r.lists.protect, ['f:/proj/data/final'])
})
test('/token-guard bad input shows help and changes nothing', () => {
  const l = emptyLists()
  assert.match(runGuardCommand('block', l).text, /Nothing to add/)
  assert.match(runGuardCommand('wat', l).text, /\/token-guard block/)
  assert.deepEqual(runGuardCommand('remove', l).lists, l)
})
test('store data is sanitized', () => {
  assert.deepEqual(sanitize(null), emptyLists())
  assert.deepEqual(sanitize({ block: ['a', 3, ''], danger: 'x', protect: ['p'] }), { block: ['a'], danger: [], protect: ['p'] })
})
test('user block entries: extension, path, name', () => {
  const p = (s: string) => s.toLowerCase().replace(/\\/g, '/').split('/').filter(Boolean)
  assert.equal(matchesBlock('*.csv', p('F:\\d\\a.CSV')), true)
  assert.equal(matchesBlock('.csv', p('/x/a.csv')), true)
  assert.equal(matchesBlock('*.csv', p('/x/a.csv.bak')), false)
  assert.equal(matchesBlock('data/raw', p('F:\\proj\\Data\\Raw\\a.txt')), true)
  assert.equal(matchesBlock('data/raw', p('/x/data/rawer/a.txt')), false)
  assert.equal(matchesBlock('secrets', p('/x/secrets/key.txt')), true)
  assert.equal(matchesBlock('secrets', p('/x/mysecrets/key.txt')), false)
})
test('user lists feed the read guard and danger check', () => {
  assert.ok(readGuard('F:\\p\\data\\raw\\a.txt', {}, ['data/raw']))
  assert.ok(readGuard('/x/a.csv', {}, ['*.csv']))
  assert.equal(readGuard('/x/a.txt', {}, ['*.csv']), null)
  assert.ok(dangerOf('docker system prune -a', { danger: ['docker system prune'] }))
  assert.equal(dangerOf('docker ps', { danger: ['docker system prune'] }), null)
  assert.ok(dangerOf('rm data/final/a', { protect: ['data/final'] }))
  assert.equal(dangerOf('ls data/final', { protect: ['data/final'] }), null)
  assert.ok(dangerOfPath('F:\\p\\data\\final\\a.csv', { protect: ['data/final'] }))
})

// ---- Feature 4: duplicate reads ---------------------------------------------
import { formatOverhead, tok } from '../hooks/rules/overhead.ts'
import { dupMessage, Tracker } from '../hooks/rules/tracker.ts'

test('a whole file read twice unchanged is a duplicate, once; then it passes', () => {
  const t = new Tracker()
  t.turn = 3
  t.recordRead('F:\\p\\a.py', 100, 500)
  t.turn = 5
  const d = t.checkDuplicate('f:/p/A.py', 100, 500)
  assert.deepEqual(d, { isDup: true, turn: 3 })
  assert.equal(t.checkDuplicate('F:\\p\\a.py', 100, 500).isDup, false) // repeat overrides
  assert.equal(t.checkDuplicate('F:\\p\\a.py', 100, 500).isDup, true) // and arms again
})
test('changed mtime or size is not a duplicate', () => {
  const t = new Tracker()
  t.recordRead('a.py', 100, 500)
  assert.equal(t.checkDuplicate('a.py', 101, 500).isDup, false)
  assert.equal(t.checkDuplicate('a.py', 100, 501).isDup, false)
})
test('ranged reads: same range is a duplicate, a different range is not', () => {
  const t = new Tracker()
  t.recordRead('a.py', 1, 9, 0, 100)
  assert.equal(t.checkDuplicate('a.py', 1, 9, 100, 100).isDup, false)
  assert.equal(t.checkDuplicate('a.py', 1, 9, 0, 100).isDup, true)
  assert.equal(t.checkDuplicate('a.py', 1, 9).isDup, false) // whole file was never read
})
test('a whole read covers later ranged reads', () => {
  const t = new Tracker()
  t.recordRead('a.py', 1, 9)
  assert.equal(t.checkDuplicate('a.py', 1, 9, 10, 20).isDup, true)
})
test('our own edit makes the earlier read stale', () => {
  const t = new Tracker()
  t.recordRead('a.py', 1, 9)
  t.recordEdit('A.py')
  assert.equal(t.checkDuplicate('a.py', 1, 9).isDup, false)
})
test('after compaction nothing counts as already read, but re-read counts stay', () => {
  const t = new Tracker()
  t.recordRead('a.py', 1, 9)
  t.recordRead('a.py', 1, 9)
  t.forgetContext()
  assert.equal(t.checkDuplicate('a.py', 1, 9).isDup, false)
  assert.deepEqual(t.rereads(), [['a.py', 2]])
})
test('duplicate message names the file and turn', () => {
  assert.match(dupMessage('F:\\p\\app.py', 4), /app\.py.*turn 4.*offset\/limit/s)
})

// ---- Fixed overhead (/token-guard-overhead) ------------------------------------
test('number formatting', () => {
  assert.equal(tok(850), '850')
  assert.equal(tok(1500), '1.5k')
  assert.equal(tok(84000), '84k')
})
test('overhead audit ranks servers and flags heavy items; hides paths when off-box', () => {
  const input = {
    categories: [{ name: 'System tools', tokens: 9000 }, { name: 'Messages', tokens: 100 }],
    memory: [{ path: 'C:\\Users\\me\\CLAUDE.md', tokens: 2500 }, { path: 'x/MEMORY.md', tokens: 300 }],
    mcp: [{ server: 'vercel', tokens: 14000 }, { server: 'small', tokens: 200 }],
    skillsTokens: 3000, skillsCount: 40, agentsTokens: 800, showPaths: false,
  }
  const t = formatOverhead(input)
  assert.match(t, /vercel: 14k {2}<- heavy/)
  assert.match(t, /small: 200\n/)
  assert.doesNotMatch(t, /Users/)
  assert.match(t, /skills: 3\.0k \(40 listed\)/)
  assert.match(formatOverhead({ ...input, showPaths: true }), /C:\\Users\\me\\CLAUDE\.md: 2\.5k/)
  assert.doesNotMatch(t, /Messages/) // not a fixed cost
})
