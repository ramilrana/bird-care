import * as THREE from 'three'
import { beforeEach, expect, test, vi } from 'vitest'
import type { AnimalView, FoxMove } from './animal'
import { createFoxView, type FoxView } from './foxView'
import { BUSH, CAGE_SPACES, SOLIDS } from './garden'

/** A stand-in body: where it goes is what matters here. */
const body = () => {
  const played: string[] = []
  let move: FoxMove = 'idle'
  const view: AnimalView<FoxMove> = { root: new THREE.Group(), get move() { return move }, play: (m, o) => void (played.push(m), o?.once || (move = m)), update: vi.fn(), setVisible(v) { this.root.visible = v } }
  return { view, played }
}
let fox: FoxView
let played: string[]
beforeEach(() => {
  const b = body()
  played = b.played
  fox = createFoxView(b.view)
})
const VISIT = { cageId: 'cage-1', left: null, hits: 0, guarded: 0, out: 0 }
const run = (seconds: number, each: () => void = () => {}) => {
  for (let t = 0; t < seconds; t += 0.05) {
    fox.update(0.05)
    each()
  }
}
const inSolid = () => SOLIDS.some((b) => fox.position.x > b.minX && fox.position.x < b.maxX && fox.position.z > b.minZ && fox.position.z < b.maxZ && b !== SOLIDS.at(-1))

test('there is no fox until it comes', () => {
  run(1)
  expect(fox.root.visible).toBe(false)
  expect(fox.arrived).toBe(false)
})
test('it comes out of the bush, walks around everything, and is at the cage within 8 seconds', () => {
  fox.sync(VISIT)
  expect(Math.hypot(fox.position.x - BUSH.x, fox.position.z - BUSH.z)).toBeLessThan(0.6)
  expect(fox.root.visible).toBe(true)
  let last = fox.position.clone()
  run(8, () => {
    expect(inSolid()).toBe(false)
    expect(fox.position.distanceTo(last)).toBeLessThan(0.08)
    last = fox.position.clone()
  })
  expect(fox.arrived).toBe(true)
  expect(Math.abs(fox.position.x)).toBeLessThan(1.2)
  expect(fox.position.z).toBeLessThan(1.5)
})
test('at the cage it paces and paws, never standing in one place for long', () => {
  fox.sync(VISIT)
  run(8)
  const xs: number[] = []
  run(30, () => xs.push(fox.position.x))
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1)
  expect(played).toContain('paw')
})
test('when the visit ends it runs back to the bush and is gone within 5 seconds', () => {
  fox.sync(VISIT)
  run(8)
  fox.sync(null)
  run(0.5)
  expect(fox.root.visible).toBe(true)
  run(4.5)
  expect(fox.root.visible).toBe(false)
  expect(fox.arrived).toBe(false)
})
test('a hit makes it jump, and the last one makes it tumble and run', () => {
  fox.sync(VISIT)
  run(8)
  fox.hit(false)
  expect(played.at(-1)).toBe('jump')
  run(2)
  fox.hit(true)
  expect(played.at(-1)).toBe('somersault')
  fox.sync(null)
  run(5)
  expect(fox.root.visible).toBe(false)
})
test('a new visit starts from the bush again, even while the old one is ending', () => {
  fox.sync(VISIT)
  run(8)
  fox.sync(null)
  run(0.2)
  fox.sync(VISIT)
  expect(fox.arrived).toBe(false)
  run(12)
  expect(fox.arrived).toBe(true)
})
test('it walks around whoever stands in its way, and does not wait for them to move', () => {
  const player = { x: -2, z: 1.7 }
  fox.sync(VISIT)
  let near = 9
  for (let t = 0; t < 10; t += 0.05) {
    fox.update(0.05, { avoid: [player] })
    near = Math.min(near, Math.hypot(fox.position.x - player.x, fox.position.z - player.z))
  }
  expect(near).toBeGreaterThan(0.35)
  expect(fox.arrived).toBe(true)
  // Someone standing on one of its places.
  const xs: number[] = []
  for (let t = 0; t < 25; t += 0.05) {
    fox.update(0.05, { avoid: [{ x: 0.7, z: 1.15 }] })
    xs.push(fox.position.x)
  }
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.7)
})
test('while nobody can see it, it still walks but its body rests', () => {
  const b = body()
  const hidden = createFoxView(b.view)
  hidden.sync(VISIT)
  for (let t = 0; t < 9; t += 0.05) hidden.update(0.05, { shown: false })
  expect(hidden.arrived).toBe(true)
  expect(b.view.update).not.toHaveBeenCalled()
})
test.each([1, 2, 3, 4, 5, 6])('with all six cages there, it gets to cage %i and away without walking through one', (number) => {
  const x = CAGE_SPACES[number - 1].x
  const through = () => CAGE_SPACES.some((c) => Math.abs(fox.position.x - c.x) < 0.95 && fox.position.z < 0.55) || inSolid()
  fox.sync({ ...VISIT, cageId: `cage-${number}` })
  run(16, () => expect(through()).toBe(false))
  expect(fox.arrived).toBe(true)
  const xs: number[] = []
  run(20, () => {
    expect(through()).toBe(false)
    xs.push(fox.position.x)
  })
  expect(Math.max(...xs.map((v) => Math.abs(v - x)))).toBeLessThan(1.3)
  expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(1)
  fox.sync(null)
  run(6, () => expect(through()).toBe(false))
  expect(fox.root.visible).toBe(false)
})
