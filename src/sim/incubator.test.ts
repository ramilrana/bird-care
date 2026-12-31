import { expect, test } from 'vitest'
import { advance } from './advance'
import { applyAway } from './away'
import { isRare } from './breeds'
import { breedingBlock } from './breeding'
import { buyCage } from './cages'
import { buyEggs, buyIncubator, eggOffer, unlocked } from './incubator'
import { newGame } from './newGame'
import type { GameState, SimEvent } from './types'

const HOUR = 3_600_000
const ready = (seed = 1) => {
  const s = newGame('girl', seed)
  s.coins = 10_000
  s.fox.comesOn = 1e6
  buyCage(s)
  buyIncubator(s)
  s.coins = 5000
  return s
}
const live = (s: GameState, days: number, step = 0.02) => {
  const events: SimEvent[] = []
  for (let i = 0; i < Math.round(days / step); i++) {
    for (const c of s.cages) {
      Object.assign(c, { feeder: 4, bottle: 4, droppings: 0 })
      for (const b of c.birds) Object.assign(b, { happiness: 100, sickDays: null })
    }
    // Room for the first pair, so its young are never in the way.
    s.cages[0].birds.splice(2)
    s.cages[0].eggs = []
    events.push(...advance(s, step))
  }
  return events
}
const refused = (s: GameState, act: () => { ok: boolean; message: string }) => {
  const before = structuredClone(s)
  const r = act()
  expect(r.ok).toBe(false)
  expect(s).toEqual(before)
  return r.message
}

test('an incubator costs 800 coins, and one is enough', () => {
  const s = newGame('girl')
  s.coins = 799
  expect(refused(s, () => buyIncubator(s))).toBe('You need 1 more coin.')
  s.coins = 900
  expect(buyIncubator(s).ok).toBe(true)
  expect(s).toMatchObject({ coins: 100, incubator: { eggs: null } })
  expect(refused(s, () => buyIncubator(s))).toBe('You already have an incubator.')
})
test('eggs are refused with the reason, and nothing changes', () => {
  const s = newGame('girl')
  s.coins = 5000
  expect(refused(s, () => buyEggs(s, 'cockatiel'))).toBe('Raise a budgie first.')
  expect(refused(s, () => buyEggs(s, 'conure'))).toBe('Raise a cockatiel first.')
  expect(refused(s, () => buyEggs(s, 'lovebird'))).toBe('Lovebird eggs are not sold here.')
  expect(refused(s, () => buyEggs(s, 'budgie'))).toBe('You need an incubator first.')
  buyIncubator(s)
  expect(refused(s, () => buyEggs(s, 'budgie'))).toBe('You need an empty cage for the chicks.')
  buyCage(s)
  s.coins = 499
  expect(refused(s, () => buyEggs(s, 'budgie'))).toBe('You need 1 more coin.')
  s.coins = 5000
  expect(buyEggs(s, 'budgie').ok).toBe(true)
  buyCage(s)
  expect(refused(s, () => buyEggs(s, 'budgie'))).toBe('The incubator is in use.')
  s.over = true
  refused(s, () => buyEggs(s, 'budgie'))
  refused(s, () => buyIncubator(s))
})
test('a pair of eggs is one male and one female in common colors, for the first empty cage', () => {
  for (let seed = 1; seed < 20; seed++) {
    const s = ready(seed)
    expect(eggOffer(s, 'budgie')).toEqual({ coins: 500, reason: '' })
    expect(buyEggs(s, 'budgie').message).toBe('Two budgie eggs are warm in the incubator. Cage 2 waits for them.')
    expect(s.coins).toBe(4500)
    const { pair, cageId, breed } = s.incubator!.eggs!
    expect([cageId, breed]).toEqual(['cage-2', 'budgie'])
    expect(pair.map((e) => e.sex).sort()).toEqual(['female', 'male'])
    expect(pair.some((e) => isRare(e.look))).toBe(false)
    expect(pair[0].id).not.toBe(pair[1].id)
  }
})
test('they hatch after a day into their cage, grow up as its pair, and can lay', () => {
  const s = ready()
  buyEggs(s, 'budgie')
  expect(live(s, 0.96).some((e) => e.type === 'hatched' && e.cageId === 'cage-2')).toBe(false)
  const hatched = live(s, 0.06).filter((e) => e.type === 'hatched' && e.cageId === 'cage-2')
  expect(hatched).toHaveLength(1)
  const [, c] = s.cages
  expect(hatched[0]).toMatchObject({ names: c.birds.map((b) => b.name) })
  expect(c.birds).toHaveLength(2)
  for (const b of c.birds) expect(b).toMatchObject({ breed: 'budgie', place: 'parent', grown: false, original: false, gifted: false })
  expect(s.incubator).toEqual({ eggs: null })
  live(s, 2.02)
  expect(c.birds.every((b) => b.grown)).toBe(true)
  expect(breedingBlock(c)).toBeNull()
})
test('raising each species opens the next', () => {
  const s = ready()
  expect([unlocked(s, 'budgie'), unlocked(s, 'cockatiel'), unlocked(s, 'conure')]).toEqual([true, false, false])
  buyEggs(s, 'budgie')
  live(s, 3.1)
  expect(s.raised).toEqual(['budgie'])
  expect([unlocked(s, 'cockatiel'), unlocked(s, 'conure')]).toEqual([true, false])
  buyCage(s)
  s.coins = 5000
  expect(buyEggs(s, 'cockatiel').ok).toBe(true)
  live(s, 3.1)
  expect(s.raised).toEqual(['budgie', 'cockatiel'])
  expect(unlocked(s, 'conure')).toBe(true)
})
test('the incubator hatches while the player is away, and the chicks go on growing', () => {
  const s = ready()
  buyEggs(s, 'budgie')
  const report = applyAway(s, 2 * HOUR)
  expect(s.incubator!.eggs).toBeNull()
  expect(report).toMatchObject({ hatched: s.cages[1].birds.map((b) => b.name), hatchedIn: ['cage-2'] })
  expect(s.cages[1].birds[0].ageDays).toBeCloseTo(0.6, 1)
  expect(applyAway(s, 4 * HOUR).grown).toEqual(s.cages[1].birds.map((b) => b.name))
  expect(s.raised).toEqual(['budgie'])
})
test('eggs in the incubator do not keep the game going', () => {
  const s = ready()
  buyEggs(s, 'budgie')
  s.cages[0].birds = []
  advance(s, 0.01)
  expect(s.over).toBe(true)
})
test('one long step and many short ones hatch the same chicks', () => {
  const [a, b] = [ready(4), ready(4)]
  for (const s of [a, b]) buyEggs(s, 'budgie')
  advance(a, 1.2)
  for (let i = 0; i < 120; i++) advance(b, 0.01)
  expect(a.cages[1].birds.map((x) => [x.name, x.look, x.sex])).toEqual(b.cages[1].birds.map((x) => [x.name, x.look, x.sex]))
  expect(a.cages[1].birds).toHaveLength(2)
})
