import { readFileSync } from 'node:fs'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { beforeEach, expect, test, vi } from 'vitest'
import { newBird } from '../sim/breeding'
import { newGame } from '../sim/newGame'
import { ITEM_IDS, type GameState } from '../sim/types'
import { createCageView, type CageView } from './cage'
import { createCageLife, type CageLife } from './cageLife'
import { CAGE_SPACES } from './garden'
import { shiftLens } from './cameraRig'
import { DOG_PLACE } from './dogMover'
import { cageShot, dogShot, nestShot, upgradesShot } from './shots'

// Feathers are drawn on a canvas, which this test has no need to see.
const pen: unknown = new Proxy(() => {}, { get: () => pen, set: () => true })
vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) })

let cage: CageView
let life: CageLife
let s: GameState
beforeEach(async () => {
  const file = readFileSync('public/models/cage.glb')
  const gltf = await new GLTFLoader().parseAsync(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, '')
  cage = createCageView(gltf.scene, 'low')
  life = createCageLife(cage, 'low')
  s = newGame('girl')
})
const young = (ageDays: number, sex: 'male' | 'female' = 'male', grown = ageDays >= 2) => {
  const b = newBird(s, { sex, look: 'lovebird-green', place: 'young', grown, gifted: false, ageDays })
  s.cages[0].birds.push(b)
  return b
}
const run = (seconds: number) => {
  for (let t = 0; t < seconds; t += 0.1) {
    life.sync(s.cages[0])
    life.update(0.1)
  }
}
const model = (id: string) => cage.root.getObjectByName(`bird:${id}`)
const inNest = (id: string) => {
  let o: THREE.Object3D | null = model(id)!
  while (o && o !== cage.nest.contents) o = o.parent
  return !!o
}

