import { expect, test } from 'vitest'
import { createPace } from './pace'

const run = (pace: ReturnType<typeof createPace>, fps: number, seconds: number) => {
  let scale = 1
  for (let i = 0; i < fps * seconds; i++) scale = pace(1 / fps)
  return scale
}
test('a smooth game keeps its full sharpness', () => {
  expect(run(createPace(), 60, 60)).toBe(1)
  expect(run(createPace(), 30, 60)).toBe(1)
})
test('a struggling game becomes less sharp, step by step, down to a limit', () => {
  const pace = createPace()
  const first = run(pace, 15, 6)
  expect(first).toBeLessThan(1)
  expect(first).toBeGreaterThan(0.6)
  const last = run(pace, 15, 60)
  expect(last).toBeLessThan(first)
  expect(last).toBeGreaterThanOrEqual(0.55)
})
test('one short stutter changes nothing', () => {
  const pace = createPace()
  run(pace, 60, 5)
  for (let i = 0; i < 4; i++) pace(0.1)
  expect(run(pace, 60, 10)).toBe(1)
})
test('the slow first seconds do not count', () => {
  const pace = createPace()
  run(pace, 10, 2)
  expect(run(pace, 60, 20)).toBe(1)
})
