import { expect, test } from 'vitest'
import { detectQuality, QUALITY } from './quality'

test('a phone with little memory gets low detail', () => {
  expect(detectQuality({ touch: true, memoryGB: 3, shortSide: 390 })).toBe('low')
})
test('a phone with plenty of memory gets medium detail', () => {
  expect(detectQuality({ touch: true, memoryGB: 8, shortSide: 390 })).toBe('medium')
})
test('a phone that hides its memory gets low detail', () => {
  expect(detectQuality({ touch: true, shortSide: 390 })).toBe('low')
})
test('a laptop gets high detail', () => {
  expect(detectQuality({ touch: false, memoryGB: 8, shortSide: 900 })).toBe('high')
})
test('low detail leaves out what slow graphics chips struggle with', () => {
  expect(QUALITY.low).toMatchObject({ solidLeaves: true, smoothEdges: false, softShadows: false })
})
test('high detail keeps every effect', () => {
  expect(QUALITY.high).toMatchObject({ solidLeaves: false, smoothEdges: true, softShadows: true })
})
