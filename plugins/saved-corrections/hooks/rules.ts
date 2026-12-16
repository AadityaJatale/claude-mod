// Pure parts of Saved Corrections: spotting a correction, asking for a rule, checking the answer,
// and the text the model reads.

export const MAX_RULES = 50
export const MAX_RULE_LENGTH = 200

const CUES = [
  /\b(?:don'?t|do not|never|stop|quit)\b/i,
  /\b(?:always|from now on|going forward|in future|next time|every time)\b/i,
  /\b(?:instead|rather than|not like that|that'?s (?:wrong|not what)|i (?:said|told you|asked))\b/i,
  /\b(?:please (?:use|keep|avoid)|prefer|remember (?:to|that))\b/i,
]

/** True when the prompt reads like a correction or a standing preference worth keeping. */
export function looksLikeCorrection(text: string): boolean {
  const t = text.trim()
  if (t.length < 12 || t.length > 2000 || t.startsWith('/')) return false
  return CUES.some(cue => cue.test(t))
}

export function askFor(text: string, known: readonly string[]): string {
  return [
    'A person sent this message to their coding assistant. Decide whether it states a lasting preference or',
    'correction that should apply to future work too, not only to the task at hand.',
    'If it does, reply with that rule as one short imperative sentence (under 25 words), general enough to reuse,',
    'with no names of files or variables unless the rule is about them. If it does not, or the rule is already',
    'in the list below, reply with exactly NONE.',
    '',
    'Rules already saved:',
    ...(known.length ? known.map(r => `- ${r}`) : ['(none)']),
    '',
    '<message>',
    text,
    '</message>',
  ].join('\n')
}

/** The rule from the model's answer, or undefined for NONE, an empty answer or a duplicate. */
export function ruleFrom(answer: string, known: readonly string[]): string | undefined {
  const rule = answer.trim().replace(/^[-*"'\s]+|["'\s]+$/g, '').replace(/\s+/g, ' ')
  if (!rule || /^none\.?$/i.test(rule) || rule.length > MAX_RULE_LENGTH) return undefined
  const key = normal(rule)
  return known.some(r => normal(r) === key) ? undefined : rule
}

export function addRule(known: readonly string[], rule: string): string[] {
  const clean = rule.trim().replace(/\s+/g, ' ').slice(0, MAX_RULE_LENGTH)
  if (!clean || known.some(r => normal(r) === normal(clean))) return [...known]
  return [...known, clean].slice(-MAX_RULES)
}

/** The system prompt section, or undefined with no rules. */
export function sectionText(rules: readonly string[]): string | undefined {
  if (!rules.length) return undefined
  return [
    '# Saved corrections',
    'The person corrected you earlier and asked for these to hold from now on. Follow them unless they say otherwise:',
    ...rules.map(r => `- ${r}`),
  ].join('\n')
}

export function listText(rules: readonly string[], isAuto: boolean): string {
  const head = `Saved Corrections: ${rules.length} rule${rules.length === 1 ? '' : 's'}, auto-save ${isAuto ? 'on' : 'off'}.`
  if (!rules.length) return `${head}\nNone saved yet. Add one with /corrections add <rule>.`
  return [head, ...rules.map((r, i) => `${i + 1}. ${r}`), 'Remove one with /corrections remove <number>.'].join('\n')
}

function normal(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}
