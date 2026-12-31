import * as THREE from 'three'
import { expect, test } from 'vitest'
import { BENCH, CAGE_SPACES, SHOP_X, SOLIDS } from './garden'
import { createIncubatorView } from './incubatorView'

const shown = (v: ReturnType<typeof createIncubatorView>, name: string) => {
  let seen = 0
  v.root.traverseVisible((o) => void (o.name === name && seen++))
  return seen
}
test('it is there once bought, and shows two eggs only when there are eggs', () => {
  const v = createIncubatorView()
  v.sync(null)
  expect(v.root.visible).toBe(false)
  v.sync({ eggs: null })
  expect(v.root.visible).toBe(true)
  expect(shown(v, 'egg')).toBe(0)
  v.sync({ eggs: { progress: 0.3 } })
  expect(shown(v, 'egg')).toBe(2)
})
test('eggs lie still, and rock when they are about to hatch', () => {
  const v = createIncubatorView()
  const rock = (progress: number) => {
    v.sync({ eggs: { progress } })
    const egg = v.root.getObjectByName('egg')!
    const turns: number[] = []
    for (let i = 0; i < 120; i++) {
      v.update(0.05)
      turns.push(egg.rotation.z)
    }
    return Math.max(...turns) - Math.min(...turns)
  }
  expect(rock(0.5)).toBe(0)
  expect(rock(0.95)).toBeGreaterThan(0.05)
})
test('it stands on the bench, between the first cage and the shop', () => {
  const v = createIncubatorView()
  v.sync({ eggs: null })
  const box = new THREE.Box3().setFromObject(v.root)
  expect(box.min.x).toBeGreaterThan(CAGE_SPACES[0].x + 0.95)
  expect(box.max.x).toBeLessThan(SHOP_X - 0.95)
  expect(Math.abs(box.min.y - BENCH.top)).toBeLessThan(0.01)
  // The bench is in the way of walkers, and stays behind the path of the dog and the fox.
  const solid = SOLIDS.find((b) => BENCH.x > b.minX && BENCH.x < b.maxX && b.maxZ > 0)!
  expect(solid.maxZ).toBeLessThan(0.6)
  expect(box.min.z).toBeGreaterThan(solid.minZ - 0.01)
  expect(box.max.z).toBeLessThan(solid.maxZ + 0.01)
})
