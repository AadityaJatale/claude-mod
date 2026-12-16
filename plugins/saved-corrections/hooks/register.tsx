import type { EngineInterface, Register } from 'claude-code'

import { addRule, askFor, listText, looksLikeCorrection, ruleFrom, sectionText } from './rules'

// Saved Corrections: when you correct Claude, a small model turns the correction into a short rule,
// which is kept and added to the system prompt of every later chat. /corrections lists and edits them.

const COMMAND = 'corrections'
const RULES_KEY = 'rules'
const AUTO_KEY = 'auto'
const SELF = 'saved-corrections'
const PERSON_ORIGINS = new Set(['composer', 'bridge', 'sdk', 'slack-ping'])

// The bar above the prompt: a rule just proposed (waiting for Save) or just saved (with Undo).
let offer: { rule: string; saved: boolean } | undefined

async function rulesOf($: EngineInterface): Promise<string[]> {
  const v = await $.store.get(RULES_KEY)
  return Array.isArray(v) ? v.filter((r): r is string => typeof r === 'string') : []
}

async function isAuto($: EngineInterface): Promise<boolean> {
  return (await $.store.get(AUTO_KEY)) !== false
}

async function learn($: EngineInterface, text: string): Promise<void> {
  const known = await rulesOf($)
  const r = await $.model.complete({ model: 'haiku', prompt: askFor(text, known), maxTokens: 120, timeoutMs: 20_000 })
  if (!r.isAnswered) return
  const rule = ruleFrom(r.text, known)
  if (!rule) return
  if (await isAuto($)) await $.store.set(RULES_KEY, addRule(await rulesOf($), rule))
  offer = { rule, saved: await isAuto($) }
  $.ui.invalidate('ui.render')
}

async function runCommand($: EngineInterface, args: string): Promise<string> {
  const [word = '', ...rest] = args.trim().split(/\s+/)
  const value = rest.join(' ').trim()
  const rules = await rulesOf($)
  switch (word.toLowerCase()) {
    case 'add': {
      if (!value) return 'Write the rule after add: /corrections add Use pnpm, not npm.'
      await $.store.set(RULES_KEY, addRule(rules, value))
      return listText(await rulesOf($), await isAuto($))
    }
    case 'remove': {
      const n = Number(value)
      if (!Number.isInteger(n) || n < 1 || n > rules.length) return `Give a number from 1 to ${rules.length || 1}.`
      await $.store.set(RULES_KEY, rules.filter((_, i) => i !== n - 1))
      return `Removed: ${rules[n - 1]}`
    }
    case 'clear':
      await $.store.set(RULES_KEY, [])
      return 'All saved corrections removed.'
    case 'auto': {
      const on = value.toLowerCase()
      if (on !== 'on' && on !== 'off') return 'Use /corrections auto on or /corrections auto off.'
      await $.store.set(AUTO_KEY, on === 'on')
      return listText(rules, on === 'on')
    }
    default:
      return listText(rules, await isAuto($))
  }
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: COMMAND,
      description: 'Saved corrections: list, add <rule>, remove <n>, clear, auto on|off',
      argumentHint: '[add <rule> | remove <n> | clear | auto on|off]',
      immediate: true,
    })
    return next(e)
  })

  on('command.run', { command: COMMAND }, async ($, e) => ({ text: await runCommand($, e.args), isTextDisplayOnly: true }))

  on('prompt.submit', async ($, e, next) => {
    const person = !e.origin || PERSON_ORIGINS.has(String((e.origin as { kind?: unknown }).kind))
    if (!e.command && !e.isMeta && person && looksLikeCorrection(e.text)) {
      $.session.waitUntil(learn($, e.text).catch(() => undefined), { label: 'saved-corrections' })
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.press', { plugin: SELF, element: /^sc-.+$/ }, async ($, e) => {
    const rule = offer?.rule
    if (rule && e.element === 'sc-save') await $.store.set(RULES_KEY, addRule(await rulesOf($), rule))
    if (rule && e.element === 'sc-undo') await $.store.set(RULES_KEY, (await rulesOf($)).filter(r => r !== rule))
    offer = undefined
    $.ui.invalidate('ui.render')
    return { element: e.element }
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (!offer || e.props.hasSurvey) return next(e)
    const rest = await next(e)
    const { Box, Button, Text } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {rest}
        <Box flexDirection="row" gap={2}>
          <Text color="#f59e0b">{offer.saved ? '✓ Saved as a rule:' : '💡 Save as a rule?'}</Text>
          <Box flexShrink={1}>
            <Text wrap="truncate-end">{offer.rule}</Text>
          </Box>
          {offer.saved ? (
            <Button key="sc-undo" plain label="Undo" onPress={() => undefined} />
          ) : (
            <Button key="sc-save" plain label="Save" onPress={() => undefined} />
          )}
          <Button key="sc-skip" plain dimColor label="✕" onPress={() => undefined} />
        </Box>
      </Box>
    )
  })

  on('prompt.compose', async ($, e, next) => {
    const result = await next(e)
    const text = sectionText(await rulesOf($))
    if (!text) return result
    return { sections: [...result.sections, { id: 'saved-corrections', text, scope: 'session' as const }] }
  })
}
