import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, beforeEach, expect, test, vi } from 'vitest'
import { CONFIG } from '../sim/config'
import { newGame } from '../sim/newGame'
import { ITEM_IDS, type Cage } from '../sim/types'
import { AVIARY, aviarySeats, createAviaryView } from './aviary'
import { createFarBird } from './bird/far'
import { BIRD_LOOKS } from './bird/looks'
import type { CageView } from './cage'
import { createCageLife } from './cageLife'
import { CAGE_SPACES } from './garden'
import { aviaryShot, nestShot, upgradesShot } from './shots'

// Feathers are drawn on a canvas, which this test has no need to see.
const pen: unknown = new Proxy(() => {}, { get: () => pen, set: () => true })
vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })

let source: THREE.Object3D
let view: CageView
beforeAll(async () => {
  const f = readFileSync('public/models/cage.glb')
  source = (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer, '')).scene
})
beforeEach(() => {
  view = createAviaryView(source, 'low')
})
const home = (grown = 2, chicks = 0): Cage => {
  const [c] = newGame('girl').cages
  const bird = (i: number, up: boolean) => ({ ...c.birds[i % 2], id: `bird-${40 + i}`, breed: 'macaw' as const, look: 'macaw-scarlet', grown: up, ageDays: up ? 30 : 0.1 })
  return { ...c, id: 'aviary-2', birds: [...Array.from({ length: grown }, (_, i) => bird(i, true)), ...Array.from({ length: chicks }, (_, i) => bird(i + 10, false))] }
}
const seen = (name: string) => {
  let n = 0
  view.root.traverseVisible((o) => void (o.name === name && n++))
  return n
}

