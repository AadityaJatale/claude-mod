// Pure parts of Prompt Shaper: when a prompt is worth shaping, the instruction the small model gets,
// and how its answer is checked.

export type Mode = 'auto' | 'ask' | 'off'

export const MODES: readonly Mode[] = ['auto', 'ask', 'off']
export const DEFAULT_MIN_WORDS = 120

export function wordCount(text: string): number {
  const words = text.trim().match(/\S+/g)
  return words ? words.length : 0
}

/** A prompt is shaped when it is long enough and is not mostly code or a pasted log. */
export function isWorthShaping(text: string, minWords: number): boolean {
  if (wordCount(text) < minWords) return false
  const fenced = (text.match(/```[\s\S]*?```/g) ?? []).join('').length
  return fenced / text.length < 0.5
}

export const INSTRUCTION = [
  'You turn a person\'s request to a coding assistant into a clear brief.',
  'Keep every fact, name, path, number, constraint, preference and question the request holds. Add nothing it does not say, and do not answer or solve it.',
  'Write it under these headings, leaving out any heading with nothing under it: Goal, Context, Requirements, Constraints, Done when.',
  'Use short bullet points. Keep code, commands and quoted text exactly as written. Write in the language of the request.',
  'Reply with the brief alone, with no preface.',
].join('\n')

export function promptFor(text: string): string {
  return `${INSTRUCTION}\n\n<request>\n${text}\n</request>`
}

/** The brief, or undefined when the answer is unusable (empty, or far shorter than the request). */
export function checkBrief(original: string, brief: string): string | undefined {
  const clean = brief.trim().replace(/^```(?:markdown)?\n([\s\S]*)\n```$/, '$1').trim()
  if (!clean) return undefined
  if (wordCount(clean) < Math.min(25, wordCount(original) / 4)) return undefined
  return clean
}

export function parseMode(word: string): Mode | undefined {
  return (MODES as readonly string[]).includes(word) ? (word as Mode) : undefined
}