test('chicks live in the nest, and grown birds each have a perch place', () => {
  const chick = young(0.2)
  const feathered = young(1.4, 'female')
  run(0.2)
  expect([inNest(chick.id), inNest(feathered.id), inNest('bird-1')]).toEqual([true, true, false])
  run(200)
  expect(inNest(chick.id)).toBe(true)
  s.cages[0].birds.length = 2
  young(3)
  young(3, 'female')
  life.setAttention(true)
  run(3)
  const places = s.cages[0].birds.map((b) => model(b.id)!.position)
  expect(places).toHaveLength(4)
  places.forEach((a, i) => places.slice(i + 1).forEach((b) => expect(a.distanceTo(b)).toBeGreaterThan(0.08)))
})
test('a chick changes its model as it grows, without leaving the old one behind', () => {
  const chick = young(0.2)
  run(0.2)
  const small = model(chick.id)!
  chick.ageDays = 1.2
  run(0.2)
  expect(model(chick.id)).not.toBe(small)
  expect(small.parent).toBeNull()
  Object.assign(chick, { ageDays: 2, grown: true })
  run(0.2)
  expect(inNest(chick.id)).toBe(false)
  let n = 0
  cage.root.traverse((o) => void (o.name === `bird:${chick.id}` && n++))
  expect(n).toBe(1)
})
test('a sold bird disappears and its model is freed', () => {
  const b = young(3)
  run(0.2)
  const freed = vi.fn()
  model(b.id)!.traverse((o) => o instanceof THREE.Mesh && o.geometry.addEventListener('dispose', freed))
  s.cages[0].birds.pop()
  run(0.1)
  expect(model(b.id)).toBeUndefined()
  expect(freed).toHaveBeenCalled()
})
test('the mother goes into the box, and comes out when it is opened so the eggs can be seen', () => {
  s.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i}`, sex, look: 'lovebird-green', progress: 0 }))
  let hidden = false
  for (let i = 0; i < 100 && !hidden; i++) {
    run(1)
    hidden = !model('bird-2')!.visible
  }
  expect(hidden).toBe(true)
  life.setNestOpen(true)
  run(2)
  expect(model('bird-2')!.visible).toBe(true)
  run(40)
  expect(model('bird-2')!.visible).toBe(true)
  expect(cage.nest.contents.visible).toBe(true)
  life.setNestOpen(false)
  run(1)
  expect(cage.nest.contents.visible).toBe(false)
})
test.each([
  [1280, 760],
  [844, 390],
  [780, 300],
  [375, 812],
])('looking into the nest at %i by %i, the eggs are in the free part of the screen', (w, h) => {
  const shot = nestShot(cage.nest, w / h)
  const camera = new THREE.PerspectiveCamera(shot.fov ?? 50, w / h, 0.05, 50)
  camera.position.copy(shot.from)
  camera.lookAt(shot.target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  shiftLens(camera, shot.shift!)
  // Panels are at most 400 pixels or 46% wide at the side, and 56% high at the bottom of a tall screen.
  const right = w > h ? w - Math.min(400, w * 0.46) - 12 : w
  const bottom = w > h ? h : h * 0.44
  for (const { position } of cage.nest.chickSpots) {
    const p = position.clone().add(CAGE_SPACES[0]).project(camera)
    const [x, y] = [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]
    expect(x).toBeGreaterThan(20)
    expect(x).toBeLessThan(right - 20)
    expect(y).toBeGreaterThan(20)
    expect(y).toBeLessThan(bottom - 10)
  }
  // The camera stays inside the roof and clear of the front wall of the box.
  expect(shot.from.y - CAGE_SPACES[0].y).toBeLessThan(1.76)
  expect(shot.from.z).toBeLessThan(-0.24)
  // Straight above, no wall of the box can hide a chick.
  const middle = cage.nest.chickSpots[0].position.x / 2 + cage.nest.chickSpots[1].position.x / 2
  expect(Math.abs(shot.from.x - middle)).toBeLessThan(0.03)
})
test('the new pair takes the front perch, where the close-up and the treat are', () => {
  young(3)
  young(3, 'female')
  run(0.2)
  s.cages[0].birds.splice(0, 2)
  for (const b of s.cages[0].birds) b.place = 'parent'
  life.setAttention(true)
  run(3)
  const front = cage.perchSeats.slice(0, 2)
  for (const b of s.cages[0].birds) expect(Math.min(...front.map((p) => p.position.distanceTo(model(b.id)!.position)))).toBeLessThan(0.001)
  const [a, b] = s.cages[0].birds.map((x) => model(x.id)!.position)
  expect(a.distanceTo(b)).toBeGreaterThan(0.08)
})
test.each([
  [1280, 760],
  [844, 390],
  [700, 320],
])('the cage view at %i by %i shows all four birds in the free part of the screen', (w, h) => {
  young(3)
  young(3, 'female')
  life.setAttention(true)
  run(3)
  const shot = cageShot(cage.perchSeats, w / h, 4)
  const camera = new THREE.PerspectiveCamera(shot.fov ?? 50, w / h, 0.05, 50)
  camera.position.copy(shot.from)
  camera.lookAt(shot.target)
  camera.updateMatrixWorld()
  const right = w - Math.min(400, w * 0.46) - 12
  const seen = s.cages[0].birds.map((b) => {
    // From the feet to the top of the head, about 12 cm.
    return [0, 0.12].map((up) => {
      const p = model(b.id)!.position.clone().add(new THREE.Vector3(0, up, 0)).add(CAGE_SPACES[0]).project(camera)
      return [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]
    })
  })
  expect(seen).toHaveLength(4)
  for (const [x, y] of seen.flat()) {
    expect(x).toBeGreaterThan(right * 0.06)
    expect(x).toBeLessThan(right * 0.94)
    expect(y).toBeGreaterThan(0)
    expect(y).toBeLessThan(h)
  }
  const xs = seen.map(([[x]]) => x).sort((a, b) => a - b)
  xs.slice(1).forEach((x, i) => expect(x - xs[i]).toBeGreaterThan(right * 0.1))
})
test('six birds each have a place on the front perch, and all six fit the cage view', () => {
  for (let i = 0; i < 4; i++) young(3, i % 2 ? 'male' : 'female')
  life.setAttention(true)
  run(3)
  const places = s.cages[0].birds.map((b) => model(b.id)!.position)
  places.forEach((a, i) => places.slice(i + 1).forEach((b) => expect(a.distanceTo(b)).toBeGreaterThan(0.08)))
  for (const [w, h] of [[1280, 760], [780, 300], [700, 320]]) {
    const shot = cageShot(cage.perchSeats, w / h, 6)
    // The camera stays inside the cage.
    expect(Math.abs(shot.from.x)).toBeLessThan(0.84)
    const camera = new THREE.PerspectiveCamera(shot.fov ?? 50, w / h, 0.05, 50)
    camera.position.copy(shot.from)
    camera.lookAt(shot.target)
    camera.updateMatrixWorld()
    const right = w - Math.min(400, w * 0.46) - 12
    for (const at of places) {
      const p = at.clone().add(CAGE_SPACES[0]).project(camera)
      expect(((p.x + 1) / 2) * w).toBeGreaterThan(right * 0.04)
      expect(((p.x + 1) / 2) * w).toBeLessThan(right * 0.96)
    }
  }
})
const drawn = (id: string) => {
  let meshes = 0
  let triangles = 0
  model(id)!.traverseVisible((o) => {
    if (!(o instanceof THREE.Mesh)) return
    meshes++
    const g = o.geometry as THREE.BufferGeometry
    triangles += ((g.index?.count ?? g.attributes.position.count) / 3) * (o instanceof THREE.InstancedMesh ? o.count : 1)
  })
  return { meshes, triangles }
}
test('a bird seen from far away is one light shape, and full detail returns up close', () => {
  run(0.2)
  const near = drawn('bird-1')
  expect(near.meshes).toBeGreaterThan(5)
  life.setDistance(5)
  run(0.2)
  const far = drawn('bird-1')
  expect(far.meshes).toBe(1)
  expect(far.triangles).toBeLessThan(900)
  life.setDistance(0.8)
  run(0.2)
  expect(drawn('bird-1')).toEqual(near)
})
test('feathered young leave the nest box when there are new eggs in it', () => {
  const b = young(1.5)
  run(0.2)
  expect(inNest(b.id)).toBe(true)
  s.cages[0].eggs = [{ id: 'egg-1', sex: 'male', look: 'lovebird-green', progress: 0 }]
  run(0.2)
  expect(inNest(b.id)).toBe(false)
  const others = ['bird-1', 'bird-2'].map((id) => model(id)!.position)
  for (const o of others) expect(o.distanceTo(model(b.id)!.position)).toBeGreaterThan(0.08)
  s.cages[0].eggs = []
  run(0.2)
  expect(inNest(b.id)).toBe(true)
})
test('young birds that leave the nest really land on the perch, and go back into place', () => {
  const b = young(1.2)
  run(0.2)
  s.cages[0].eggs = [{ id: 'egg-1', sex: 'male', look: 'lovebird-green', progress: 0 }]
  run(3)
  const nearest = () => Math.min(...cage.perchSeats.map((p) => p.position.distanceTo(model(b.id)!.position)))
  expect(nearest()).toBeLessThan(0.001)
  s.cages[0].eggs = []
  run(0.1)
  s.cages[0].eggs = [{ id: 'egg-2', sex: 'male', look: 'lovebird-green', progress: 0 }]
  run(0.2)
  s.cages[0].eggs = []
  run(1)
  expect(Math.min(...cage.nest.chickSpots.map((p) => p.position.distanceTo(model(b.id)!.position)))).toBeLessThan(0.001)
})
test('far shapes are shared between birds, so removing one bird leaves the others whole', () => {
  life.setDistance(5)
  const b = young(3)
  run(0.2)
  const far = (id: string) => {
    let found: THREE.Mesh | undefined
    model(id)!.traverseVisible((o) => void (o instanceof THREE.Mesh && (found = o)))
    return found!
  }
  expect(far(b.id).geometry).toBe(far('bird-1').geometry)
  const freed = vi.fn()
  far('bird-1').geometry.addEventListener('dispose', freed)
  s.cages[0].birds.pop()
  run(0.1)
  expect(freed).not.toHaveBeenCalled()
})
test('a young bird keeps its softer color far away', () => {
  life.setDistance(5)
  const b = young(1.5)
  s.cages[0].eggs = [{ id: 'egg-1', sex: 'male', look: 'lovebird-green', progress: 0 }]
  run(0.2)
  const colors = (id: string) => {
    let list: ArrayLike<number> = []
    model(id)!.traverseVisible((o) => void (o instanceof THREE.Mesh && (list = o.geometry.attributes.color.array)))
    return [...Array.from(list).slice(0, 60)]
  }
  expect(colors(b.id)).not.toEqual(colors('bird-1'))
})
test('hungry birds use both feeders at once, each at its own', () => {
  s.cages[0].items = ['feeder2']
  s.cages[0].feeder = 8
  for (const b of s.cages[0].birds) b.hunger = 30
  let apart = 0
  for (let i = 0; i < 60; i++) {
    run(0.5)
    const at = s.cages[0].birds.map((b) => model(b.id)!.position)
    const eating = at.filter((p) => cage.feederSpots.some((f) => f.position.distanceTo(p) < 0.01))
    if (eating.length === 2) apart = Math.max(apart, eating[0].distanceTo(eating[1]))
  }
  expect(apart).toBeGreaterThan(0.08)
})
test.each([
  [1280, 760],
  [844, 390],
  [780, 300],
  [700, 320],
  [400, 800],
])('at %i by %i the upgrades view shows every item in the free part of the screen', (w, h) => {
  cage.setItems([...ITEM_IDS])
  const shot = upgradesShot(w / h)
  const camera = new THREE.PerspectiveCamera(shot.fov ?? 50, w / h, 0.05, 50)
  camera.position.copy(shot.from)
  camera.lookAt(shot.target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  shiftLens(camera, shot.shift!)
  // The post in the middle of the front must not hide the extra nest box: at least its whole hole shows beside it.
  const across = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).add(CAGE_SPACES[0]).project(camera).x
  expect(across(-0.03, 1.39, -0.18)).toBeGreaterThan(across(0.04, 1.39, 0.47))
  const right = w > h ? w - Math.min(400, w * 0.46) - 12 : w
  const bottom = w > h ? h : h * 0.44
  const box = new THREE.Box3().setFromObject(cage.root.getObjectByName('items')!)
  for (const x of [box.min.x, box.max.x])
    for (const y of [box.min.y, box.max.y])
      for (const z of [box.min.z, box.max.z]) {
        const p = new THREE.Vector3(x, y, z).add(CAGE_SPACES[0]).project(camera)
        const [px, py] = [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]
        expect(px).toBeGreaterThan(0)
        expect(px).toBeLessThan(right)
        expect(py).toBeGreaterThan(0)
        expect(py).toBeLessThan(bottom)
      }
})
test('a bird looks sick, or well again, at once', () => {
  life.setAttention(true)
  run(5)
  const moods: string[] = []
  const [pip] = s.cages[0].birds
  for (let i = 0; i < 12; i++) {
    pip.sickDays = i % 2 ? null : 0
    moods.push((run(0.3), model(pip.id)!.userData.mood) === 'sick' ? 'sick' : 'well')
  }
  expect(moods).toEqual(Array.from({ length: 12 }, (_, i) => (i % 2 ? 'well' : 'sick')))
})
test('a drinking bird does not stand in the foraging tray', () => {
  s.cages[0].items = ['forage', 'bottle2']
  s.cages[0].bottle = 8
  run(0.1)
  const tray = new THREE.Box3().setFromObject(cage.root.getObjectByName('items')!.children.find((o) => (o.userData.parts as string[]).includes('forage'))!)
  for (const b of s.cages[0].birds) b.thirst = 20
  let seen = 0
  for (let i = 0; i < 80; i++) {
    run(0.5)
    for (const b of s.cages[0].birds) {
      const at = model(b.id)!
      if (!cage.bottleSpots.some((f) => f.position.distanceTo(at.position) < 0.001)) continue
      seen++
      const body = new THREE.Box3().setFromObject(at)
      expect(body.min.z).toBeGreaterThan(tray.max.z)
    }
  }
  expect(seen).toBeGreaterThan(5)
})
test('a bird taken from the nest or in mid-flight leaves nothing behind', () => {
  s.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i}`, sex, look: 'lovebird-green', progress: 0 }))
  run(0.2)
  for (let i = 0; i < 100 && model('bird-2')!.visible; i++) run(1)
  s.cages[0].birds = s.cages[0].birds.filter((b) => b.id !== 'bird-2')
  run(1)
  expect(model('bird-2')).toBeUndefined()
  life.setNestOpen(true)
  run(3)
  expect(cage.nest.contents.visible).toBe(true)
})
test.each([
  [1280, 760],
  [780, 300],
  [700, 320],
])('at %i by %i the dog\'s bed and bowl are in the free part of its view', (w, h) => {
  const shot = dogShot(w / h)
  const camera = new THREE.PerspectiveCamera(shot.fov ?? 50, w / h, 0.05, 50)
  camera.position.copy(shot.from)
  camera.lookAt(shot.target)
  camera.updateMatrixWorld()
  camera.updateProjectionMatrix()
  if (shot.shift) shiftLens(camera, shot.shift)
  const right = w - Math.min(400, w * 0.46) - 12
  for (const [x, y, z] of [[DOG_PLACE.bed.x - 0.4, 0, 0], [DOG_PLACE.bed.x + 0.4, 0.8, 0.5], [DOG_PLACE.bowl.x, 0, DOG_PLACE.bowl.z + 0.2]]) {
    const p = new THREE.Vector3(x, y, z).project(camera)
    expect(((p.x + 1) / 2) * w).toBeGreaterThan(0)
    expect(((p.x + 1) / 2) * w).toBeLessThan(right)
    expect(((1 - p.y) / 2) * h).toBeGreaterThan(0)
    expect(((1 - p.y) / 2) * h).toBeLessThan(h)
  }
})
test('a treat stays with the cage it was given in', () => {
  life.sync(s.cages[0])
  life.giveTreat()
  life.update(1)
  const sprigs = () => cage.root.children.filter((o) => o.visible && o.name === 'sprig')
  expect(sprigs()).toHaveLength(1)
  life.sync({ ...s.cages[0], id: 'cage-2', birds: [{ ...s.cages[0].birds[0], id: 'bird-90' }] })
  life.update(0.1)
  expect(sprigs()).toHaveLength(0)
  life.update(3)
  expect(model('bird-90')!.userData.mood).not.toBe('treat')
})
test('a sick bird looks sick as soon as its cage is shown', () => {
  for (const b of s.cages[0].birds) Object.assign(b, { sickDays: 0 })
  life.sync(s.cages[0])
  life.setAttention(true)
  life.update(0.1)
  life.update(0.1)
  for (const b of s.cages[0].birds) expect(model(b.id)!.userData.mood).toBe('sick')
})

