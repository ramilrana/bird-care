import { expect, test } from 'vitest'
import { nearestSpot, stepWalker, type Box2, type Walker } from './movement'

const field: Box2 = { minX: -10, maxX: 10, minZ: -10, maxZ: 10 }
const wall: Box2 = { minX: -1, maxX: 1, minZ: -2, maxZ: -1 }
const at = (x = 0, z = 0): Walker => ({ x, z, yaw: 0, speed: 0 })
const inside = (w: Walker, b: Box2) => w.x > b.minX && w.x < b.maxX && w.z > b.minZ && w.z < b.maxZ
const walk = (w: Walker, move: { x: number; y: number }, seconds: number, solids: Box2[] = [], look = 0, dt = 0.05) => {
  for (let i = 0; i < Math.round(seconds / dt); i++) stepWalker(w, move, look, dt, solids, field)
}

test('walking forward for a second covers 1.4 meters, away from the camera', () => {
  const w = at()
  walk(w, { x: 0, y: 1 }, 1)
  expect(w.z).toBeCloseTo(-1.4)
  expect(w.x).toBeCloseTo(0)
  expect(w.speed).toBeCloseTo(1.4)
})
test('walking diagonally is no faster', () => {
  const w = at()
  walk(w, { x: 1, y: 1 }, 1)
  expect(Math.hypot(w.x, w.z)).toBeCloseTo(1.4)
})
test('forward follows where the camera looks', () => {
  const w = at()
  walk(w, { x: 0, y: 1 }, 1, [], Math.PI / 2)
  expect(w.x).toBeCloseTo(-1.4)
})
test('the body turns to face the way it walks', () => {
  const w = at()
  walk(w, { x: 1, y: 0 }, 1)
  expect(Math.sin(w.yaw)).toBeCloseTo(1, 1)
})
test('a solid stops you, and you slide along it', () => {
  const w = at(0, 0)
  walk(w, { x: 0.5, y: 0.5 }, 0.9, [wall])
  expect(inside(w, wall)).toBe(false)
  expect(w.z).toBeGreaterThan(-1)
  expect(w.x).toBeGreaterThan(0.4)
})
test('a slow device cannot step through a solid', () => {
  const w = at(0, -0.9)
  for (let i = 0; i < 20; i++) {
    stepWalker(w, { x: 0, y: 1 }, 0, 0.25, [wall], field)
    expect(inside(w, wall)).toBe(false)
  }
})
test('the garden has edges', () => {
  const w = at(9.5, 0)
  walk(w, { x: 1, y: 0 }, 3)
  expect(w.x).toBeLessThanOrEqual(10)
})
test('standing still means no speed', () => {
  const w = at()
  walk(w, { x: 0, y: 1 }, 0.5)
  stepWalker(w, { x: 0, y: 0 }, 0, 0.05, [], field)
  expect(w.speed).toBe(0)
})
test('the nearest spot in reach is found', () => {
  const spots = [
    { id: 'cage-1' as const, x: 0, z: 0 },
    { id: 'shop' as const, x: 3, z: 0 },
  ]
  expect(nearestSpot(at(1, 0.5), spots)).toBe('cage-1')
  expect(nearestSpot(at(2, 0), spots)).toBe('shop')
  expect(nearestSpot(at(0, 5), spots)).toBeNull()
})
