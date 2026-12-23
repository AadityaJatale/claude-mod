import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'
import type { Effort, ModelKey, Pick } from '../types'

// effortless, trimmed for this setup (2.0.0). What is left:
// - A Haiku judge reads each prompt (after the prompt shaper has run) and picks a model and an effort.
// - Two settings, Cheap, Balanced or Smart: one for the main chat, one for subagents. Each decides the model range
//   and how the effort leans, so it sets both.
// - The pick is applied per request: the chat's model may run a prompt on a cheaper or a stronger model, and each
//   subagent gets its own model at spawn and its own effort on every request.
// - Small rules kept from the original: "max effort" in a prompt wins, a short "go"/"yes" keeps the effort, a retry
//   after a cheaper answer goes back up, and an effort you set yourself in the app turns Auto off.
// - Compaction is written by Haiku 5.5 (far cheaper), falling back to the chat's own model.
// - One band above the prompt: both settings, the model and effort in use, Auto on or off.
// Moving to a fresh chat lives in the chat-handoff mod, the subagent view in progress-bars.
// Based on effortless 1.72.0 by HeyCubit (MIT).

// Fable is here only so a chat the person put on it is recognised: no level may pick it (LEVEL_RULES).
export const MODELS: { key: ModelKey; label: string; id: string }[] = [
  { key: 'haiku', label: 'Haiku', id: 'claude-haiku-5-5' },
  { key: 'sonnet', label: 'Sonnet', id: 'claude-sonnet-5-6' },
  { key: 'opus', label: 'Opus', id: 'claude-opus-5-6' },
  { key: 'fable', label: 'Fable', id: 'claude-fable-5-2' },
]
const RANK: ModelKey[] = MODELS.map(m => m.key)
export const EFFORTS: Effort[] = ['low', 'medium', 'high', 'xhigh', 'max']
const JUDGE_MODEL = 'claude-haiku-5-5'

// ---- The two settings ----

export const LEVELS = ['cheap', 'balanced', 'smart'] as const
export type Level = (typeof LEVELS)[number]
const LEVEL_LABEL: Record<Level, string> = { cheap: 'Cheap', balanced: 'Balanced', smart: 'Smart' }
/**
 * Every model and effort pair worth running, from the least work it can do to the most. Each rung is the cheapest
 * pair for that much work: Opus at medium does about what Sonnet does at high, so that job goes to Sonnet, while a
 * job beyond Sonnet at high goes to Opus at high rather than Sonnet at xhigh. Haiku stops at high (its xhigh and max
 * are for jobs Sonnet does better). Older models are left out: each costs as much per token as the current one or
 * more (list prices, December 2026).
 */
export const LADDER: { model: ModelKey; effort: Effort }[] = [
  { model: 'haiku', effort: 'low' },
  { model: 'haiku', effort: 'medium' },
  { model: 'haiku', effort: 'high' },
  { model: 'sonnet', effort: 'low' },
  { model: 'sonnet', effort: 'medium' },
  { model: 'sonnet', effort: 'high' },
  { model: 'opus', effort: 'high' },
  { model: 'opus', effort: 'xhigh' },
  { model: 'opus', effort: 'max' },
]
/** How much work a verdict asks for, as a rung: one effort step on a stronger model counts as one more. */
const BASE: Record<ModelKey, number> = { haiku: 0, sonnet: 3, opus: 4, fable: 5 }
export const needOf = (model: ModelKey, effort: Effort) => BASE[model] + EFFORTS.indexOf(effort)
/**
 * When a job is bigger than the main chat's level lets it run, but the subagents' level gives it a stronger model, the
 * note the main model reads beside the prompt: hand the hard parts to subagents. Nothing otherwise.
 */
export function delegateHint(v: { model: ModelKey; effort: Effort; sure?: number }, main: Level, helpers: Level): string | undefined {
  const here = applyLevel(v, main)
  const there = applyLevel(v, helpers, 'medium')
  if (needOf(v.model, v.effort) <= LEVEL_RULES[main].max || RANK.indexOf(there.model) <= RANK.indexOf(here.model)) return undefined
  return `[Model & Effort: this task is harder than the main chat's ${LEVEL_LABEL[main]} level runs well (${here.model} at ${here.effort}). Hand its hardest parts (deep analysis, tricky debugging, design, careful review) to subagents with the Agent tool: they run at the ${LEVEL_LABEL[helpers]} level, on ${there.model} at ${there.effort}. Give each a complete brief, and keep the simple steps and the final answer here.]`
}

/** The same job moved to another model: the effort that does that much work there (Sonnet high is Opus medium). */
export function sameWorkOn(to: ModelKey, from: ModelKey, effort: Effort): { model: ModelKey; effort: Effort } {
  const e = Math.max(0, Math.min(EFFORTS.length - 1, needOf(from, effort) - BASE[to]))
  return { model: to, effort: EFFORTS[e]! }
}