// --- Toys
const TOYS = ['ladder', 'shelf', 'swing', 'hoop', 'forage', 'bath'] as const
const atToys = () => TOYS.flatMap((id) => s.cages[0].birds.filter((b) => model(b.id)!.position.distanceTo(cage.toySpots[id]!.position) < 0.01).map((b) => [id, b.id]))
test('every toy has a place for a bird, inside the cage', () => {
  for (const id of TOYS) {
    const { x, y, z } = cage.toySpots[id]!.position
    expect(Math.abs(x), id).toBeLessThan(0.9)
    expect(Math.abs(z), id).toBeLessThan(0.45)
    expect(y, id).toBeGreaterThan(0.32)
    expect(y, id).toBeLessThan(1.5)
  }
})
test('birds visit only toys that are there, one at each', () => {
  for (let i = 0; i < 4; i++) young(3, i % 2 ? 'male' : 'female')
  s.cages[0].items = ['swing', 'bath']
  const used = new Set<string>()
  for (let i = 0; i < 400; i++) {
    run(0.5)
    const now = atToys()
    expect(new Set(now.map(([id]) => id)).size).toBe(now.length)
    for (const [id] of now) used.add(id)
  }
  expect(used).toEqual(new Set(['swing', 'bath']))
})
test('birds leave their toys for a close-up, and when a toy is sold', () => {
  for (let i = 0; i < 4; i++) young(3, i % 2 ? 'male' : 'female')
  const until = () => {
    run(0.5)
    for (let i = 0; i < 600 && !atToys().length; i++) run(0.5)
    expect(atToys().length).toBeGreaterThan(0)
  }
  s.cages[0].items = ['swing']
  until()
  s.cages[0].items = []
  run(1.2)
  expect(atToys()).toEqual([])
  s.cages[0].items = [...TOYS]
  until()
  life.setAttention(true)
  run(1.2)
  expect(atToys()).toEqual([])
  run(40)
  expect(atToys()).toEqual([])
})
test('a bird leaves its toy when the nest opens, when it falls sick, and for a treat', () => {
  for (let i = 0; i < 4; i++) young(3, i % 2 ? 'male' : 'female')
  s.cages[0].items = [...TOYS]
  const playing = () => {
    run(0.5)
    for (let i = 0; i < 600 && !atToys().length; i++) run(0.5)
    return atToys()[0][1]
  }
  const sick = playing()
  s.cages[0].birds.find((b) => b.id === sick)!.sickDays = 0
  run(1.5)
  expect(atToys().map(([, id]) => id)).not.toContain(sick)
  s.cages[0].birds.find((b) => b.id === sick)!.sickDays = null
  playing()
  life.setNestOpen(true)
  run(1.2)
  expect(atToys()).toEqual([])
  life.setNestOpen(false)
  playing()
  life.giveTreat()
  run(1.2)
  expect(atToys()).toEqual([])
})

