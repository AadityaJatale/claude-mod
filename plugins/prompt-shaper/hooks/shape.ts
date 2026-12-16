// Pure parts of Prompt Shaper: when a prompt is worth shaping, the instruction the small model gets,
// and how its answer is checked.

export type Mode = 'auto' | 'ask' | 'off'

export const MODES: readonly Mode[] = ['auto', 'ask', 'off']
export const MIN_WORDS = 150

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

export function promptFor(text: string, answers: readonly Answer[] = []): string {
  const extra = answers.length
    ? `\n\nThe person also answered these questions about the request; use the answers as facts:\n${answers.map(a => `- ${a.question} -> ${a.answer}`).join('\n')}`
    : ''
  return `${INSTRUCTION}${extra}\n\n<request>\n${text}\n</request>`
}

export type Question = { question: string; options: string[] }
export type Answer = { question: string; answer: string }
export const MAX_QUESTIONS = 3
export const SKIP = 'Skip'

export const QUESTION_INSTRUCTION = [
  'A person wrote the request below for a coding assistant.',
  `List at most ${MAX_QUESTIONS} questions, only about details that are missing and would change the work. Do not ask what the request already says.`,
  'Give each question 2 to 4 short answer options.',
  'Reply with JSON alone: [{"question":"...","options":["...","..."]}]. Reply [] when the request is clear enough.',
].join('\n')

export function questionPrompt(text: string): string {
  return `${QUESTION_INSTRUCTION}\n\n<request>\n${text}\n</request>`
}

/** The questions from the small model's reply; anything unusable is no questions. */
export function parseQuestions(reply: string): Question[] {
  try {
    const raw = JSON.parse(reply.trim().replace(/^```(?:json)?\n([\s\S]*)\n```$/, '$1').trim()) as unknown
    if (!Array.isArray(raw)) return []
    const out: Question[] = []
    for (const item of raw) {
      const q = item as { question?: unknown; options?: unknown }
      const options = Array.isArray(q.options) ? q.options.filter((o): o is string => typeof o === 'string' && !!o.trim()).slice(0, 4) : []
      if (typeof q.question === 'string' && q.question.trim() && options.length >= 2) out.push({ question: q.question.trim(), options })
    }
    return out.slice(0, MAX_QUESTIONS)
  } catch {
    return []
  }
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
