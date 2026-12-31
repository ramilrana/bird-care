import { expect, test } from 'vitest'
import { blendPose, MOODS, poseFor, type BirdPose } from './animate'

test('a sleeping bird closes its eyes', () => {
  expect(poseFor('sleep', 5, 1).eyelid).toBeGreaterThan(0.9)
  expect(poseFor('idle', 5, 1).eyelid).toBeLessThan(0.5)
})
test('a sick bird puffs up its feathers', () => {
  expect(poseFor('sick', 5, 1).puff).toBeGreaterThan(poseFor('idle', 5, 1).puff)
})
test('two birds do not move in step', () => {
  expect(poseFor('idle', 5, 1)).not.toEqual(poseFor('idle', 5, 2))
})
test('eating and drinking bring the head down', () => {
  const lowest = (m: 'eat' | 'drink' | 'idle') => Math.max(...Array.from({ length: 300 }, (_, i) => poseFor(m, i / 60, 1).headPitch))
  expect(lowest('eat')).toBeGreaterThan(lowest('idle') + 0.3)
  expect(lowest('drink')).toBeGreaterThan(lowest('idle') + 0.3)
})
test.each(MOODS)('%s never jerks', (mood) => {
  let last = poseFor(mood, 0, 3)
  for (let i = 1; i <= 1200; i++) {
    const pose = poseFor(mood, i / 60, 3)
    for (const k of ['bodyPitch', 'headYaw', 'headPitch', 'headRoll', 'wing'] as const) {
      expect(Math.abs(pose[k] - last[k]), `${k} at ${i / 60}s`).toBeLessThanOrEqual(0.35)
    }
    last = pose
  }
})
test('changing mood moves smoothly from one pose to the other', () => {
  const a = poseFor('idle', 1, 1)
  const b = poseFor('sleep', 1, 1)
  expect(blendPose(a, b, 0)).toEqual(a)
  expect(blendPose(a, b, 1)).toEqual(b)
  const mid: BirdPose = blendPose(a, b, 0.5)
  expect(mid.eyelid).toBeCloseTo((a.eyelid + b.eyelid) / 2)
})
