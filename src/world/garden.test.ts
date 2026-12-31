import { afterEach, expect, test } from 'vitest'
import { CAGE_SPACES, placeCages, SOLIDS, WALK_AREA } from './garden'
import { stepWalker } from './movement'

afterEach(() => placeCages(['cage-1']))
/** Walks to the wall from the lawn, and says how far it got. */
const reach = (x: number) => {
  const w = { x, z: 3, yaw: 0, speed: 0 }
  for (let i = 0; i < 100; i++) stepWalker(w, { x: 0, y: 1 }, 0, 0.05, SOLIDS, WALK_AREA)
  return w.z
}
test('a bought cage is in the way, and an empty place is not', () => {
  placeCages(['cage-1', 'cage-3'])
  expect(reach(CAGE_SPACES[0].x)).toBeGreaterThan(0.7)
  expect(reach(CAGE_SPACES[2].x)).toBeGreaterThan(0.7)
  expect(reach(CAGE_SPACES[1].x)).toBeLessThan(-0.5)
})
test('the rest of the garden stays as it is', () => {
  const before = SOLIDS.length
  placeCages(['cage-1', 'cage-2', 'cage-3', 'cage-4', 'cage-5', 'cage-6'])
  expect(SOLIDS).toHaveLength(before + 5)
  placeCages(['cage-1'])
  expect(SOLIDS).toHaveLength(before)
})
test('someone standing where a cage appears can walk out', () => {
  const w = { x: CAGE_SPACES[1].x, z: 0, yaw: 0, speed: 0 }
  placeCages(['cage-1', 'cage-2'])
  for (let i = 0; i < 60; i++) stepWalker(w, { x: 0, y: -1 }, 0, 0.05, SOLIDS, WALK_AREA)
  expect(w.z).toBeGreaterThan(0.7)
})
