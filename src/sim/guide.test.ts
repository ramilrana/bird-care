import { expect, test } from 'vitest'
import { readSaveFile, writeSaveFile } from '../save/file'
import { collectDroppings, play, refill, sellDroppings } from './actions'
import { GUIDE_STEPS, guideDid, skipGuide, startGuide } from './guide'
import { newGame } from './newGame'

const started = () => {
  const s = newGame('girl')
  startGuide(s)
  return s
}
test('a new game has something to do for every step', () => {
  const s = started()
  expect(s.guide).toEqual(['open', 'feed', 'water', 'play', 'clean', 'sell', 'end'])
  for (const act of [() => refill(s, 'cage-1', 'food'), () => refill(s, 'cage-1', 'water'), () => play(s, 'cage-1'), () => collectDroppings(s, 'cage-1'), () => sellDroppings(s)]) expect(act().ok).toBe(true)
  // The birds are well, and nobody is asked for help yet.
  for (const b of s.cages[0].birds) expect(Math.min(b.hunger, b.thirst, b.health)).toBe(100)
})
test('steps done out of order count, and doing one twice changes nothing', () => {
  const s = started()
  guideDid(s, 'open')
  guideDid(s, 'play')
  guideDid(s, 'play')
  expect(s.guide).toEqual(['feed', 'water', 'clean', 'sell', 'end'])
  for (const step of GUIDE_STEPS) guideDid(s, step)
  expect(s.guide).toBeNull()
  guideDid(s, 'feed')
  expect(s.guide).toBeNull()
})
test('it can be skipped for good', () => {
  const s = started()
  skipGuide(s)
  expect(s.guide).toBeNull()
})
test('a save keeps the place, and a silly one is refused', () => {
  const s = started()
  guideDid(s, 'open')
  expect(readSaveFile(writeSaveFile(s, 1))).toEqual(s)
  for (const guide of [['dance'], ['feed', 'feed'], [], 'feed', undefined]) expect(readSaveFile(writeSaveFile({ ...s, guide } as never, 1)), JSON.stringify(guide)).toBeNull()
})
