import { expect, test } from 'vitest'
import { walkBlend } from './walk'

test('standing still is all idle', () => {
  expect(walkBlend(0)).toEqual({ idle: 1, walk: 0, walkRate: 1 })
})
test('normal walking is all walk at normal pace', () => {
  const b = walkBlend(1.4)
  expect(b.walk).toBe(1)
  expect(b.walkRate).toBeCloseTo(1)
})
test('a slow walk takes slower steps, so feet do not slide', () => {
  expect(walkBlend(0.7).walkRate).toBeCloseTo(0.5)
})
test('the two animations always add up to one whole', () => {
  for (let s = 0; s <= 2; s += 0.05) {
    const b = walkBlend(s)
    expect(b.idle + b.walk).toBeCloseTo(1)
  }
})
