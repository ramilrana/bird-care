import * as THREE from 'three'
import { beforeEach, expect, test } from 'vitest'
import type { Dog } from '../sim/types'
import type { AnimalView, DogMove } from './animal'
import { createDogFamily, sizeOf, type DogFamily } from './dogFamily'
import { DOG_PLACE, SECOND_BED } from './dogMover'
import { CAGE_SPACES, placeCages, SOLIDS, WALK_AREA } from './garden'
import { stepWalker, type Walker } from './movement'

const view = (): AnimalView<DogMove> => {
  let move: DogMove = 'idle'
  return { root: new THREE.Group(), get move() { return move }, play: (m) => void (move = m), update() {}, setVisible() {} }
}
const buddy: Dog = { id: 'dog-3', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 100, kept: false }
const bella: Dog = { ...buddy, id: 'dog-4', name: 'Bella', sex: 'female' }
const coco: Dog = { ...buddy, id: 'dog-5', name: 'Coco', sex: 'female', born: true, ageDays: 0 }
const all = [buddy, bella, coco]
let family: DogFamily
let player: Walker
beforeEach(() => {
  family = createDogFamily(view)
  player = { x: 0.9, z: 3.1, yaw: Math.PI, speed: 0 }
})
const gap = (a: THREE.Vector3, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
const at = (id: string) => family.dogs.find((d) => d.id === id)!
/** Lets them live, and gives the longest time any two were too close, any one was in something solid, and the nearest to the player. */
const run = (seconds: number, walk = { x: 0, y: 0 }, fox: THREE.Vector3 | null = null, home = false, dt = 0.05) => {
  let [close, longest, solid, near, stuck] = [0, 0, 0, Infinity, 0]
  const last = new Map<string, THREE.Vector3>()
  for (let t = 0; t < seconds; t += dt) {
    stepWalker(player, walk, 0, dt, SOLIDS, WALK_AREA)
    family.update(dt, player, fox, home)
    const { dogs } = family
    const touching = dogs.some((a, i) => dogs.slice(i + 1).some((b) => gap(a.position, b.position) < 0.27))
    close = touching ? close + dt : 0
    longest = Math.max(longest, close)
    for (const d of dogs) {
      if (SOLIDS.some((b) => d.position.x > b.minX && d.position.x < b.maxX && d.position.z > b.minZ && d.position.z < b.maxZ)) solid++
      near = Math.min(near, gap(d.position, player))
      const before = last.get(d.id)
      if (before && gap(d.position, before) < 0.05 * dt && ['walk', 'trot', 'run'].includes(d.move)) stuck += dt
      last.set(d.id, d.position.clone())
    }
  }
  return { longest, solid, near, stuck }
}

test('there are as many as the game has, with a second bed for the second dog', () => {
  family.sync([], 0)
  expect(family.root.visible).toBe(false)
  family.sync([buddy], 5)
  expect(family.dogs.map((d) => d.id)).toEqual(['dog-3'])
  family.sync(all, 8)
  expect(family.dogs).toHaveLength(3)
  expect(family.bones).toBe(8)
  family.sync([bella], 3)
  expect(family.dogs.map((d) => d.id)).toEqual(['dog-4'])
  expect(family.headOf('dog-3', new THREE.Vector3())).toBeNull()
})
test('a pup is born small at its mother’s side, and grows', () => {
  family.sync([buddy, bella], 8)
  run(6, { x: -1, y: 0 })
  family.sync(all, 8)
  expect(gap(at('dog-5').position, at('dog-4').position)).toBeLessThan(1.1)
  expect(SOLIDS.some((b) => at('dog-5').position.x > b.minX && at('dog-5').position.x < b.maxX && at('dog-5').position.z > b.minZ && at('dog-5').position.z < b.maxZ)).toBe(false)
  expect([0, 12, 24, 40].map((ageDays) => sizeOf({ ...coco, ageDays }))).toEqual([0.4, 0.7, 1, 1])
  expect(sizeOf({ ...buddy, ageDays: 0 })).toBe(1)
})
test.each([1 / 60, 0.05, 0.1])('three dogs follow the player without walking through each other, at %f seconds a picture', (dt) => {
  family.sync(all, 8)
  run(4, undefined, null, false, dt)
  for (const [x, y] of [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, -1], [-1, -1]]) {
    const walk = run(5, { x, y }, null, false, dt)
    const stand = run(3, undefined, null, false, dt)
    for (const r of [walk, stand]) {
      expect(r.solid).toBe(0)
      expect(r.longest).toBeLessThan(0.8)
      expect(r.near).toBeGreaterThan(0.4)
      expect(r.stuck).toBeLessThan(1.2)
    }
    for (const d of family.dogs) expect(gap(d.position, player)).toBeLessThan(4)
    const { dogs } = family
    dogs.forEach((a, i) => dogs.slice(i + 1).forEach((b) => expect(gap(a.position, b.position)).toBeGreaterThan(0.29)))
  }
})
test('grown ones run at the fox and bark side by side, and the pup stays with the player', () => {
  family.sync([buddy, bella, { ...coco, ageDays: 6 }], 8)
  run(5)
  const fox = new THREE.Vector3(-0.8, 0, 1.2)
  const { longest } = run(6, undefined, fox)
  for (const id of ['dog-3', 'dog-4']) {
    expect(gap(at(id).position, fox)).toBeLessThan(1.7)
    expect(at(id).move).toBe('bark')
  }
  expect(gap(at('dog-3').position, at('dog-4').position)).toBeGreaterThan(0.4)
  expect(longest).toBeLessThan(0.8)
  expect(at('dog-5').move).not.toBe('bark')
  expect(gap(at('dog-5').position, player)).toBeLessThan(3.8)
})
test('when the window is open all come to the bowl, each on its own side, and the hungry eat', () => {
  family.sync(all.map((d) => ({ ...d, food: 50, ageDays: 24 })), 8)
  run(12, undefined, null, true)
  for (const d of family.dogs) {
    expect(gap(d.position, DOG_PLACE.bowl)).toBeLessThan(0.95)
    expect(d.move).toBe('eat')
  }
  const { dogs } = family
  dogs.forEach((a, i) => dogs.slice(i + 1).forEach((b) => expect(gap(a.position, b.position)).toBeGreaterThan(0.35)))
})
test('after a while of standing still they lie down: two in their beds, the pup beside its mother', () => {
  family.sync(all, 8)
  run(45)
  expect(family.dogs.map((d) => d.move)).toEqual(['lie', 'lie', 'lie'])
  expect(gap(at('dog-3').position, DOG_PLACE.bed)).toBeLessThan(0.12)
  expect(gap(at('dog-4').position, SECOND_BED)).toBeLessThan(0.12)
  expect(gap(at('dog-5').position, at('dog-4').position)).toBeLessThan(1)
  // And all get up again without a jump.
  const before = family.dogs.map((d) => d.position.clone())
  run(0.1, { x: 0, y: -1 })
  family.dogs.forEach((d, i) => expect(gap(d.position, before[i])).toBeLessThan(0.3))
  run(8, { x: -1, y: 0 })
  for (const d of family.dogs) expect(gap(d.position, player)).toBeLessThan(4.5)
})
test('with six cages three dogs still get to a fox at any of them', () => {
  placeCages(['cage-1', 'cage-2', 'cage-3', 'cage-4', 'cage-5', 'cage-6'])
  try {
    family.sync([buddy, bella, { ...coco, ageDays: 24 }], 8)
    for (const { x } of CAGE_SPACES) {
      const fox = new THREE.Vector3(x + 0.7, 0, 1.15)
      const { solid } = run(9, undefined, fox)
      expect(solid).toBe(0)
      for (const d of family.dogs) expect(gap(d.position, fox)).toBeLessThan(2)
    }
  } finally {
    placeCages(['cage-1'])
  }
})
test('hungry ones wait at the bowl, while a fed one still chases', () => {
  family.sync([{ ...buddy, food: 10 }, bella], 0)
  const fox = new THREE.Vector3(-0.8, 0, 1.2)
  run(8, undefined, fox)
  expect(gap(at('dog-3').position, DOG_PLACE.bowl)).toBeLessThan(0.95)
  expect(at('dog-3').move).toBe('sit')
  expect(at('dog-4').move).toBe('bark')
})
test('a dog that is greeted sits down and looks', () => {
  family.sync(all, 8)
  run(5)
  family.greet('dog-3')
  run(0.5)
  expect(at('dog-3').move).toBe('sit')
  expect(() => family.greet('dog-99')).not.toThrow()
})
test('its head is over its body, and lower for a pup', () => {
  family.sync(all, 8)
  const [head, body] = [new THREE.Vector3(), new THREE.Vector3()]
  family.headOf('dog-3', head)
  family.bodyOf('dog-3', body)
  expect(head.y).toBeGreaterThan(body.y + 0.2)
  const grown = head.y
  expect(family.headOf('dog-5', head)!.y).toBeLessThan(grown * 0.6)
})