test('six macaws sit side by side on the long branch, inside the walls', () => {
  const seats = view.perchSeats.slice(0, 6)
  expect(seats.length).toBe(6)
  expect(aviarySeats()).toBe(view.perchSeats)
  const xs = seats.map((s) => s.position.x).sort((a, b) => a - b)
  const gap = Math.min(...xs.slice(1).map((x, i) => x - xs[i]))
  for (const look of ['macaw-scarlet', 'macaw-blue-gold', 'macaw-green-winged', 'african-grey']) {
    const g = createFarBird(BIRD_LOOKS[look]).geometry
    g.computeBoundingBox()
    const wide = g.boundingBox!.max.x - g.boundingBox!.min.x
    expect(wide, look).toBeLessThan(gap)
    expect(Math.max(...xs) + wide / 2).toBeLessThan(AVIARY.half)
  }
  for (const s of seats) expect(s.position.y).toBeGreaterThan(1.15)
})
test('each upgrade has its own part, seen only once it is bought', () => {
  for (const id of ITEM_IDS) {
    view.setItems([id])
    expect(seen(`item:${id}`), id).toBe(1)
    expect(ITEM_IDS.filter((x) => seen(`item:${x}`))).toEqual([id])
    let triangles = 0
    view.root.getObjectByName(`item:${id}`)!.traverse((o) => void (o instanceof THREE.Mesh && (triangles += o.geometry.attributes.position.count / 3)))
    expect(triangles, id).toBeGreaterThan(10)
  }
  // The bowls are in the close view too, so the second ones stay.
  view.setItems([...ITEM_IDS])
  view.setItemsVisible(false)
  expect(ITEM_IDS.filter((x) => seen(`item:${x}`))).toEqual(['feeder2', 'bottle2'])
})
test('food and water sink in their bowls, and the second pair needs the second bowls', () => {
  const y = (name: string) => view.root.getObjectByName(name)!.position.y
  view.setLevels(1, 1, 3)
  const full = y('seed')
  view.setLevels(0.3, 0, 3)
  expect(y('seed')).toBeLessThan(full)
  expect([seen('water'), seen('seed_2'), seen('water_2')]).toEqual([0, 0, 0])
  view.setItems(['feeder2', 'bottle2'])
  view.setLevels(2, 1.5, 0)
  expect([seen('seed_2'), seen('water_2')]).toEqual([1, 1])
})
test('macaw chicks in the large nest have their own size, not a doubled one', () => {
  const life = createCageLife(view, 'low')
  life.sync(home(2, 2))
  life.setNestOpen(true)
  life.update(1)
  const chick = view.root.getObjectByName('bird:bird-50')!
  view.root.updateMatrixWorld(true)
  expect(chick.getWorldScale(new THREE.Vector3()).x).toBeCloseTo(1, 5)
  const at = chick.getWorldPosition(new THREE.Vector3())
  expect(Math.abs(at.x + 0.8)).toBeLessThan(0.2)
  expect(at.y).toBeGreaterThan(1.2)
  expect(at.y).toBeLessThan(1.5)
})
test('the camera looks into the nest from under the roof', () => {
  const shot = nestShot(view.nest, 2.6, CAGE_SPACES[1], view.nestPlace)
  const p = shot.from.clone().sub(CAGE_SPACES[1])
  const roof = AVIARY.eaves + (AVIARY.ridge - AVIARY.eaves) * (1 - Math.abs(p.z - (AVIARY.back + AVIARY.front) / 2) / ((AVIARY.front - AVIARY.back) / 2))
  expect(p.y).toBeLessThan(roof - 0.03)
})
test.each([2.6, 1.8, 0.6])('all six are in the free part of the picture, screen shape %f', (aspect) => {
  const shot = aviaryShot(view.perchSeats, aspect, CONFIG.cage.maxBirds)
  const camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.05, 100)
  camera.position.copy(shot.from)
  camera.lookAt(shot.target)
  camera.updateMatrixWorld(true)
  camera.updateProjectionMatrix()
  for (const s of view.perchSeats.slice(0, 6)) {
    for (const [dx, dy] of [[-0.14, 0.4], [0.14, 0.4], [0, -0.45]]) {
      const p = s.position.clone().add(new THREE.Vector3(dx, dy, 0)).add(CAGE_SPACES[1]).project(camera)
      const [x, y] = [p.x + shot.shift![0], p.y + shot.shift![1]]
      expect(x).toBeGreaterThan(-1)
      expect(x).toBeLessThan(aspect < 1 ? 1 : 0.06)
      expect(y).toBeLessThan(1)
      expect(y).toBeGreaterThan(aspect < 1 ? 0.1 : -1)
    }
  }
})
test('macaws have a place at every toy, clear of the walls and of each other', () => {
  const spots = (['ladder', 'shelf', 'swing', 'hoop', 'forage', 'bath'] as const).map((id) => view.toySpots[id]!.position)
  for (const p of spots) {
    expect(Math.abs(p.x)).toBeLessThan(AVIARY.half - 0.15)
    expect(p.z).toBeGreaterThan(AVIARY.back + 0.15)
    expect(p.z).toBeLessThan(AVIARY.front - 0.1)
    // The long tail hangs free.
    expect(p.y).toBeGreaterThan(0.45)
  }
  spots.forEach((a, i) => spots.slice(i + 1).forEach((b) => expect(a.distanceTo(b)).toBeGreaterThan(0.3)))
})
test.each([2.6, 1.8, 0.6])('the whole aviary is in the free part of the Upgrades picture, screen shape %f', (aspect) => {
  const shot = upgradesShot(aspect, CAGE_SPACES[1], true)
  const camera = new THREE.PerspectiveCamera(shot.fov, aspect, 0.05, 100)
  camera.position.copy(shot.from)
  camera.lookAt(shot.target)
  camera.updateMatrixWorld(true)
  camera.updateProjectionMatrix()
  for (const x of [-AVIARY.half, AVIARY.half]) for (const y of [0.05, AVIARY.eaves]) for (const z of [AVIARY.back, AVIARY.front]) {
    const p = new THREE.Vector3(x, y, z).add(CAGE_SPACES[1]).project(camera)
    const [px, py] = [p.x + shot.shift![0], p.y + shot.shift![1]]
    expect(Math.abs(px)).toBeLessThan(1.02)
    expect(px).toBeLessThan(aspect < 1 ? 1.02 : 0.1)
    expect(Math.abs(py)).toBeLessThan(1.02)
  }
})
