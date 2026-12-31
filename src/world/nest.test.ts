import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeEach, expect, test } from 'vitest'
import { chickStage } from './bird/chick'
import { createCageView, type CageView } from './cage'

let cage: CageView
beforeEach(async () => {
  const file = readFileSync('public/models/cage.glb')
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')
  cage = createCageView(gltf.scene, 'low')
})
const part = (name: string) => cage.root.getObjectByName(name)!
const box = (name: string) => {
  cage.root.updateMatrixWorld(true)
  return new THREE.Box3().setFromObject(part(name), true)
}
const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += 0.02) cage.nest.update(0.02)
}
const eggs = () => {
  const list: THREE.Object3D[] = []
  cage.root.traverse((o) => void (o.name === 'egg' && o.visible && list.push(o)))
  return list
}

test('the nest box and its lid are parts of their own', () => {
  for (const n of ['nest_a', 'lid_a']) expect(part(n)).toBeInstanceOf(THREE.Mesh)
})
test('the lid opens at its back edge and closes exactly', () => {
  const shut = box('lid_a')
  cage.nest.setOpen(true)
  run(0.3)
  const half = box('lid_a')
  expect(half.max.y).toBeGreaterThan(shut.max.y + 0.03)
  run(0.4)
  const open = box('lid_a')
  // It stands up behind the box: tall now, and out of the way of the opening.
  const [normal] = [new THREE.Vector3(0, 1, 0).transformDirection(part('lid_a').matrixWorld)]
  const angle = THREE.MathUtils.radToDeg(normal.angleTo(new THREE.Vector3(0, 1, 0)))
  expect(angle).toBeGreaterThanOrEqual(100)
  expect(angle).toBeLessThanOrEqual(115)
  expect(open.max.z).toBeLessThan(shut.min.z + 0.02)
  expect(open.min.y).toBeLessThan(shut.min.y + 0.005)
  cage.nest.setOpen(false)
  run(0.7)
  const again = box('lid_a')
  expect(again.min.distanceTo(shut.min)).toBeLessThan(1e-6)
  expect(again.max.distanceTo(shut.max)).toBeLessThan(1e-6)
})
test('the eggs shown are the eggs laid', () => {
  expect(eggs()).toHaveLength(0)
  cage.nest.setEggs([0.2, 0.9])
  expect(eggs()).toHaveLength(2)
  const cracked = eggs().map((e) => e.getObjectByName('crack')!.visible)
  expect(cracked).toEqual([false, true])
  cage.nest.setEggs([0.2])
  expect(eggs()).toHaveLength(1)
})
test('every egg, chick and mother place is inside the box', () => {
  cage.nest.setEggs([0, 0])
  const inside = box('nest_a').expandByScalar(-0.02)
  const places = [...eggs().map((e) => e.getWorldPosition(new THREE.Vector3())), ...cage.nest.chickSpots.map((s) => s.position), cage.nest.motherSpot.position]
  expect(places).toHaveLength(5)
  for (const p of places) expect(inside.containsPoint(p)).toBe(true)
})
test('nothing inside a closed box is drawn', () => {
  cage.nest.setEggs([0, 0])
  const drawn = () => {
    let n = 0
    cage.root.traverseVisible((o) => void (o.name === 'egg' && n++))
    return n
  }
  expect(drawn()).toBe(0)
  cage.nest.setOpen(true)
  run(0.1)
  expect(drawn()).toBe(2)
  cage.nest.setOpen(false)
  run(0.7)
  expect(drawn()).toBe(0)
})
test('a chick gets its feathers after a day', () => {
  expect([chickStage(0), chickStage(0.5), chickStage(1), chickStage(1.5)]).toEqual(['hatchling', 'hatchling', 'fledgling', 'fledgling'])
})
