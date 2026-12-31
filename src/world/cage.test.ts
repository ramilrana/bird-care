import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, expect, test, vi } from 'vitest'
import { ITEM_IDS, type ItemId } from '../sim/types'
import { createCageView, type CageView } from './cage'

let cage: CageView
beforeAll(async () => {
  const file = readFileSync('public/models/cage.glb')
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')
  cage = createCageView(gltf.scene)
})

const visibleParts = () => {
  const names: string[] = []
  cage.root.traverseVisible((o) => names.push(...((o.userData.parts as string[] | undefined) ?? [o.name])))
  return names
}

test('there is room for a pair to sit apart', () => {
  expect(cage.perchSeats.length).toBeGreaterThanOrEqual(2)
  cage.perchSeats.forEach((a, i) =>
    cage.perchSeats.slice(i + 1).forEach((b) => expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(0.08)),
  )
})
test('every seat touches the branch, not the air beside it', () => {
  const branches: THREE.Object3D[] = []
  cage.root.updateMatrixWorld(true)
  cage.root.traverse((o) => /_perch$/.test(o.name) && branches.push(o))
  for (const seat of cage.perchSeats) {
    const ray = new THREE.Raycaster(cage.root.localToWorld(seat.position.clone()).add(new THREE.Vector3(0, 0.05, 0)), new THREE.Vector3(0, -1, 0))
    const hit = ray.intersectObjects(branches, true)[0]
    expect(hit).toBeTruthy()
    expect(Math.abs(hit.distance - 0.05)).toBeLessThan(0.002)
  }
})
test('the starting cage shows its basic parts and hides what is sold later', () => {
  const shown = visibleParts()
  for (const n of ['front', 'nest_a', 'low_perch', 'right_perch', 'food_rack', 'cup_a', 'bottle', 'mesh_back']) expect(shown).toContain(n)
  for (const n of ['swing', 'hoop', 'ladder', 'shelf', 'forage', 'bath_dish', 'cover_left', 'nest_b', 'cup_b', 'toy', 'top_perch']) expect(shown).not.toContain(n)
})
const PARTS: Record<ItemId, string[]> = {
  feeder2: ['cup_b'],
  bottle2: ['bottle_2'],
  ladder: ['ladder'],
  shelf: ['shelf', 'shelf_mount_a', 'shelf_mount_b', 'shelf_mount_c', 'shelf_mount_d'],
  swing: ['swing', 'swing_seat', 'bead_a', 'bead_b'],
  hoop: ['hoop', 'hoop_hang'],
  forage: ['forage'],
  bath: ['bath_dish', 'bath_hood'],
  covers: ['cover_left', 'cover_right'],
  nest2: ['nest_b', 'lid_b'],
}
const bare = () => {
  cage.setItems([])
  return visibleParts()
}
test.each([...ITEM_IDS])('buying %s shows its own parts and nothing else', (id) => {
  const before = bare()
  cage.setItems([id])
  const added = visibleParts().filter((n) => n && !before.includes(n))
  expect(added.filter((n) => !/^(seed|water)_2$/.test(n)).sort()).toEqual([...PARTS[id]].sort())
  cage.setItems([])
  expect(visibleParts()).toEqual(before)
})
test('a cage with everything draws in few steps, and none of it is drawn in the close-up', () => {
  const steps = () => {
    let n = 0
    cage.root.traverseVisible((o) => void (o instanceof THREE.Mesh && n++))
    return n
  }
  cage.setItems([])
  cage.setLevels(2, 2, 0)
  const before = steps()
  cage.setItems([...ITEM_IDS])
  expect(steps() - before).toBeLessThanOrEqual(13)
  cage.setItemsVisible(false)
  expect(steps()).toBe(before)
  cage.setItemsVisible(true)
  expect(steps() - before).toBeGreaterThan(5)
  cage.setItems([])
  cage.setLevels(1, 1, 0)
})
test('the same items are not built again, and old shapes are freed', () => {
  cage.setItems(['swing'])
  const swing = () => cage.root.getObjectByName('items')!.children.filter((o) => o instanceof THREE.Mesh) as THREE.Mesh[]
  const [first] = swing()
  const freed = vi.fn()
  first.geometry.addEventListener('dispose', freed)
  cage.setItems(['swing'])
  expect(swing()[0]).toBe(first)
  cage.setItems(['swing', 'hoop'])
  expect(freed).toHaveBeenCalled()
  cage.setItems([])
})
test('the first cup and bottle fill before the second', () => {
  const shown = (n: string) => {
    let o: THREE.Object3D | null = cage.root.getObjectByName(n)!
    for (; o; o = o.parent) if (!o.visible) return false
    return true
  }
  cage.setLevels(2, 2, 0)
  expect([shown('seed_2'), shown('water_2')]).toEqual([false, false])
  cage.setItems(['feeder2', 'bottle2'])
  expect([shown('seed_2'), shown('water_2')]).toEqual([true, true])
  const full = cage.root.getObjectByName('seed')!.position.y
  expect(cage.root.getObjectByName('seed_2')!.position.y).toBeCloseTo(full)
  cage.setLevels(1.5, 0.5, 0)
  expect(cage.root.getObjectByName('seed')!.position.y).toBeCloseTo(full)
  expect(cage.root.getObjectByName('seed_2')!.position.y).toBeLessThan(full - 0.01)
  expect([shown('seed_2'), shown('water_2')]).toEqual([true, false])
  cage.setItems([])
  cage.setLevels(1, 1, 0)
})
test('droppings never land in the tray, the bath or on the ladder', () => {
  cage.setLevels(1, 1, 10)
  for (const id of ['forage', 'bath', 'ladder'] as const) {
    cage.setItems([id])
    const box = new THREE.Box3().setFromObject(cage.root.getObjectByName('items')!)
    for (const p of cage.floorSpots) expect(box.distanceToPoint(p.clone().setY(box.min.y)), id).toBeGreaterThan(0.02)
  }
  cage.setItems([])
})
test('two birds have room at the two feeders, and at the two bottles', () => {
  for (const [a, b] of [cage.feederSpots, cage.bottleSpots]) expect(a.position.distanceTo(b.position)).toBeGreaterThanOrEqual(0.08)
})
test('droppings, food and water follow the numbers', () => {
  const count = () => cage.root.getObjectByName('droppings')!.children.filter((c) => c.visible).length
  cage.setLevels(1, 1, 3)
  expect(count()).toBe(3)
  const full = cage.root.getObjectByName('seed')!.position.y
  cage.setLevels(0.25, 0, 99)
  expect(count()).toBe(10)
  expect(cage.root.getObjectByName('seed')!.position.y).toBeLessThan(full)
  expect(cage.root.getObjectByName('water')!.visible).toBe(false)
})
test('the front wire can be opened for the close-up', () => {
  cage.setFrontVisible(false)
  expect(visibleParts()).not.toContain('mesh_front')
  expect(visibleParts()).toContain('mesh_back')
  cage.setFrontVisible(true)
  expect(visibleParts()).toContain('mesh_front')
})
