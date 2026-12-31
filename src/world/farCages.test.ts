import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeAll, beforeEach, expect, test } from 'vitest'
import { newGame } from '../sim/newGame'
import { BREED_IDS, type Cage } from '../sim/types'
import { BREEDS } from '../sim/breeds'
import { aviarySeats } from './aviary'
import { BIRD_LOOKS } from './bird/looks'
import { createFarBird } from './bird/far'
import { createCageView, type CageView } from './cage'
import { createFarCages, type FarCages } from './farCages'
import { CAGE_SPACES } from './garden'

const read = async (path: string) => {
  const f = readFileSync(path)
  return (await new GLTFLoader().parseAsync(f.buffer.slice(f.byteOffset, f.byteOffset + f.byteLength) as ArrayBuffer, '')).scene
}
let real: CageView
let model: THREE.Object3D
let source: THREE.Object3D
let far: FarCages
beforeAll(async () => {
  source = await read('public/models/cage.glb')
  real = createCageView(source)
  model = await read('public/models/cage-far.glb')
})
beforeEach(() => {
  far = createFarCages(model, real.perchSeats, source)
})
const meshes = () => far.root.children as THREE.InstancedMesh[]
const named = (name: string) => meshes().find((m) => m.name === name)!
const birds = () => meshes().filter((m) => m.name.startsWith('birds:')).reduce((n, m) => n + m.count, 0)
const places = (m: THREE.InstancedMesh) =>
  Array.from({ length: m.count }, (_, i) => {
    const t = new THREE.Matrix4()
    m.getMatrixAt(i, t)
    return +new THREE.Vector3().setFromMatrixPosition(t).x.toFixed(2)
  })
const garden = (): Cage[] => {
  const [first] = newGame('girl').cages
  const cage = (n: number, looks: string[]): Cage => ({ ...first, id: `cage-${n}`, birds: looks.map((look, i) => ({ ...first.birds[0], id: `bird-${n}${i}`, look })) })
  return [first, cage(2, ['budgie-blue', 'budgie-green', 'budgie-blue']), cage(4, [])]
}

test('the simple cage is light, and as large as the real one', () => {
  const solid = named('solid').geometry
  expect(solid.attributes.position.count / 3).toBeLessThan(8000)
  expect(solid.attributes.position.count / 3).toBeGreaterThan(3000)
  const size = (g: THREE.BufferGeometry) => (g.computeBoundingBox(), g.boundingBox!.getSize(new THREE.Vector3()))
  const whole = new THREE.Box3().setFromObject(real.root).getSize(new THREE.Vector3())
  // The wheels are left out, so it may be a little lower.
  expect(Math.abs(size(solid).x - whole.x)).toBeLessThan(0.05)
  expect(Math.abs(size(solid).z - whole.z)).toBeLessThan(0.12)
  expect(Math.abs(size(solid).y - whole.y)).toBeLessThan(0.15)
})
test('every bought cage is drawn in its own place, except the full one', () => {
  far.sync(garden(), 'cage-1')
  expect(places(named('solid'))).toEqual([CAGE_SPACES[1].x, CAGE_SPACES[3].x])
  expect(places(named('wire'))).toEqual([CAGE_SPACES[1].x, CAGE_SPACES[3].x])
  expect(birds()).toBe(3)
  far.sync(garden(), 'cage-2')
  expect(places(named('solid'))).toEqual([CAGE_SPACES[0].x, CAGE_SPACES[3].x])
  expect(birds()).toBe(2)
})
test('with one cage there is nothing far away', () => {
  far.sync([newGame('girl').cages[0]], 'cage-1')
  expect(named('solid').count).toBe(0)
  expect(birds()).toBe(0)
})
test('birds the full cage has not made yet are shown simply', () => {
  far.sync(garden(), 'cage-2', 1)
  expect(birds()).toBe(4)
})
test('birds sit on the perch of their own cage, and chicks in the nest are not seen', () => {
  const cages = garden()
  cages[1].birds.push({ ...cages[1].birds[0], id: 'bird-29', grown: false, ageDays: 0 })
  far.sync(cages, 'cage-1')
  far.update(0.02)
  const box = new THREE.Box3()
  const t = new THREE.Matrix4()
  for (const m of meshes().filter((x) => x.name.startsWith('birds:')))
    for (let i = 0; i < m.count; i++) {
      m.getMatrixAt(i, t)
      box.expandByPoint(new THREE.Vector3().setFromMatrixPosition(t))
    }
  expect(birds()).toBe(3)
  expect(Math.abs(box.min.x - (CAGE_SPACES[1].x + real.perchSeats[0].position.x))).toBeLessThan(0.1)
  expect(Math.abs(box.min.y - (CAGE_SPACES[1].y + real.perchSeats[0].position.y))).toBeLessThan(0.05)
})
test('six birds of every species fit side by side on the perch', () => {
  const z = real.perchSeats.slice(0, 6).map((s) => s.position.z).sort((a, b) => a - b)
  const gap = Math.min(...z.slice(1).map((v, i) => v - z[i]))
  for (const look of BREED_IDS.filter((id) => BREEDS[id].home === 'cage').flatMap((id) => BREEDS[id].colors.map((c) => c.look))) {
    const g = createFarBird(BIRD_LOOKS[look]).geometry
    g.computeBoundingBox()
    expect(g.boundingBox!.max.x - g.boundingBox!.min.x, look).toBeLessThan(gap)
  }
})
test('an aviary is drawn as an aviary, with its birds on its own branch', () => {
  const [first] = newGame('girl').cages
  const rio = { ...first.birds[0], id: 'bird-90', breed: 'macaw' as const, look: 'macaw-scarlet' }
  far.sync([first, { ...first, id: 'aviary-3', birds: [rio] }], 'cage-1')
  expect(named('solid').count).toBe(0)
  expect(places(named('aviary'))).toEqual([CAGE_SPACES[2].x])
  expect(places(named('aviaryWire'))).toEqual([CAGE_SPACES[2].x])
  expect(named('aviary').geometry.attributes.position.count / 3).toBeLessThan(8000)
  far.update(0.02)
  const t = new THREE.Matrix4()
  named('birds:macaw-scarlet').getMatrixAt(0, t)
  const at = new THREE.Vector3().setFromMatrixPosition(t).sub(CAGE_SPACES[2])
  expect(at.distanceTo(aviarySeats()[0].position)).toBeLessThan(0.05)
})
