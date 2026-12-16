// /token-guard-overhead: the fixed token cost every request pays before you type anything.

export const tok = (n: number): string => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.round(n)))

export type OverheadInput = {
  categories: Array<{ name: string; tokens: number }>
  memory: Array<{ path: string; tokens: number }>
  mcp: Array<{ server: string; tokens: number }>
  skillsTokens?: number
  skillsCount?: number
  agentsTokens: number
  showPaths: boolean
}

const HEAVY = 2000

export function formatOverhead(o: OverheadInput): string {
  const out: string[] = ['Fixed overhead (paid on every request, before you type anything)']
  const memTotal = o.memory.reduce((a, m) => a + m.tokens, 0)
  const mcpTotal = o.mcp.reduce((a, m) => a + m.tokens, 0)
  const skills = o.skillsTokens ?? 0
  out.push(`CLAUDE.md and memory: ${tok(memTotal)} (${o.memory.length} files)`)
  for (const m of [...o.memory].sort((a, b) => b.tokens - a.tokens).slice(0, 5)) {
    out.push(`  ${o.showPaths ? m.path : 'memory file'}: ${tok(m.tokens)}${m.tokens >= HEAVY ? '  <- heavy, trim it' : ''}`)
  }
  out.push(`MCP servers: ${tok(mcpTotal)} (${o.mcp.length} servers)`)
  for (const m of [...o.mcp].sort((a, b) => b.tokens - a.tokens).slice(0, 8)) {
    out.push(`  ${m.server}: ${tok(m.tokens)}${m.tokens >= HEAVY ? '  <- heavy, disable it if you do not use it here' : ''}`)
  }
  out.push(`skills: ${tok(skills)}${o.skillsCount !== undefined ? ` (${o.skillsCount} listed)` : ''}`)
  out.push(`custom agents: ${tok(o.agentsTokens)}`)
  const fixed = o.categories.filter(c => /system|tool|memory|mcp|skill|agent|command/i.test(c.name))
  if (fixed.length) out.push('by category: ' + fixed.sort((a, b) => b.tokens - a.tokens).map(c => `${c.name} ${tok(c.tokens)}`).join(', '))
  return out.join('\n')
}