/**
 * What each level allows. min/max: the rungs of LADDER it may use. shift: moves every job a rung. tip: moves only
 * close calls (the judge was unsure) a rung, the original slider's rule.
 */
export const LEVEL_RULES: Record<Level, { min: number; max: number; shift: number; tip: number }> = {
  // Haiku low up to Sonnet high; a harder job gets Sonnet with more effort
  cheap: { min: 0, max: 5, shift: 0, tip: -1 },
  // every rung: each job gets the cheapest pair that does it
  balanced: { min: 0, max: LADDER.length - 1, shift: 0, tip: 0 },
  // Sonnet low and up, and every job one rung stronger
  smart: { min: 3, max: LADDER.length - 1, shift: 1, tip: 0 },
}
const isLevel = (v: unknown): v is Level => typeof v === 'string' && (LEVELS as readonly string[]).includes(v)
/** A stored level, including the five-level names saved before 2.1.0. */
const OLD_LEVEL: Record<string, Level> = { cheapest: 'cheap', cheaper: 'cheap', smarter: 'smart', smartest: 'smart' }
const asLevel = (v: unknown): Level | undefined => (isLevel(v) ? v : typeof v === 'string' ? OLD_LEVEL[v] : undefined)

const clampIndex = (i: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, i))

/**
 * The judge's verdict under a level: the work it asks for, leaned by the level, then the rung of LADDER for it inside
 * the level's range. A job above the range runs on the top rung's model with one more effort step per rung it is
 * short. Never below `floor`, and Haiku never above high.
 */
export function applyLevel(v: { model: ModelKey; effort: Effort; sure?: number }, level: Level, floor: Effort = 'low'): { model: ModelKey; effort: Effort } {
  const r = LEVEL_RULES[level]
  const unsure = r.tip !== 0 && v.sure !== undefined && v.sure < 0.65
  const need = needOf(v.model, v.effort) + r.shift + (unsure ? Math.sign(r.tip) : 0)
  const rung = LADDER[clampIndex(need, r.min, r.max)]!
  const e = EFFORTS.indexOf(rung.effort) + Math.max(0, need - r.max)
  const top = rung.model === 'haiku' ? EFFORTS.indexOf('high') : EFFORTS.length - 1
  return { model: rung.model, effort: EFFORTS[clampIndex(e, EFFORTS.indexOf(floor), top)]! }
}

// ---- The judge (prompt and rules from effortless 1.72.0) ----

const JUDGE_SYSTEM = `You choose which Claude model and reasoning effort an agentic assistant (it reads files, runs tools and edits things, not only code) should use for the user's next message. Pick the cheapest pair that will still do the job well.

Models, cheapest first:
- haiku: quick questions, lookups, renames, small edits in one or two files, summaries, chit-chat. It can read files and run tools; pick it for any small, well-defined job; at high it also handles a longer job of that kind.
- sonnet: normal coding, edits across a few files, explanations, writing.
- opus: hard debugging, architecture, large refactors, careful reviews, the hardest long or research-level work.

Effort: low for quick answers, medium for normal work, high for hard problems, xhigh or max only for very hard ones.

Effort is relative to the model in use ("Current" names it): a stronger model needs less effort for the same job. Opus at medium does about what Sonnet does at high. So for one and the same task pick one step lower on Opus than on Sonnet; on Sonnet, go one step higher for hard work than you would on Opus.

Judge the SCOPE and the amount of work, not whether it is code. A short message can ask for a lot: "go through my whole drive and clean it up", "review the entire repo", "migrate everything" are big, multi-step, tool-heavy jobs where mistakes are costly: never low, usually high. Low is only for answers that need no tools and no planning.

If the message answers a question in the assistant's last reply (picks an option, says which one, confirms a plan), judge only the work that answer starts, as the reply describes it, not the length of the answer and not the work done before the question: "B" can mean "build the complicated section B" (high), while "yes" or "no" to one small action ("should I archive this?", "delete the old ones too?") is low, and picking a value for one setting (a log level, a colour, a font) is low. But picking which way to build something ("option 1", "the same shapes", "B") starts that build: judge the build. Approving a whole plan or several steps takes the effort of that plan. A plain "yes", "ok" or "do it" after "Is that OK? Then I'll build X" or "Should I build X?" approves building X: judge X, not the word.

A message that pushes back on, corrects or adds to a plan or claim under discussion continues that work: keep at least the effort that work had, never drop to low for it. Thanks, praise or a closing remark with no new request is low. A question about how to do something, or about effort itself, that needs no tools is low.

If the person asks for deep thought ("think hard", "ultrathink", "be thorough"), pick at least high; if they ask for a quick answer, pick low.

If the message is a short follow-up to ongoing work ("yes", "go", "ok", "continue", or the same in any language), keep the current pair.

Reply with JSON only: {"model":"haiku|sonnet|opus","effort":"low|medium|high|xhigh|max","sure":0.0-1.0 how sure you are of the effort,"why":"at most 6 words, in the user's language"}`

