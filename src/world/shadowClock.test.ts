import { expect, test } from 'vitest'
import { createShadowClock } from './shadowClock'

/** Counts how often shadows are redrawn. */
const redraws = (clock: ReturnType<typeof createShadowClock>, calm: boolean, seconds: number, x = 0) => {
  let n = 0
  for (let i = 0; i < 30 * seconds; i++) if (clock(1 / 30, x, calm)) n++
  return n
}
test('shadows are drawn in the very first picture', () => {
  expect(createShadowClock()(0, 0, false)).toBe(true)
  expect(createShadowClock()(0, 0, true)).toBe(true)
})
test('in the garden they are redrawn 7 or 8 times a second', () => {
  const n = redraws(createShadowClock(), false, 10)
  expect(n).toBeGreaterThanOrEqual(70)
  expect(n).toBeLessThanOrEqual(85)
})
test('in the close-up of the birds they are redrawn about twice a second', () => {
  const n = redraws(createShadowClock(), true, 10)
  expect(n).toBeGreaterThanOrEqual(18)
  expect(n).toBeLessThanOrEqual(21)
})
test('opening or closing the close-up redraws them at once, as the cage front and the fox come and go', () => {
  const clock = createShadowClock()
  clock(0, 0, false)
  expect(clock(0.01, 0, true)).toBe(true)
  expect(clock(0.01, 0, true)).toBe(false)
  expect(clock(0.01, 0, false)).toBe(true)
})
test('they are redrawn at once when they move along the garden', () => {
  const clock = createShadowClock()
  clock(0, 0, true)
  expect(clock(0.01, 1, true)).toBe(true)
  expect(clock(0.01, 1, true)).toBe(false)
})
