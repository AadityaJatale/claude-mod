// The session state Progress Bars keeps: the bars above the prompt and the helper agents running.

export type ProgressBarsStep = { title: string; status: 'pending' | 'active' | 'done' | 'failed' }
export type ProgressBarsBar = {
  id: string
  title: string
  steps: ProgressBarsStep[]
  state: 'running' | 'done' | 'error'
  note?: string
  kind?: 'prompt'
  startedAt?: number
  endedAt?: number
  tokens?: number
  taskId?: string
}
export type ProgressBarsHelper = { id: string; label: string }

declare module 'claude-code' {
  interface PluginState {
    'progress-bars': { bars: ProgressBarsBar[]; helpers: ProgressBarsHelper[] }
  }
}