/** Reads `{ model, effort, why, sure }` out of a reply, or nothing when it holds none. */
export function parseVerdict(text: string): { model: ModelKey; effort: Effort; why: string; sure?: number } | undefined {
  const match = text.match(/\{[\s\S]*\}/)
  if (!match) return undefined
  let raw: unknown
  try {
    raw = JSON.parse(match[0])
  } catch {
    return undefined
  }
  if (typeof raw !== 'object' || raw === null) return undefined
  const { model, effort, why, sure } = raw as Record<string, unknown>
  const key = typeof model === 'string' ? model.toLowerCase() : ''
  const found = MODELS.find(m => key === m.key || key === m.id || key.includes(m.key))
  if (!found || !EFFORTS.includes(effort as Effort)) return undefined
  const how = typeof sure === 'number' && sure >= 0 && sure <= 1 ? { sure } : {}
  return { model: found.key, effort: effort as Effort, why: typeof why === 'string' ? why.slice(0, 60) : '', ...how }
}

/** The person's previous message, short, and the end of the assistant's last reply, where a question sits. */
export function contextFrom(messages: readonly { role: string; text: string }[]): string {
  const lastUser = [...messages].reverse().find(m => m.role === 'user')
  const lastAssistant = [...messages].reverse().find(m => m.role === 'assistant' && m.text.trim())?.text ?? ''
  return [lastUser ? `user: ${lastUser.text.slice(0, 400)}` : '', lastAssistant ? `assistant: ${lastAssistant.slice(-2000)}` : ''].filter(Boolean).join('\n')
}

const LEVEL_WORD = '(low|medium|high|xhigh|x-high|extra[- ]high|max|maximum)'
const NAMED_LEVEL = new RegExp(`\\b${LEVEL_WORD}\\s+effort\\b|\\beffort(?:\\s+level)?\\s*(?:[:=]|to|at|of|on)?\\s*${LEVEL_WORD}\\b|\\bxhigh\\b`, 'gi')
const LEVEL_OF: Record<string, Effort> = { low: 'low', medium: 'medium', high: 'high', xhigh: 'xhigh', 'x-high': 'xhigh', 'extra high': 'xhigh', 'extra-high': 'xhigh', max: 'max', maximum: 'max' }

