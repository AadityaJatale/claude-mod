import { expect, test } from 'claude-code/testing'

import { applyLevel, cacheSafe, delegateHint, nextLevel, EFFORTS, LADDER, LEVELS, MODELS, moveDownPays, needOf, parseVerdict, runsAt, sameWorkOn } from './register'

const opus = { model: 'opus' as const, id: 'claude-opus-5-6', effort: 'high' }
const judged = { model: 'sonnet' as const, effort: 'low' as const, why: '', by: 'haiku' as const }
const verdicts = MODELS.flatMap(({ key }) => EFFORTS.flatMap(effort => [0.1, 0.9].map(sure => ({ model: key, effort, sure }))))

test('the band shows the model and effort that really run', () => {
  // Auto off, or nothing judged yet: the app's own
  expect(runsAt(false, judged, opus)).toEqual({ model: 'opus', effort: 'high' })
  expect(runsAt(true, null, opus)).toEqual({ model: 'opus', effort: 'high' })
  // Auto on: the judge's pick
  expect(runsAt(true, judged, opus)).toEqual({ model: 'sonnet', effort: 'low' })
  expect(runsAt(true, { ...judged, model: 'opus' }, opus)).toEqual({ model: 'opus', effort: 'low' })
  // a chat the person put on Fable keeps the app's effort on its own requests
  expect(runsAt(true, { ...judged, model: 'fable' }, { model: 'fable', id: 'claude-fable-5-2', effort: 'high' })).toEqual({ model: 'fable', effort: 'high' })
})

test('effort can change per request on the 5.5 and 5.6 Opus and Sonnet', () => {
  for (const id of ['claude-opus-5-5', 'claude-opus-5-6', 'claude-sonnet-5-6']) expect(cacheSafe(id)).toBe(true)
  for (const id of ['claude-opus-5', 'claude-opus-4-8', 'claude-fable-5-2']) expect(cacheSafe(id)).toBe(false)
})

test('no level ever picks Fable, or Haiku above high, whatever the judge says', () => {
  for (const level of LEVELS)
    for (const v of verdicts)
      for (const floor of ['low', 'medium'] as const) {
        const got = applyLevel(v, level, floor)
        expect(got.model === 'fable').toBe(false)
        if (got.model === 'haiku') expect(EFFORTS.indexOf(got.effort) <= EFFORTS.indexOf('high')).toBe(true)
        expect(EFFORTS.indexOf(got.effort) >= EFFORTS.indexOf(floor)).toBe(true)
      }
  const said = parseVerdict('{"model":"fable","effort":"high","sure":0.9,"why":"hard"}')!
  expect(applyLevel(said, 'smart')).toEqual({ model: 'opus', effort: 'max' })
})

test('each level uses several models, each job on the cheapest pair that does it', () => {
  for (const level of LEVELS) expect(new Set(verdicts.map(v => applyLevel(v, level).model)).size >= 2).toBe(true)
  // Balanced: the judge's pair, or the cheaper one that does the same work
  expect(applyLevel({ model: 'haiku', effort: 'low' }, 'balanced')).toEqual({ model: 'haiku', effort: 'low' })
  expect(applyLevel({ model: 'sonnet', effort: 'medium' }, 'balanced')).toEqual({ model: 'sonnet', effort: 'medium' })
  expect(applyLevel({ model: 'opus', effort: 'medium' }, 'balanced')).toEqual({ model: 'sonnet', effort: 'high' })
  expect(applyLevel({ model: 'sonnet', effort: 'xhigh' }, 'balanced')).toEqual({ model: 'opus', effort: 'high' })
  expect(applyLevel({ model: 'opus', effort: 'xhigh' }, 'balanced')).toEqual({ model: 'opus', effort: 'xhigh' })
  // Cheap: never Opus; a hard job gets Sonnet with more effort, a close call a rung less
  expect(applyLevel({ model: 'opus', effort: 'high' }, 'cheap')).toEqual({ model: 'sonnet', effort: 'xhigh' })
  expect(applyLevel({ model: 'sonnet', effort: 'low', sure: 0.4 }, 'cheap')).toEqual({ model: 'haiku', effort: 'high' })
  // Smart: never Haiku, every job a rung stronger
  expect(applyLevel({ model: 'haiku', effort: 'low' }, 'smart')).toEqual({ model: 'sonnet', effort: 'low' })
  expect(applyLevel({ model: 'sonnet', effort: 'high' }, 'smart')).toEqual({ model: 'opus', effort: 'high' })
  // subagents never run below medium
  expect(applyLevel({ model: 'haiku', effort: 'low' }, 'balanced', 'medium')).toEqual({ model: 'haiku', effort: 'medium' })
  // kept on the chat's model (the move down did not pay), the job keeps its size
  expect(sameWorkOn('opus', 'sonnet', 'high')).toEqual({ model: 'opus', effort: 'medium' })
  expect(sameWorkOn('opus', 'haiku', 'low')).toEqual({ model: 'opus', effort: 'low' })
  // the ladder goes up in work, one rung at a time
  for (let i = 1; i < LADDER.length; i++) expect(needOf(LADDER[i]!.model, LADDER[i]!.effort) >= needOf(LADDER[i - 1]!.model, LADDER[i - 1]!.effort)).toBe(true)
})

test('a hard job on a Cheap main chat is handed to stronger subagents', () => {
  const hard = { model: 'opus' as const, effort: 'high' as const }
  const hint = delegateHint(hard, 'cheap', 'balanced')!
  expect(hint.includes('subagents')).toBe(true)
  expect(hint.includes('opus at high')).toBe(true)
  // a job the level runs well, or subagents no stronger than the main chat: no hint
  expect(delegateHint({ model: 'sonnet', effort: 'medium' }, 'cheap', 'balanced')).toBe(undefined)
  expect(delegateHint(hard, 'cheap', 'cheap')).toBe(undefined)
  expect(delegateHint(hard, 'balanced', 'smart')).toBe(undefined)
})

test('a cheaper model is used only when it costs no more with the caches as they are', () => {
  const warmChat = { to: false, from: true }
  expect(moveDownPays('sonnet', 'opus', 50_000, warmChat)).toBe(false)
  expect(moveDownPays('sonnet', 'opus', 50_000, { to: true, from: true })).toBe(true)
  // Haiku is cheap enough to start cold, until its price goes up past 100K tokens
  expect(moveDownPays('haiku', 'opus', 50_000, warmChat)).toBe(true)
  expect(moveDownPays('haiku', 'opus', 150_000, warmChat)).toBe(false)
})

test('a press on a level in the band moves to the next one, round to Cheap', () => {
  expect(nextLevel('cheap')).toBe('balanced')
  expect(nextLevel('balanced')).toBe('smart')
  expect(nextLevel('smart')).toBe('cheap')
})