// --- Where a speech bubble goes
test('the place of a head is just over the bird, in the world', () => {
  cage.root.position.copy(CAGE_SPACES[1])
  life.setAttention(true)
  run(3)
  const head = life.headOf('bird-1', new THREE.Vector3())!
  const feet = model('bird-1')!.getWorldPosition(new THREE.Vector3())
  expect(Math.hypot(head.x - feet.x, head.z - feet.z)).toBeLessThan(0.001)
  expect(head.y - feet.y).toBeGreaterThan(0.08)
  expect(head.y - feet.y).toBeLessThan(0.2)
})
test('a chick, a bird that is gone and one inside the nest box have no head to be seen', () => {
  const chick = young(0.2)
  s.cages[0].eggs = [{ id: 'egg-50', sex: 'male', look: 'lovebird-green', progress: 0 }]
  run(0.2)
  const at = new THREE.Vector3()
  expect(life.headOf(chick.id, at)).toBeNull()
  expect(life.headOf('bird-99', at)).toBeNull()
  let hidden = 0
  for (let i = 0; i < 1200; i++) {
    run(0.1)
    const seen = model('bird-2')!.visible
    if (!seen) hidden++
    expect(life.headOf('bird-2', at) !== null).toBe(seen)
  }
  expect(hidden).toBeGreaterThan(0)
  s.cages[0].birds = s.cages[0].birds.filter((b) => b.id !== 'bird-1')
  run(0.2)
  expect(life.headOf('bird-1', at)).toBeNull()
})

