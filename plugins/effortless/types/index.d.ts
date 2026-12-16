export type ModelKey = 'haiku' | 'sonnet' | 'opus' | 'fable'
export type Effort = 'low' | 'medium' | 'high' | 'xhigh' | 'max'
export type Level = 'cheap' | 'balanced' | 'smart'

/** The model and effort the main chat's next requests run at. */
export type Pick = {
  model: ModelKey
  effort: Effort
  /** A few words on why. */
  why: string
  /** haiku: the judge's call. named: the person said the level in the prompt ("max effort"). manual: not the mod's. */
  by: 'haiku' | 'manual' | 'named'
  /** How sure the judge was of the effort, 0-1, when it said. */
  sure?: number
}

declare module 'claude-code' {
  interface EngineInterface {
  }
  interface PluginState {
    effortless: {
      /** Auto on: every prompt and subagent is judged and its model and effort applied. */
      isAuto: boolean
      /** Cheap, Balanced or Smart for the main chat. */
      mainLevel: Level
      /** Cheap, Balanced or Smart for subagents. */
      helperLevel: Level
      pick: Pick | null
      isJudging: boolean
      /** The context gauge: percent of the window in use, null before the first reading. */
      contextPct: number | null
    }
  }
}
