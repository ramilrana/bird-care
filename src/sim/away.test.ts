import { expect, test } from 'vitest'
import { advance } from './advance'
import { applyAway, joinReports } from './away'
import { newGame } from './newGame'
import { cleanliness } from './types'

const HOUR = 3_600_000

/** A pair with two eggs just laid. */
const withEggs = () => {
  const s = newGame('girl')
  s.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${s.nextId + i}`, sex, look: 'lovebird-green', progress: 0 }))
  s.nextId += 2
  return s
}
test('an egg laid at bedtime is a grown bird by morning', () => {
  const s = withEggs()
  const r = applyAway(s, 8 * HOUR)
  expect(r.gameDays).toBeCloseTo(6.4)
  expect(s.cages[0].eggs).toEqual([])
  expect(s.cages[0].birds.map((b) => b.grown)).toEqual([true, true, true, true])
  expect(r.grown).toEqual(s.cages[0].birds.slice(2).map((b) => b.name))
  expect(r).toMatchObject({ hatched: [], hatchedIn: [] })
  expect(s.birdsRaised).toBe(2)
})
test('after an hour and a half the eggs have hatched', () => {
  const s = withEggs()
  const r = applyAway(s, 1.5 * HOUR)
  expect(r.hatched).toEqual(s.cages[0].birds.slice(2).map((b) => b.name))
  expect(r).toMatchObject({ hatchedIn: ['cage-1'], grown: [] })
})
test('overnight the feeder covers a pair', () => {
  const s = newGame('girl')
  applyAway(s, 8 * HOUR)
  expect(s.cages[0].feeder).toBeCloseTo(0.8, 1)
  expect(s.cages[0].birds[0].hunger).toBeGreaterThan(95)
})
test('one absence counts for 10 game days at most', () => {
  for (const hours of [48, 365 * 24]) expect(applyAway(newGame('girl'), hours * HOUR).gameDays).toBe(10)
})
test('a hungry family stops at 40, and is never hurt', () => {
  const s = newGame('girl')
  const [c] = s.cages
  for (let i = 0; i < 4; i++) c.birds.push({ ...c.birds[0], id: `bird-${10 + i}`, name: `B${i}`, place: 'young' })
  Object.assign(c, { feeder: 0, bottle: 0 })
  const r = applyAway(s, 48 * HOUR)
  for (const b of c.birds) expect(b).toMatchObject({ hunger: 40, thirst: 40, happiness: 40, health: 100, sickDays: null })
  expect(r).toMatchObject({ feederEmpty: true, bottleEmpty: true })
  expect(r.hungry).toHaveLength(6)
  expect(r.thirsty).toHaveLength(6)
})
test('droppings go into the basket, and the cage gets no dirtier', () => {
  const s = newGame('girl')
  const r = applyAway(s, 8 * HOUR)
  expect(s.cages[0]).toMatchObject({ droppings: 4, basket: 8 })
  expect(cleanliness(s.cages[0])).toBe(60)
  expect(r.droppings).toBe(12)
})
test('what already lies there stays, and all new droppings go into the basket', () => {
  const s = newGame('girl')
  s.cages[0].droppings = 9
  applyAway(s, 8 * HOUR)
  expect(s.cages[0]).toMatchObject({ droppings: 9, basket: 12 })
})
test('during play the basket is not used', () => {
  const s = newGame('girl')
  s.fox.comesOn = 1e6
  for (let i = 0; i < 80; i++) {
    Object.assign(s.cages[0], { feeder: 4, bottle: 4 })
    advance(s, 0.1)
  }
  expect(s.cages[0]).toMatchObject({ droppings: 10, basket: 0 })
})
test('values already below the away limits stay put', () => {
  const s = newGame('girl')
  const [c] = s.cages
  Object.assign(c, { feeder: 0, bottle: 0 })
  for (const b of c.birds) Object.assign(b, { hunger: 4, happiness: 12 })
  applyAway(s, 24 * HOUR)
  expect(c.birds[0].hunger).toBe(4)
  expect(c.birds[0].happiness).toBe(12)
})
test('a very weak bird survives a year away, worked out quickly', () => {
  const s = newGame('girl')
  Object.assign(s.cages[0].birds[0], { health: 5, hunger: 0 })
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  const start = performance.now()
  applyAway(s, 365 * 24 * HOUR)
  expect(performance.now() - start).toBeLessThan(1000)
  expect(s.cages[0].birds[0].health).toBe(5)
  expect(s.over).toBe(false)
})
test('a clock set back changes nothing', () => {
  const s = newGame('girl')
  const before = structuredClone(s)
  expect(applyAway(s, -5 * HOUR).gameDays).toBe(0)
  expect(s).toEqual(before)
})
test('a nonsense time changes nothing', () => {
  const s = newGame('girl')
  const before = structuredClone(s)
  expect(applyAway(s, NaN).gameDays).toBe(0)
  expect(s).toEqual(before)
})
test('there are two safe minutes after coming back', () => {
  const s = newGame('girl')
  applyAway(s, 24 * HOUR)
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  for (const b of s.cages[0].birds) Object.assign(b, { hunger: 0, thirst: 0 })
  advance(s, 0.79)
  expect(s.cages[0].birds[0].health).toBe(100)
  advance(s, 0.2)
  expect(s.cages[0].birds[0].health).toBeLessThan(100)
})
test('a one-minute glance away gives no safe time', () => {
  const s = newGame('girl')
  applyAway(s, 60_000)
  expect(s.graceDays).toBe(0)
})
test('two absences before the summary is read become one', () => {
  const first = { ...applyAway(newGame('girl'), 5 * HOUR), grown: ['Kiwi'] }
  const s = newGame('girl')
  const second = { ...applyAway(s, 24 * HOUR), grown: ['Sunny'] }
  expect(joinReports(first, second)).toEqual({ ...second, realMs: 29 * HOUR, gameDays: first.gameDays + second.gameDays, grown: ['Kiwi', 'Sunny'] })
})
test('who hatched in the first absence and grew up in the second is named once', () => {
  const report = applyAway(newGame('girl'), 5 * HOUR)
  const first = { ...report, hatched: ['Kiwi', 'Sunny'], hatchedIn: ['cage-1'] }
  const second = { ...report, hatched: ['Plum'], hatchedIn: ['cage-2'], grown: ['Kiwi'] }
  expect(joinReports(first, second)).toMatchObject({ hatched: ['Sunny', 'Plum'], hatchedIn: ['cage-1', 'cage-2'], grown: ['Kiwi'] })
})