test('the middle of a bird is right under its head', () => {
  life.setAttention(true)
  run(3)
  const head = life.headOf('bird-1', new THREE.Vector3())!
  const body = life.bodyOf('bird-1', new THREE.Vector3())!
  const feet = model('bird-1')!.getWorldPosition(new THREE.Vector3())
  expect(body.x).toBeCloseTo(head.x)
  expect(body.y).toBeGreaterThan(feet.y)
  expect(body.y).toBeLessThan(head.y - 0.02)
  expect(life.bodyOf('bird-99', body)).toBeNull()
})
test('a young bird on the perch can be found too, one in the nest cannot', () => {
  const at = new THREE.Vector3()
  const feathered = young(1.4)
  run(1)
  expect(life.bodyOf(feathered.id, at)).toBeNull()
  s.cages[0].eggs = [{ id: 'egg-50', sex: 'male', look: 'lovebird-green', progress: 0 }]
  run(1)
  expect(inNest(feathered.id)).toBe(false)
  const feet = model(feathered.id)!.getWorldPosition(new THREE.Vector3())
  expect(life.bodyOf(feathered.id, at)).not.toBeNull()
  expect(at.y - feet.y).toBeGreaterThan(0.01)
  expect(at.y - feet.y).toBeLessThan(0.1)
  // It does not talk.
  expect(life.headOf(feathered.id, at)).toBeNull()
})
