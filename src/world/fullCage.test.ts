import { beforeEach, expect, test, vi } from 'vitest'
import * as THREE from 'three'
import { newGame } from '../sim/newGame'
import type { Cage } from '../sim/types'
import { createFullCage, whichCage } from './fullCage'
import { CAGE_SPACES } from './garden'

const ALL = [1, 2, 3, 4, 5, 6].map((n) => `cage-${n}`)
const x = (n: number) => CAGE_SPACES[n - 1].x

test('the cage of an open window is the full one, wherever the player stands', () => {
  expect(whichCage('cage-4', x(1), 'cage-1', ALL)).toBe('cage-4')
})
test('without a window it is the nearest one the player owns', () => {
  expect(whichCage(null, x(3) + 0.3, 'cage-1', ALL)).toBe('cage-3')
  expect(whichCage(null, x(6), 'cage-1', ['cage-1', 'cage-2'])).toBe('cage-2')
  expect(whichCage(null, 7, 'cage-2', ALL)).toBe('cage-1')
})
test('between two cages it does not change back and forth', () => {
  const middle = (x(1) + x(2)) / 2
  for (const now of ['cage-1', 'cage-2']) for (const d of [-0.15, 0, 0.15]) expect(whichCage(null, middle + d, now, ALL)).toBe(now)
  expect(whichCage(null, middle - 0.25, 'cage-1', ALL)).toBe('cage-2')
})
test('a cage that is gone gives way to the nearest', () => {
  expect(whichCage(null, x(1), 'cage-5', ['cage-1', 'cage-2'])).toBe('cage-1')
})

const life = { sync: vi.fn<(c: Cage) => void>() }
const far = { sync: vi.fn<(c: Cage[], id: string, made?: number) => void>() }
let cages: Cage[]
beforeEach(() => {
  life.sync.mockClear()
  far.sync.mockClear()
  const [first] = newGame('girl').cages
  const bird = (i: number, grown = true) => ({ ...first.birds[0], id: `bird-2${i}`, name: `B${i}`, grown, ageDays: grown ? 9 : 0, place: 'young' as const })
  cages = [first, { ...first, id: 'cage-2', birds: [bird(0, false), bird(1), bird(2), bird(3)] }]
})
const seen = () => life.sync.mock.lastCall![0].birds.map((b) => b.name)

test('the first cage has all its birds at once', () => {
  const full = createFullCage(() => ({ root: new THREE.Group(), life }), far)
  full.sync(cages)
  expect(full.id).toBe('cage-1')
  expect(seen()).toEqual(['Pip', 'Mango'])
})
test('at another cage the birds come one for each picture, and simple ones stand in for the rest', () => {
  const root = new THREE.Group()
  const full = createFullCage(() => ({ root, life }), far)
  full.sync(cages)
  full.follow('cage-2', cages)
  expect(root.position.x).toBe(x(2))
  const steps: [number, number | undefined][] = []
  for (let i = 0; i < 6; i++) {
    full.step(cages)
    steps.push([life.sync.mock.lastCall![0].birds.length, far.sync.mock.lastCall![2]])
  }
  expect(steps.slice(0, 4)).toEqual([[1, 1], [2, 2], [3, 3], [4, 4]])
  expect(new Set(seen())).toEqual(new Set(['B0', 'B1', 'B2', 'B3']))
  const calls = life.sync.mock.calls.length
  full.step(cages)
  expect(life.sync.mock.calls).toHaveLength(calls)
})
test('news about the cage while its birds are coming does not hurry them', () => {
  const full = createFullCage(() => ({ root: new THREE.Group(), life }), far)
  full.follow('cage-2', cages)
  full.step(cages)
  full.sync(cages)
  // Those on the perch come before a chick in the closed nest.
  expect(seen()).toEqual(['B1'])
  expect(far.sync.mock.lastCall).toEqual([cages, 'cage-2', 1])
})
test('an aviary has its own full view, and only one of the two is shown', () => {
  const homes = { cage: { root: new THREE.Group(), life: { sync: vi.fn() } }, aviary: { root: new THREE.Group(), life: { sync: vi.fn() } } }
  const asked: string[] = []
  const full = createFullCage((kind) => (asked.push(kind), homes[kind]), far)
  full.sync(cages)
  expect(asked).not.toContain('aviary')
  const all = [...cages, { ...cages[1], id: 'aviary-4' }]
  full.follow('aviary-4', all)
  expect([homes.cage.root.visible, homes.aviary.root.visible]).toEqual([false, true])
  expect(homes.aviary.root.position.x).toBe(x(4))
  full.follow('cage-1', all)
  expect([homes.cage.root.visible, homes.aviary.root.visible]).toEqual([true, false])
})
test('a home that is sold gives way without making all birds of another at once, and the old view is emptied', () => {
  const homes = { cage: { root: new THREE.Group(), life: { sync: vi.fn<(c: Cage) => void>() } }, aviary: { root: new THREE.Group(), life: { sync: vi.fn<(c: Cage) => void>() } } }
  const full = createFullCage((kind) => homes[kind], far)
  const all = [...cages, { ...cages[1], id: 'aviary-4' }]
  full.sync(all)
  full.follow('aviary-4', all)
  // The cage is no longer seen, so its birds and any treat are gone from it.
  expect(homes.cage.life.sync.mock.lastCall![0]).toMatchObject({ birds: [] })
  full.sync(cages)
  expect(full.id).toBe('cage-1')
  expect(homes.cage.life.sync.mock.lastCall![0].birds).toEqual([])
  full.step(cages)
  expect(homes.cage.life.sync.mock.lastCall![0].birds).toHaveLength(1)
})