/** Where a child may stand near the bowl and the beds. */
const NEARBY = [[4.58, 1.25], [4.65, 1.2], [4.4, 1.1], [5.2, 1.1], [4.9, 1.6], [4, 1.4], [4.45, 1.7], [6.8, 1.1], [7.05, 1.6], [7.4, 2.2], [6.9, 2]] as const
/** Seconds in which any dog walks without getting anywhere, and the way each has gone. */
const restless = (seconds: number, home: boolean, dt: number) => {
  let spot = 0
  const way = new Map<string, number>()
  for (let t = 0; t < seconds; t += dt) {
    const before = family.dogs.map((d) => d.position.clone())
    family.update(dt, player, null, home)
    family.dogs.forEach((d, i) => {
      const step = gap(d.position, before[i])
      way.set(d.id, (way.get(d.id) ?? 0) + step)
      if (['walk', 'trot', 'run'].includes(d.move)) spot += dt
    })
  }
  return { spot, way: Math.max(...way.values()) }
}
test.each([1 / 60, 0.1])('wherever the player stands near the bowl, all come to rest there when the window is open, at %f seconds a picture', (dt) => {
  for (const [x, z] of NEARBY)
    for (const food of [100, 50])
      for (const n of [2, 3]) {
        family = createDogFamily(view)
        family.sync(all.slice(0, n).map((d) => ({ ...d, food })), 8)
        Object.assign(player, { x: 0.9, z: 3.1 })
        run(3, undefined, null, false, dt)
        Object.assign(player, { x, z, speed: 0 })
        run(15, undefined, null, true, dt)
        const { spot, way } = restless(4, true, dt)
        expect(spot, `${x}, ${z}, ${n} dogs, food ${food}`).toBe(0)
        expect(way).toBeLessThan(0.3)
      }
}, 30_000)
test('and wherever the player stands near the beds, all lie down in the end', () => {
  for (const [x, z] of NEARBY) {
    family = createDogFamily(view)
    family.sync(all, 8)
    Object.assign(player, { x, z, speed: 0 })
    run(60)
    const { spot, way } = restless(5, false, 0.05)
    expect(spot, `${x}, ${z}`).toBe(0)
    expect(way).toBeLessThan(0.3)
    expect(family.dogs.map((d) => d.move), `${x}, ${z}`).toEqual(['lie', 'lie', 'lie'])
  }
}, 30_000)
test('the list of dogs is not made again for each picture', () => {
  family.sync(all, 8)
  const { dogs } = family
  run(0.2)
  expect(family.dogs).toBe(dogs)
})
test('what a sold dog leaves behind is cleared away', () => {
  let cleared = 0
  const family = createDogFamily(() => {
    const v = view()
    const mesh = new THREE.SkinnedMesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial())
    mesh.bind(new THREE.Skeleton([]))
    mesh.skeleton.dispose = () => void cleared++
    v.root.add(mesh)
    return v
  })
  family.sync([buddy, bella], 5)
  family.sync([buddy], 5)
  expect(cleared).toBe(1)
})
