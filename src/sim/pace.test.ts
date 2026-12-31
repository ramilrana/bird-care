import { expect, test } from 'vitest'
import { advance } from './advance'
import { applyAway } from './away'
import { CONFIG } from './config'
import { newGame } from './newGame'

/** Hunger and breeding were made quicker. These are real minutes of play. */
const minutes = (n: number) => (n * 60_000) / CONFIG.dayMs
const until = (s: ReturnType<typeof newGame>, done: () => boolean, each = () => {}) => {
  let n = 0
  while (!done() && n < 60) {
    each()
    advance(s, minutes(0.05))
    n += 0.05
  }
  return n
}
test('with an empty feeder a bird goes from full to starving in 2 and a half minutes', () => {
  const s = newGame('girl')
  s.cages[0].feeder = 0
  expect(until(s, () => s.cages[0].birds[0].hunger <= 0)).toBeCloseTo(2.5, 0)
})
test('a happy pair lays after 4 minutes, and the young are grown 7 and a half minutes later', () => {
  const s = newGame('girl')
  const care = () => {
    Object.assign(s.cages[0], { feeder: 4, bottle: 4, droppings: 0 })
    for (const b of s.cages[0].birds) b.happiness = 100
  }
  expect(until(s, () => s.cages[0].eggs.length > 0, care)).toBeCloseTo(4, 0)
  const grown = until(s, () => s.birdsRaised === 2, care)
  expect(grown).toBeGreaterThan(7.2)
  expect(grown).toBeLessThan(7.8)
})
test('a starving, thirsty bird still leaves 5 minutes to save it', () => {
  const s = newGame('girl')
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  for (const b of s.cages[0].birds) Object.assign(b, { hunger: 0, thirst: 0 })
  expect(until(s, () => s.over)).toBeCloseTo(5, 0)
})
test('time away is 30 times slower than play: an hour and a quarter is 1 game day', () => {
  expect(applyAway(newGame('girl'), 1.25 * 3_600_000).gameDays).toBeCloseTo(1)
})
test('there are 2 safe minutes after coming back', () => {
  const s = newGame('girl')
  applyAway(s, 24 * 3_600_000)
  expect(s.graceDays).toBeCloseTo(minutes(2))
})
