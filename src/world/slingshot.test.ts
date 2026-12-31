import * as THREE from 'three'
import { beforeEach, expect, test } from 'vitest'
import { createSlingshot, type Slingshot } from './slingshot'

/** Out in the open, where nothing is in the way. */
const X = 20
const hand = new THREE.Vector3(X, 1.2, 4)
let scene: THREE.Scene
let sling: Slingshot
beforeEach(() => {
  scene = new THREE.Scene()
  sling = createSlingshot(scene)
})
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const fly = (target: THREE.Vector3 | null, seconds = 2) => {
  let hits = 0
  for (let t = 0; t < seconds; t += 1 / 30) hits += sling.update(1 / 30, target)
  return hits
}
const balls = () => scene.children.filter((o) => o.visible)

test.each([2, 4, 8])('a ball aimed at the fox from %i meters hits it once', (far) => {
  const fox = V(X + 0.5, 0, 4 - far)
  expect(sling.shoot(hand, fox.clone().setY(0.25))).toBe(true)
  expect(fly(fox)).toBe(1)
  expect(balls()).toHaveLength(0)
})
test('a near miss counts, a clear miss does not', () => {
  const fox = V(X, 0, 0)
  sling.shoot(hand, V(X + 0.4, 0.25, 0))
  expect(fly(fox)).toBe(1)
  sling.shoot(hand, V(X + 0.75, 0.25, 0))
  expect(fly(fox)).toBe(0)
})
test('two quick shots give one ball', () => {
  expect(sling.shoot(hand, V(X, 0, 0))).toBe(true)
  expect(sling.shoot(hand, V(X, 0, 0))).toBe(false)
  fly(null, 0.7)
  expect(sling.shoot(hand, V(X, 0, 0))).toBe(true)
})
test('balls do not pile up, and their shapes are used again', () => {
  for (let i = 0; i < 40; i++) {
    sling.shoot(hand, V(X, 0.2, 0))
    fly(null, 0.7)
  }
  fly(null, 3)
  expect(balls()).toHaveLength(0)
  expect(scene.children.length).toBeLessThanOrEqual(6)
  expect(new Set(scene.children.map((o) => (o as THREE.Mesh).geometry)).size).toBe(1)
})
test('a slow picture does not let a ball jump through the fox', () => {
  const fox = V(X, 0, 0)
  sling.shoot(hand, fox.clone().setY(0.25))
  let hits = 0
  for (let i = 0; i < 10; i++) hits += sling.update(0.1, fox)
  expect(hits).toBe(1)
})
test('a ball stops at the cage and the shop', () => {
  const [behind, front] = [V(0, 0, -0.9), V(0, 1, 3)]
  sling.shoot(front, behind.clone().setY(0.25))
  expect(fly(behind)).toBe(0)
})
