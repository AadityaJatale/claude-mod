// Phase 4: search budget. Counts web searches and fetches per prompt; past the
// budget the user is asked before more go out. Pure functions.
import { CONFIG } from '../config.ts'

const MCP_SEARCH = /^mcp__.*(search|fetch|crawl|scrape|firecrawl|browse)/i

export function isSearchTool(tool: string): boolean {
  return tool === 'WebSearch' || tool === 'WebFetch' || MCP_SEARCH.test(tool)
}

export type Budget = { used: number; limit: number }

export function newBudget(): Budget {
  return { used: 0, limit: CONFIG.searchBudget }
}

// 'go' within budget; 'ask' once it would go past.
export function checkSearch(b: Budget): 'go' | 'ask' {
  return b.used < b.limit ? 'go' : 'ask'
}

export function askText(b: Budget, tool: string, what: string): string {
  return `${b.used} web searches/fetches this prompt (budget ${b.limit}). Next: ${tool} ${what.slice(0, 120)}`
}

export const STOP_MESSAGE =
  'token-guard: search budget reached for this prompt and the user chose to stop. Answer with what you already found, and say what is still unknown.'
