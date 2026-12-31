import { expect, test } from 'vitest'
import { newGame } from '../sim/newGame'
import type { Cage } from '../sim/types'
import { createCalls, soundsOf } from './calls'
import type { SoundId } from './sounds'

const cage = (): Cage => newGame('girl').cages[0]
const seeded = () => {
  let x = 7
  return () => (x = (x * 16807) % 2147483647) / 2147483647
}
/** What is heard in so many seconds. */
const listen = (seconds: number, o: Partial<Parameters<ReturnType<typeof createCalls>['update']>[1]> = {}) => {
  const calls = createCalls(seeded())
  const heard: { id: SoundId; volume: number; at: number }[] = []
  for (let t = 0; t < seconds; t += 0.05) for (const c of calls.update(0.05, { cage: cage(), distance: 1, nestOpen: false, dogBarks: null, ...o })) heard.push({ ...c, at: t })
  return heard
}

test('birds call by species, now and then', () => {
  const heard = listen(120)
  expect(new Set(heard.map((x) => x.id))).toEqual(new Set(['lovebird']))
  expect(heard.length).toBeGreaterThan(8)
  expect(heard.length).toBeLessThan(25)
  const c = cage()
  for (const b of c.birds) Object.assign(b, { breed: 'africanGrey', look: 'african-grey' })
  expect(new Set(listen(60, { cage: c }).map((x) => x.id))).toEqual(new Set(['africanGrey']))
})
test('they are softer from farther away, and not heard from across the garden', () => {
  expect(listen(60, { distance: 1 })[0].volume).toBe(1)
  expect(listen(60, { distance: 6 })[0].volume).toBeLessThan(0.4)
  expect(listen(60, { distance: 13 })).toEqual([])
})
test('sick birds are silent, and so is an empty cage', () => {
  const c = cage()
  for (const b of c.birds) b.sickDays = 0.1
  expect(listen(60, { cage: c })).toEqual([])
  expect(listen(60, { cage: { ...c, birds: [] } })).toEqual([])
  expect(listen(60, { cage: null })).toEqual([])
})
test('chicks cheep, and only they are heard while the nest is open', () => {
  const c = cage()
  c.birds.push({ ...c.birds[0], id: 'bird-9', grown: false, place: 'young' })
  expect(new Set(listen(200, { cage: c }).map((x) => x.id))).toEqual(new Set(['lovebird', 'chicks']))
  expect(new Set(listen(200, { cage: c, nestOpen: true }).map((x) => x.id))).toEqual(new Set(['chicks']))
})
test('the dog barks at once at a fox, and again while it guards', () => {
  const heard = listen(20, { cage: null, dogBarks: 3 })
  expect(new Set(heard.map((x) => x.id))).toEqual(new Set(['dog']))
  expect(heard[0].at).toBeLessThan(0.1)
  expect(heard.length).toBeGreaterThan(3)
  expect(heard.length).toBeLessThan(9)
})
test('what happens in the game is heard', () => {
  expect(soundsOf([{ type: 'hatched', cageId: 'cage-1', names: ['A'] }])).toEqual(['chime'])
  expect(soundsOf([{ type: 'sticker', look: 'budgie-blue', coins: 100, species: false, all: false }])).toEqual(['chime'])
  expect(soundsOf([{ type: 'pupBorn', dogId: 'dog-5', name: 'Coco' }])).toEqual(['chime'])
  expect(soundsOf([{ type: 'foxOut' }])).toEqual(['fox'])
  expect(soundsOf([{ type: 'sick', birdId: 'bird-1', name: 'Pip' }, { type: 'foxNear' }])).toEqual([])
})
