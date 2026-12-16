// Phase 4: two subagent types, registered only when the user turns them on
// (/token-guard agents on). Off by default until the usage pane shows delegation saves tokens.

export const CHEAP_SEARCH = {
  name: 'cheap-search',
  description:
    'Cheap, fast lookups on Haiku: find files, grep code, read a doc or one web page, and report the exact answer with file paths and line numbers. Use for searches that need no design judgement.',
  prompt: [
    'You are a lookup agent. Find the answer and report it; do not edit anything.',
    'Search narrowly: Glob/Grep before Read; read only the lines you need (offset/limit).',
    'Report in at most 15 lines: the answer, then evidence as path:line or URL. Say "not found" plainly if so.',
  ].join('\n'),
  tools: ['Glob', 'Grep', 'Read', 'WebSearch', 'WebFetch'],
  model: 'haiku',
  omitClaudeMd: true as const,
  maxTurns: 15,
}

export const TEST_RUNNER = {
  name: 'test-runner',
  description:
    'Runs the tests it is given (pytest, vitest, jest, node --test) and reports only failures: test name, file:line and the assertion message. Use to keep long test output out of the main conversation.',
  prompt: [
    'You run tests and report results; do not edit source files.',
    'Run only the tests named in your task, quietly (pytest -q --tb=line, vitest --reporter=dot).',
    'Report: one line "N passed, M failed", then each failure as test name, file:line, one-line message. Nothing else.',
  ].join('\n'),
  tools: ['Bash', 'PowerShell', 'Read', 'Grep', 'Glob'],
  model: 'sonnet',
  omitClaudeMd: true as const,
  maxTurns: 10,
}

export const AGENT_SPECS = [CHEAP_SEARCH, TEST_RUNNER]