/** The level a prompt names ("max effort", "effort: high"), or nothing. "don't use max effort" names nothing. */
export function namedEffort(text: string): Effort | undefined {
  for (const m of text.matchAll(NAMED_LEVEL)) {
    const before = text.slice(Math.max(0, m.index - 20), m.index).toLowerCase()
    if (/\b(not|no|don'?t|never|without|instead of)\b/.test(before)) continue
    return LEVEL_OF[(m[1] ?? m[2] ?? 'xhigh').toLowerCase().replace(/\s+/, ' ')]
  }
  return undefined
}

/** A short follow-up such as "go", "ok", "yes": two words and a dozen characters at most. */
export function isFollowUp(text: string): boolean {
  const t = text.trim()
  return t.length > 0 && t.length <= 12 && t.split(/\s+/).length <= 2
}

/** Whether the assistant's last reply ended on a question: a short answer to it may start a big job. */
export function endsOnQuestion(context: string): boolean {
  const reply = context.split('\nassistant: ').pop() ?? ''
  return context.includes('assistant: ') && reply.slice(-400).includes('?')
}

/** A message that says the last answer was wrong: after a cheaper model ran it, the retry goes back up. */
const REDO_RE = /^(no|nope|nah)(?![a-z'])(?! +(problem|worries|thanks|thank|need|rush|hurry))|^(that'?s |this is |it'?s )?(wrong|incorrect|not (right|correct|what i))|^(it |that |this )?(still )?(doesn'?t|didn'?t|isn'?t|does not|did not|is not) (work|fix|help|change|run|compile|pass)|^still (not|broken|wrong|failing|fails|the same|happening|doesn'?t)|^(not working|try again|do it again|redo|you missed|you forgot|you broke)|(still (broken|wrong|failing)|try again)/i
export const REDO_STAY_PROMPTS = 4
export function looksLikeRedo(text: string): boolean {
  return REDO_RE.test(text.trim().replace(/^["'“ ]+/, ''))
}

/** What the judge reads for a subagent: its task, said to be one. */
export function helperQuestion(prompt: string, type: string): string {
  return `${prompt.slice(0, 4000)}

[This is the task Claude gave a ${type} subagent, not a message from the person. Judge the model and effort that subagent needs to do it well.]`
}

let warnedJudge = false
/** Haiku 5.5 through the session's own login. Never throws; no verdict when it fails. */
async function judge($: EngineInterface, prompt: string, current: Pick | null, withContext: boolean): Promise<Pick | undefined> {
  try {
    const context = withContext ? contextFrom(await $.session.messages().catch(() => [])) : ''
    const asked = [
      current ? `Current: ${current.model} / ${current.effort}` : 'Current: none',
      context ? `Recent conversation:\n${context}` : '',
      `Next message:\n${prompt.slice(0, 2000)}`,
    ].filter(Boolean).join('\n\n')
    const ask = (model: string) => $.model.complete({ model, system: JUDGE_SYSTEM, prompt: asked, maxTokens: 160, effort: 'low', timeoutMs: 6000 })
    // Haiku 5.5 by name; the plain alias where that does not answer.
    let r = await ask(JUDGE_MODEL)
    if (!r.isAnswered) r = await ask('haiku')
    const v = r.isAnswered ? parseVerdict(r.text) : undefined
    if (!v && !warnedJudge) {
      warnedJudge = true
      $.ui.toast('effortless: the Haiku judge did not answer; the model and effort stay as they are.')
    }
    return v && { ...v, by: 'haiku' }
  } catch {
    return undefined
  }
}

// ---- State ----

const isAuto = atom({ plugin: 'effortless', key: 'isAuto' } as const, true)
const mainLevel = atom({ plugin: 'effortless', key: 'mainLevel' } as const, 'balanced' as Level)
const helperLevel = atom({ plugin: 'effortless', key: 'helperLevel' } as const, 'balanced' as Level)
/** The main chat's pick: the model and effort its next requests run at. */
const pick = atom({ plugin: 'effortless', key: 'pick' } as const, null as Pick | null)
const isJudging = atom({ plugin: 'effortless', key: 'isJudging' } as const, false)
/** The effort the app itself sends, for the band: what runs while Auto is off. Null before the first request. */
const appEffort = atom({ plugin: 'effortless', key: 'appEffort' } as const, null as string | null)

/** The chat's own model, as the app runs it. */
let chatModel: ModelKey = 'sonnet'
/** Its full id, for cacheSafe. */
let chatModelId = ''
/** How big the chat is, for moveDownPays. */
let chatTokens = 0
/** The effort the app last sent; a change the mod did not make is the person's own pick. */
let engineEffort: string | undefined
/** Prompts left that stay on the chat's model after a cheaper answer was redone. */
let stayUp = 0
/** A lower verdict for a message typed mid-turn, applied when the turn ends. */
let heldPick: Pick | null = null
/** What the last judged prompt began with, for /model-effort: shows the shaped text reached the judge. */
let lastJudged = ''
/** Subagents whose effort the judge picked, by id, and picks waiting for their id. */
const helperPicks = new Map<string, Effort>()
let helperWaiting: { description: string; type: string; parentId?: string; effort: Effort }[] = []
/** Until when each model's prompt cache is warm for this chat. */
const warmUntil: Partial<Record<ModelKey, number>> = {}

const keyOf = (id: string): ModelKey | undefined => MODELS.find(m => id.includes(m.key))?.key
const idOf = (key: ModelKey) => MODELS.find(m => m.key === key)!.id
const labelOf = (key: ModelKey) => MODELS.find(m => m.key === key)!.label
/** Effort can change per request without rewriting the cache only on these models. */
export const cacheSafe = (modelId: string) => /(opus|sonnet)-5-[56]/.test(modelId)

/** The model and effort the next request really runs at, as turn.step sends it. */
export function runsAt(auto: boolean, p: Pick | null, chat: { model: ModelKey; id: string; effort: string | null }): { model: ModelKey; effort: string | null } {
  if (!auto || !p || p.by === 'manual') return { model: chat.model, effort: chat.effort }
  if (p.model === chat.model && !cacheSafe(chat.id)) return { model: chat.model, effort: chat.effort }
  return { model: p.model, effort: p.effort }
}
const runLabel = (r: { model: ModelKey; effort: string | null }) => `${labelOf(r.model)}${r.effort ? ` · ${r.effort}` : ''}`

/** Keeps the chat's model in step with the id the app gives. */
function noteModel(id: string) {
  const key = keyOf(id)
  if (!key) return
  chatModel = key
  chatModelId = id
}

/** What one input token costs, in Sonnet's price (list prices, December 2026). Haiku costs five times more past 100K. */
const priceOf = (k: ModelKey, contextTokens: number) => ({ haiku: contextTokens > 100_000 ? 0.25 : 0.05, sonnet: 1, opus: 2, fable: 4 })[k]
/** What reading a token from a warm cache costs, as a share of the model's input price. */
const CACHE_READ: Record<ModelKey, number> = { haiku: 0.1, sonnet: 0.05, opus: 0.05, fable: 0.025 }
/**
 * Whether moving one prompt to a cheaper model pays: a model with a cold cache must first write the whole chat
 * (twice the input price on the 1-hour cache), a warm one reads it (CACHE_READ). On a tie the cheaper model wins, as its answer costs less too. A move up is for
 * quality and always goes.
 */
export function moveDownPays(to: ModelKey, from: ModelKey, contextTokens: number, warm: { to: boolean; from: boolean }): boolean {
  if (!(contextTokens > 0)) return true
  const cost = (k: ModelKey, isWarm: boolean) => contextTokens * priceOf(k, contextTokens) * (isWarm ? CACHE_READ[k] : 2)
  return cost(to, warm.to) <= cost(from, warm.from)
}

async function setLevel($: EngineInterface, which: 'main' | 'helpers', level: Level) {
  // The engine reads each atom by name, so no `cond ? a : b` here.
  if (which === 'main') await update($, mainLevel, () => level)
  else await update($, helperLevel, () => level)
  await $.store.set(which === 'main' ? 'mainLevel' : 'helperLevel', level)
  $.ui.invalidate('ui.render')
}

async function setAuto($: EngineInterface, on: boolean) {
  await update($, isAuto, () => on)
  await $.store.set('isAuto', on)
  $.ui.invalidate('ui.render')
}

async function choose($: EngineInterface, next: Pick | null) {
  await update($, pick, () => next)
  await $.store.set('pick', next)
  $.ui.invalidate('ui.render')
}

async function refreshTokens($: EngineInterface) {
  try {
    chatTokens = (await $.session.usage()).context?.tokens ?? chatTokens
  } catch {
    // The last reading stays.
  }
}

/** The level a press on the band moves to: the next one, and from Smart back to Cheap. */
export const nextLevel = (level: Level): Level => LEVELS[(LEVELS.indexOf(level) + 1) % LEVELS.length]!

/** The effort the app is set to, from its settings, for the band before the first request of a session. */
let effortAsked = false
async function effortFromConfig($: EngineInterface) {
  if (effortAsked) return
  effortAsked = true
  try {
    const row = (await $.config.list()).find(r => /effort/i.test(r.key))
    const v = typeof row?.value === 'string' ? row.value.toLowerCase() : ''
    if ((EFFORTS as string[]).includes(v) && !(await read($, appEffort))) {
      await update($, appEffort, () => v)
      $.ui.invalidate('ui.render')
    }
  } catch {
    // the band shows the model alone until the first request
  }
}

const USAGE = '/model-effort main <level> | helpers <level> | auto on|off. Levels: cheap, balanced, smart.'

async function statusText($: EngineInterface): Promise<string> {
  const [auto, main, helpers, p, effort] = await Promise.all([read($, isAuto), read($, mainLevel), read($, helperLevel), read($, pick), read($, appEffort)])
  const now = `${runLabel(runsAt(auto, p, { model: chatModel, id: chatModelId, effort }))}${!auto ? '' : p?.why ? ` (${p.why})` : p ? '' : ', not judged yet'}`
  return [
    `effortless: Auto ${auto ? 'on' : 'off'}. Main chat: ${LEVEL_LABEL[main]}. Subagents: ${LEVEL_LABEL[helpers]}.`,
    `Now: ${now}. Chat model: ${labelOf(chatModel)}.`,
    lastJudged ? `Last prompt judged began: "${lastJudged}"` : 'No prompt judged yet.',
    USAGE,
  ].join('\n')
}

// ---- Compaction by Haiku 5.5 (effortless 1.72.0) ----

const COMPACT_MAX_CHARS = 2_400_000
const COMPACT_TAIL = 6
const COMPACT_SYSTEM = `You compact a conversation between a user and Claude Code, an AI coding agent, so the work can continue
in a fresh context that holds only your summary. Whoever reads it next knows nothing else about the conversation.

Write a detailed summary with these sections:
1. Primary request and intent: everything the user asked for, in detail, including changes of mind.
2. Key technical concepts: technologies, frameworks, constraints and decisions.
3. Files and code: every file read, created or edited, why it matters, and the important snippets or signatures.
4. Errors and fixes: what went wrong, how it was fixed, and any feedback the user gave about it.
5. Problem solving: what was solved and what is still being worked out.
6. All user messages: every message the user wrote that is not a tool result, briefly and in order.
7. Pending tasks: what the user asked for that is not done.
8. Current work: exactly what was being done right before this summary, with file names and code. The last few
messages come nearly uncut: carry the code and errors from them over in full, since the next step builds on them.
9. Next step: the next step, only if it follows directly from the user's latest request, quoting that request.

Be precise: keep names, paths, numbers, commands and error messages exact. Leave out pleasantries.
Reply with the summary only.`

type Msg = { role: string; text: string; toolUses?: readonly { tool: string; input: unknown; text?: string }[]; toolResults?: readonly { text?: string }[] }
export function compactTranscript(messages: readonly Msg[], toolChars = 2000, tailChars = 20_000): string {
  const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n)} …[${s.length - n} more characters]` : s)
  const tailFrom = messages.length - COMPACT_TAIL
  return messages
    .map((m, i) => {
      const inTail = i >= tailFrom
      const lines = [`${m.role === 'user' ? 'USER' : 'CLAUDE'}: ${m.text}`.trimEnd()]
      for (const t of m.toolUses ?? []) {
        lines.push(`  [${t.tool} ${cut(JSON.stringify(t.input ?? {}), inTail ? tailChars : 400)}]`)
        if (t.text) lines.push(`  → ${cut(t.text, inTail ? tailChars : toolChars)}`)
      }
      if (!m.toolUses?.length) for (const r of m.toolResults ?? []) if (r.text) lines.push(`  → ${cut(r.text, inTail ? tailChars : toolChars)}`)
      return lines.join('\n')
    })
    .join('\n\n')
}

async function haikuCompaction($: EngineInterface, messages: readonly Msg[], instructions?: string): Promise<{ text: string } | { fail: string }> {
  let transcript = compactTranscript(messages)
  if (transcript.length > COMPACT_MAX_CHARS) transcript = compactTranscript(messages, 300, 4000)
  if (transcript.length > COMPACT_MAX_CHARS) return { fail: 'the chat is too long for Haiku' }
  const r = await $.model.complete({
    model: JUDGE_MODEL,
    system: COMPACT_SYSTEM,
    prompt: `${transcript}\n\n---\nWrite the summary now.${instructions?.trim() ? `\nThe user asked the summary to keep or stress: ${instructions.trim()}` : ''}`,
    maxTokens: 16000,
    effort: 'medium',
    timeoutMs: 240_000,
  })
  if (!r.isAnswered) return { fail: 'reason' in r ? String(r.reason) : 'no answer' }
  return r.text.trim().length > 200 ? { text: r.text.trim() } : { fail: 'the summary came back empty' }
}

// ---- Hooks ----

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const [auto, main, helpers] = await Promise.all([
      $.store.get('isAuto').catch(() => null),
      $.store.get('mainLevel').catch(() => null),
      $.store.get('helperLevel').catch(() => null),
    ])
    await Promise.all([
      typeof auto === 'boolean' ? update($, isAuto, () => auto) : null,
      asLevel(main) ? update($, mainLevel, () => asLevel(main)!) : null,
      asLevel(helpers) ? update($, helperLevel, () => asLevel(helpers)!) : null,
    ])
    void $.command.register({ name: 'model-effort', description: 'effortless: main and subagent level (cheap, balanced or smart), Auto on or off', argumentHint: 'main <level> | helpers <level> | auto on|off' }).catch(() => undefined)
    void $.session.model().then(id => { noteModel(id); $.ui.invalidate('ui.render') }).catch(() => undefined)
    void refreshTokens($)
    return next(e)
  })

  // Compaction written by Haiku 5.5; anything that fails falls through to Claude Code's own.
  on('session.compact', async ($, e, next) => {
    if (e.agentId !== undefined) return next(e)
    if (e.trigger === 'precompute') return { skip: 'effortless compacts with Haiku when it is time' }
    const messages = Array.isArray(e.messages) && e.messages.length ? e.messages : await $.session.messages().catch(() => [])
    const got = await haikuCompaction($, messages, e.instructions).catch((error: unknown) => ({ fail: String(error).slice(0, 80) }))
    if ('fail' in got) {
      $.ui.toast(`effortless: Haiku could not compact (${got.fail}). The chat's own model does it.`)
      return next(e)
    }
    return {
      messages: [
        {
          role: 'user' as const,
          text: `This session is being continued from a previous conversation that ran out of context. The summary below covers the earlier portion of the conversation, written by Haiku 5.5 for effortless.\n\n${got.text}\n\nContinue the conversation from where it left off without asking the user any further questions.`,
          toolUses: [],
        },
      ],
    }
  })

  on('command.run', async ($, e, next) => {
    if (e.command !== 'model-effort' && e.command !== 'effortless:model-effort') return next(e)
    const [what, value] = String(e.args ?? '').trim().toLowerCase().split(/\s+/)
    if (what === 'main' || what === 'helpers' || what === 'subagents') {
      if (!isLevel(value)) return { text: USAGE }
      await setLevel($, what === 'main' ? 'main' : 'helpers', value)
      return { text: `effortless: ${what === 'main' ? 'main chat' : 'subagents'} set to ${LEVEL_LABEL[value]}.` }
    }
    if (what === 'auto' && (value === 'on' || value === 'off')) {
      await setAuto($, value === 'on')
      return { text: `effortless: Auto ${value}.` }
    }
    return { text: await statusText($) }
  })

  // The judge reads the prompt before it goes on, so a hint to delegate can travel with it. Prompt Shaper either
  // passes a prompt on as it is or drops it (it went back to the box as a brief): a dropped prompt's pick is not
  // applied, and the brief is judged when it is sent. So the order holds whichever of the two mods the engine calls first.
  on('prompt.submit', async ($, e, next) => {
    let apply: (() => Promise<void>) | undefined
    let hint: string | undefined
    try {
      const byPerson = e.origin.kind === 'composer' || e.origin.kind === 'bridge' || e.origin.kind === 'sdk'
      const text = e.text
      if (!byPerson || text.trim().startsWith('/') || !(await read($, isAuto))) return next(e)
      noteModel(await $.session.model().catch(() => ''))
      // the model a prompt goes back to: the chat's own, but never Fable
      const home: ModelKey = chatModel === 'fable' ? 'opus' : chatModel
      const level = await read($, mainLevel)
      const before = await read($, pick)
      const midTurn = e.turnId !== undefined && before !== null

      // "max effort", "effort: low": the person said it, so it runs on the chat's model (never Fable), no judge.
      const named = namedEffort(text)
      if (named) {
        apply = () => choose($, { model: home, effort: named, why: 'you asked for it', by: 'named' })
      } else if (before && before.model !== 'fable' && !e.attachments?.length && isFollowUp(text) && !endsOnQuestion(contextFrom(await $.session.messages().catch(() => [])))) {
        // "go", "ok", "yes" between steps keep the pick; an answer to a question goes to the judge.
      } else {
      await update($, isJudging, () => true)
      $.ui.invalidate('ui.render')
      const shown = midTurn ? `${text}\n\n[Sent while the assistant was still working at ${before!.effort} effort. If it steers that task, keep it.]` : text
      const verdict = await judge($, shown, before ?? { model: home, effort: 'medium', why: '', by: 'manual' }, true)
      lastJudged = text.trim().replace(/\s+/g, ' ').slice(0, 60)
      if (verdict) {
      hint = delegateHint(verdict, level, await read($, helperLevel))
      let { model, effort } = applyLevel(verdict, level)
      // A retry after a cheaper answer stays on the chat's model for a few prompts.
      if (before && RANK.indexOf(before.model) < RANK.indexOf(home) && looksLikeRedo(text)) stayUp = REDO_STAY_PROMPTS
      if (stayUp > 0 && RANK.indexOf(model) < RANK.indexOf(home)) {
        stayUp--
        ;({ model, effort } = sameWorkOn(home, model, effort))
      }
      // Down to a cheaper model only when it pays with the caches as they are.
      const now = Date.now()
      if (RANK.indexOf(model) < RANK.indexOf(home) && !moveDownPays(model, home, chatTokens, { to: (warmUntil[model] ?? 0) > now, from: (warmUntil[home] ?? 0) > now })) {
        ;({ model, effort } = sameWorkOn(home, model, effort))
      }
      const applied: Pick = { model, effort, why: verdict.why, by: 'haiku', ...(verdict.sure !== undefined ? { sure: verdict.sure } : {}) }
      // Mid-turn, a lower pick would cut the running task short: it waits for the turn to end.
      apply = async () => {
        if (midTurn && before && EFFORTS.indexOf(effort) < EFFORTS.indexOf(before.effort)) heldPick = applied
        else await choose($, applied)
      }
      }
      }
    } catch {
      // The judge never blocks a prompt.
    } finally {
      await update($, isJudging, () => false).catch(() => undefined)
      $.ui.invalidate('ui.render')
    }
    const result = await next(hint ? { ...e, context: [...(e.context ?? []), hint] } : e)
    try {
      if (result.drop === undefined && apply) await apply()
    } catch {
      // The pick stays as it was.
    }
    return result
  })

  on('classic.PostModelSwitch', async ($, e, next) => {
    const result = await next(e)
    noteModel(e.to_model)
    $.ui.invalidate('ui.render')
    return result
  })

  on('turn.complete', async ($, e, next) => {
    const result = await next(e)
    if (!e.agentId) {
      if (heldPick && (await read($, isAuto))) await choose($, heldPick)
      heldPick = null
      await refreshTokens($)
      $.ui.invalidate('ui.render')
    }
    return result
  })

  // Each subagent: the judge reads its task and picks its model (set here) and effort (set per request below).
  on('agent.spawn', async ($, e, next) => {
    if (e.fork || e.isTeammate || e.workflow || !(await read($, isAuto))) return next(e)
    const verdict = await judge($, helperQuestion(e.prompt, e.subagentType), null, false)
    if (!verdict) return next(e)
    // A subagent's answer goes back unchecked: never below medium (effortless 1.72.0 measured misses at low).
    const { model, effort } = applyLevel(verdict, await read($, helperLevel), 'medium')
    const waiting = { description: e.description, type: e.subagentType, parentId: e.parentAgentId, effort }
    helperWaiting = [...helperWaiting, waiting].slice(-20)
    const result = await next({ ...e, model: idOf(model) })
    helperWaiting = helperWaiting.filter(w => w !== waiting)
    if ('agentId' in result && result.agentId) helperPicks.set(result.agentId, effort)
    return result
  })

  on('turn.step', async function* ($, e, next) {
    const send = async function* (request: typeof e) {
      const answer = yield* next(request)
      if (e.agentId === undefined && answer?.usage) {
        const k = keyOf(request.model)
        // The 1-hour cache Claude Code writes.
        if (k) warmUntil[k] = Date.now() + 60 * 60_000
      }
      return answer
    }
    try {
      if (e.agentId !== undefined) {
        let effort = helperPicks.get(e.agentId)
        if (!effort && helperWaiting.length) {
          const info = (await $.agent.list().catch(() => [])).find(a => a.id === e.agentId)
          const match = info && helperWaiting.find(w => w.description === info.description && w.type === info.type && w.parentId === info.parentId)
          if (match) {
            helperWaiting = helperWaiting.filter(w => w !== match)
            helperPicks.set(e.agentId, match.effort)
            effort = match.effort
          }
        }
        // Haiku 5.5 takes an effort too; the older Haiku keeps the app's.
        if (effort && typeof e.effort === 'string' && !/haiku-4/.test(e.model)) return yield* send({ ...e, effort })
        return yield* send(e)
      }
      noteModel(e.model)
      // An effort the mod did not send is the person's own pick in the app: it wins and Auto goes off.
      if (typeof e.effort === 'string') {
        const changed = engineEffort !== undefined && e.effort !== engineEffort
        engineEffort = e.effort
        const sent = e.effort
        if ((await read($, appEffort)) !== sent) {
          await update($, appEffort, () => sent)
          $.ui.invalidate('ui.render')
        }
        if (changed && (await read($, isAuto))) {
          await setAuto($, false)
          $.ui.toast('effortless: you set the effort yourself, so Auto is off. Turn it on in the band or with /model-effort auto on.')
          return yield* send(e)
        }
      }
      const p = await read($, pick)
      if (!p || p.by === 'manual' || !(await read($, isAuto))) return yield* send(e)
      const to = p.model === chatModel ? e.model : idOf(p.model)
      // On a model where an effort change rewrites the cache (Fable), its own requests keep the app's effort.
      const effort = to === e.model && !cacheSafe(e.model) ? e.effort : p.effort
      return yield* send({ ...e, model: to, effort })
    } catch {
      return yield* send(e)
    }
  })

  // The band above the prompt: both settings, what runs now, Auto. One line high, and no text wraps, so it stays slim.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    try {
      if (e.props.hasSurvey) return next(e)
      const { Box, Text, Button } = $.ui.resolve(e)
      const [auto, main, helpers, p, judging, effort] = await Promise.all([read($, isAuto), read($, mainLevel), read($, helperLevel), read($, pick), read($, isJudging), read($, appEffort)])
      // what other mods draw beneath this band stays: dropping it would hide their bars
      const rest = await next(e)
      const now = auto && judging ? 'deciding…' : runLabel(runsAt(auto, p, { model: chatModel, id: chatModelId, effort }))
      if (!effort) void effortFromConfig($)
      // One small button per level: a press moves to the next level (Cheap, Balanced, Smart, then Cheap again).
      const level = (which: 'main' | 'helpers', name: string, value: Level) => (
        <Box flexDirection="row" alignItems="center" gap={1} flexShrink={0}>
          <Text dimColor size="footnote">{name}</Text>
          <Button key={`${which}-level`} plain label={LEVEL_LABEL[value]} onPress={() => setLevel($, which, nextLevel(value))}>
            <Text bold size="footnote">{LEVEL_LABEL[value]}</Text>
          </Button>
        </Box>
      )
      return (
        <Box flexDirection="column">
        {rest}
        <Box flexDirection="row" gap={2} alignItems="center" height={1}>
          {level('main', 'Main', main)}
          {level('helpers', 'Subagents', helpers)}
          <Box flexShrink={1} minWidth={6}>
            <Text bold size="footnote" wrap="truncate-end">{now}</Text>
          </Box>
          <Button key="auto" plain dimColor={!auto} label={auto ? 'Auto on' : 'Auto off'} onPress={() => setAuto($, !auto)}>
            <Text size="footnote">{auto ? 'Auto on' : 'Auto off'}</Text>
          </Button>
        </Box>
        </Box>
      )
    } catch {
      return next(e)
    }
  })
}

