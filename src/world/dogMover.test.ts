import * as THREE from 'three'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AnimalView, DogMove } from './animal'
import { createDogFamily } from './dogFamily'
import { DOG_PLACE } from './dogMover'
import { BUSH, CAGE_SPACES, placeCages, SOLIDS, WALK_AREA } from './garden'
import { stepWalker, type Walker } from './movement'

/** The first dog of a family, which has all the garden to itself. */
let dog: ReturnType<typeof alone>
let move: DogMove
let player: Walker
const FED = { food: 100 }
const alone = (view: AnimalView<DogMove>) => {
  const family = createDogFamily(() => view)
  return {
    root: family.root,
    position: view.root.position,
    get bones() { return family.bones },
    sync: (now: { food: number } | null, bowl: number) => family.sync(now ? [{ id: 'dog-3', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: now.food, kept: false }] : [], bowl),
    update: family.update,
  }
}
beforeEach(() => {
  move = 'idle'
  const view: AnimalView<DogMove> = { root: new THREE.Group(), get move() { return move }, play: (m) => void (move = m), update: vi.fn(), setVisible(v) { this.root.visible = v } }
  dog = alone(view)
  player = { x: 0.9, z: 3.1, yaw: Math.PI, speed: 0 }
  dog.sync(FED, 5)
})
const inSolid = () => SOLIDS.some((b) => dog.position.x > b.minX && dog.position.x < b.maxX && dog.position.z > b.minZ && dog.position.z < b.maxZ)
const run = (seconds: number, walk = { x: 0, y: 0 }, yaw = 0, fox: THREE.Vector3 | null = null, home = false) => {
  for (let t = 0; t < seconds; t += 0.05) {
    stepWalker(player, walk, yaw, 0.05, SOLIDS, WALK_AREA)
    dog.update(0.05, player, fox, home)
    expect(inSolid()).toBe(false)
  }
}
const far = () => Math.hypot(dog.position.x - player.x, dog.position.z - player.z)

