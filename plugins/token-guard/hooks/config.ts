// Shared config for every token-guard rule. Edit here; paths are matched
// lowercase with "/" separators, so Windows and macOS spellings both work.
export const CONFIG = {
  // Read guard (feature 1): any directory with one of these names, any file
  // with one of these extensions.
  blockedDirs: ['raw', 'node_modules', '.next'],
  blockedExts: ['parquet', 'sqlite', 'sqlite3', 'db', 'pdf', 'zip', '7z', 'gz', 'tgz', 'tar', 'rar'],

  // Output trimmer (feature 3).
  trimMinLines: 120, // shorter output is left alone
  trimKeepHead: 3,
  trimKeepTail: 40,

  // Danger check (feature 5): commands touching these always ask first.
  protectedPaths: ['data/latest', 'work/work.sqlite'],

  // Phase 4.
  searchBudget: 8, // web searches + fetches per prompt before asking
  searchExtra: 5, // "Allow 5 more" adds this many
  testTimeoutMs: 120_000, // targeted test run limit
} as const
