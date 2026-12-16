export type BannerModel = {
  state: "none" | "warm" | "expiring" | "cold"
  tone: "success" | "warning" | "error" | "inactive"
  chip: string
  bar?: string
  detail: string
  extra?: string
  usage?: string
}

// Kept in step with hooks/rules/insights.ts (the contract may not import module code).
export type ModelStat = { usd: number; input: number; output: number; cacheRead: number; cacheWrite: number; steps: number; shortSteps: number }
export type PromptStat = { text: string; usd: number; steps: number; tools: number }
export type Insights = {
  models: Record<string, ModelStat>
  mainUsd: number
  helperUsd: number
  tools: Record<string, { calls: number; tokens: number }>
  prompts: PromptStat[]
  current: PromptStat | null
  misses: Record<string, number>
  limits: Record<string, { t: number; pct: number }[]>
}

declare module "claude-code" {
  interface PluginState {
    "token-guard": { banner: BannerModel | null; usageTick: number; insights: Insights }
  }
}