test('without a dog there is nothing to see, not even the bed', () => {
  dog.sync(null, 0)
  expect(dog.root.visible).toBe(false)
  dog.sync(FED, 5)
  expect(dog.root.visible).toBe(true)
})
test('it follows the player about 2 meters behind, around everything', () => {
  run(8)
  for (const [x, y] of [[-1, 0], [0, 1], [1, 0], [0, -1], [-1, 1], [1, -1]]) {
    run(7, { x, y })
    run(3)
    expect(far()).toBeLessThan(3)
    expect(far()).toBeGreaterThan(0.6)
  }
})
test('beside a walking player it keeps the pace, instead of stopping and starting', () => {
  Object.assign(player, { x: 4, z: 3.1 })
  dog.position.set(6, 0, 3.1)
  run(2, { x: -1, y: 0 })
  const from = player.x
  let changes = 0
  let before = move
  let last = dog.position.clone()
  let speed = -1
  for (let t = 0; t < 4; t += 0.05) {
    run(0.05, { x: -1, y: 0 })
    if (move !== before) changes++
    before = move
    const now = dog.position.distanceTo(last) / 0.05
    // It speeds up and slows down like a body with weight.
    if (speed >= 0) expect(Math.abs(now - speed)).toBeLessThan(0.6)
    speed = now
    last = dog.position.clone()
  }
  expect(from - player.x).toBeGreaterThan(5)
  expect(changes).toBeLessThanOrEqual(1)
  expect(far()).toBeLessThan(2.6)
})
/** How often the movement changes, and the largest jump in speed, over some seconds. */
const watch = (seconds: number, each: (t: number) => void, dt = 0.05) => {
  let [changes, jump, before] = [0, 0, move]
  let last = dog.position.clone()
  let speed = -1
  let onTheSpot = 0
  for (let t = 0; t < seconds; t += dt) {
    each(t)
    if (move !== before) changes++
    before = move
    const now = dog.position.distanceTo(last) / dt
    if (speed >= 0) jump = Math.max(jump, Math.abs(now - speed))
    if (now < 0.05 && (move === 'walk' || move === 'trot' || move === 'run')) onTheSpot += dt
    speed = now
    last = dog.position.clone()
  }
  return { changes, jump, onTheSpot }
}
test.each([1 / 30, 0.1])('it barks on while the fox creeps along the cage, at %f seconds a picture', (dt) => {
  run(5)
  const fox = new THREE.Vector3(-0.8, 0, 1.2)
  run(4, undefined, undefined, fox)
  expect(move).toBe('bark')
  const { changes } = watch(6, (t) => {
    // To and fro, half a meter each way, as fast as a fox creeps.
    fox.x = -0.8 + 0.5 * Math.sin((t * 0.68) / 0.5)
    dog.update(dt, player, fox, false)
  }, dt)
  expect(changes).toBeLessThanOrEqual(4)
})
test('it gets out of its bed without a stumble', () => {
  run(32)
  expect(move).toBe('lie')
  const { jump, changes } = watch(3, () => run(0.05, { x: 0, y: -1 }))
  expect(jump).toBeLessThan(0.6)
  // Walk, trot, run, and down again as it arrives.
  expect(changes).toBeLessThanOrEqual(5)
})
test('it makes room without jerks when the player walks at it slowly', () => {
  Object.assign(player, { x: 2, z: 4 })
  dog.position.set(3.1, 0, 4)
  player.speed = 0.5
  const { changes } = watch(6, () => {
    player.x += 0.5 * 0.05
    dog.update(0.05, player, null, false)
    expect(far()).toBeGreaterThan(0.6)
  })
  // Each time it goes a good way at once: up to walk, trot and stand every two seconds.
  expect(changes).toBeLessThanOrEqual(15)
})
test('with no way to go it stands, instead of walking on the spot', () => {
  dog.position.set(2, 0, 3)
  player.x = 6
  const before = SOLIDS.length
  for (const [minX, maxX, minZ, maxZ] of [[1, 1.65, 2, 4], [2.35, 3, 2, 4], [1, 3, 2, 2.65], [1, 3, 3.35, 4]]) SOLIDS.push({ minX, maxX, minZ, maxZ })
  try {
    expect(watch(3, () => dog.update(0.05, player, null, false)).onTheSpot).toBeLessThan(0.2)
  } finally {
    SOLIDS.length = before
  }
})
test('it never walks through the player', () => {
  for (let i = 0; i < 12; i++) {
    run(2, { x: Math.sin(i * 2), y: Math.cos(i * 3) })
    expect(far()).toBeGreaterThan(0.45)
  }
})
test('it finds its way past the bush', () => {
  Object.assign(player, { x: BUSH.x - 2, z: BUSH.z })
  dog.position.set(BUSH.x + 2, 0, BUSH.z)
  run(8)
  expect(far()).toBeLessThan(3)
})
test('when the player stands still for a while it goes to lie in its bed', () => {
  run(18)
  expect(move).not.toBe('lie')
  run(14)
  expect(move).toBe('lie')
  expect(Math.hypot(dog.position.x - DOG_PLACE.bed.x, dog.position.z - DOG_PLACE.bed.z)).toBeLessThan(0.1)
  run(6, { x: 0, y: -1 })
  expect(far()).toBeLessThan(3.5)
})
test('it runs at the fox and barks, from anywhere near, within 5 seconds', () => {
  run(5)
  const fox = new THREE.Vector3(-0.8, 0, 1.2)
  run(5, undefined, undefined, fox)
  expect(dog.position.distanceTo(fox)).toBeLessThan(1.6)
  expect(dog.position.distanceTo(fox)).toBeGreaterThan(0.6)
  expect(move).toBe('bark')
})
test('a hungry dog waits by its bowl, whatever the fox does, and eats when it is filled', () => {
  dog.sync({ food: 20 }, 0)
  run(12, undefined, undefined, new THREE.Vector3(-0.8, 0, 1.2))
  expect(Math.hypot(dog.position.x - DOG_PLACE.bowl.x, dog.position.z - DOG_PLACE.bowl.z)).toBeLessThan(0.9)
  expect(move).toBe('sit')
  dog.sync({ food: 25 }, 5)
  run(1)
  expect(move).toBe('eat')
})
test('it comes to its place when its window is open', () => {
  run(10, undefined, undefined, null, true)
  expect(Math.hypot(dog.position.x - DOG_PLACE.bowl.x, dog.position.z - DOG_PLACE.bowl.z)).toBeLessThan(0.9)
})
test('the bowl shows the bones that are left', () => {
  for (const [bowl, bones] of [[5, 5], [2.2, 3], [0.01, 1], [0, 0]]) {
    dog.sync(FED, bowl)
    expect(dog.bones).toBe(bones)
  }
})
const BESIDE = [[4.65, 1.2], [4.5, 1.2], [5, 0.8], [5, 1.2], [4, 1.2], [4.5, 1.6], [4.4, 2]] as const
test.each(BESIDE)('with the player right there, at %f, %f, it still comes to its bowl', (x, z) => {
  Object.assign(player, { x, z })
  dog.sync({ food: 30 }, 5)
  run(10, undefined, undefined, null, true)
  expect(move).toBe('eat')
  // Outside its window it eats too, a little further away if the player is in the way.
  dog.position.set(2, 0, 3)
  run(10)
  expect(move).toBe('eat')
})
test.each(BESIDE)('with the player right there, at %f, %f, it lies down, and gets up for the fox', (x, z) => {
  Object.assign(player, { x, z })
  run(40)
  expect(move).toBe('lie')
  const fox = new THREE.Vector3(-0.8, 0, 1.2)
  run(6, undefined, undefined, fox)
  expect(dog.position.distanceTo(fox)).toBeLessThan(1.6)
})
test('with six cages it still reaches a fox at any of them', () => {
  placeCages(['cage-1', 'cage-2', 'cage-3', 'cage-4', 'cage-5', 'cage-6'])
  try {
    for (const { x } of CAGE_SPACES) {
      dog.position.set(3, 0, 1.6)
      const at = new THREE.Vector3(x + 0.7, 0, 1.15)
      run(8, { x: 0, y: 0 }, 0, at)
      expect(Math.hypot(dog.position.x - at.x, dog.position.z - at.z)).toBeLessThan(1.5)
    }
  } finally {
    placeCages(['cage-1'])
  }
})
