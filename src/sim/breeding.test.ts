import { expect, test } from 'vitest'
import { advance } from './advance'
import { applyAway } from './away'
import { breedingBlock, layingDaysLeft, wellbeing } from './breeding'
import { newGame } from './newGame'
import type { GameState, SimEvent } from './types'

const STEP = 0.01
const DAY_AWAY = 5 * 3_600_000
/** Lives with full supplies and a clean cage. `hold` runs before every step. */
const live = (s: GameState, days: number, hold: (s: GameState) => void = () => {}) => {
  const events: (SimEvent & { at: number })[] = []
  for (let i = 0; i < Math.round(days / STEP); i++) {
    for (const c of s.cages) Object.assign(c, { feeder: 4, bottle: 4, droppings: 0 })
    hold(s)
    events.push(...advance(s, STEP).map((e) => ({ ...e, at: s.day })))
  }
  return events
}
const happy = (level: number) => (s: GameState) => s.cages[0].birds.forEach((b) => (b.happiness = level))
const start = () => newGame('girl', 5)
const withEggs = () => {
  const s = start()
  live(s, 1.65, happy(100))
  expect(s.cages[0].eggs).toHaveLength(2)
  for (const e of s.cages[0].eggs) e.progress = 0
  return s
}
const withChicks = () => {
  const s = withEggs()
  live(s, 1.01, happy(100))
  expect(s.cages[0].birds).toHaveLength(4)
  return s
}
const young = (s: GameState) => s.cages[0].birds.filter((b) => b.place === 'young')

test('a very happy pair lays a male and a female egg after 1.6 days', () => {
  const s = start()
  const laid = live(s, 1.8, happy(100)).filter((e) => e.type === 'laid')
  expect(laid).toHaveLength(1)
  expect(laid[0].at).toBeCloseTo(1.6, 1)
  expect(s.cages[0].eggs.map((e) => e.sex).sort()).toEqual(['female', 'male'])
  expect(new Set(s.cages[0].eggs.map((e) => e.id)).size).toBe(2)
})
test('a content pair lays after 2 days', () => {
  const [laid] = live(start(), 2.2, happy(70)).filter((e) => e.type === 'laid')
  expect(laid.at).toBeCloseTo(2, 1)
})
test('the days left take happiness into account', () => {
  const s = start()
  expect(layingDaysLeft(s.cages[0])).toBeCloseTo(1.6)
  happy(70)(s)
  expect(layingDaysLeft(s.cages[0])).toBeCloseTo(2)
})
test.each([
  ['an unhappy bird', (s: GameState) => void (s.cages[0].birds[1].happiness = 39)],
  ['a dirty cage', (s: GameState) => void (s.cages[0].droppings = 7)],
])('%s stops the laying timer, which carries on later', (_, spoil) => {
  const s = start()
  live(s, 1, happy(70))
  const before = s.cages[0].laying
  expect(before).toBeCloseTo(0.5, 1)
  const events = live(s, 4, (x) => {
    happy(70)(x)
    spoil(x)
  })
  expect(events).toEqual([])
  expect(breedingBlock(s.cages[0])).toBe('unhappy')
  expect(s.cages[0].laying).toBe(before)
  expect(live(s, 1.1, happy(70)).map((e) => e.type)).toContain('laid')
})
test('wellbeing is the average of the four values and cleanliness', () => {
  const { cages } = start()
  Object.assign(cages[0].birds[0], { hunger: 50, thirst: 60, happiness: 70, health: 80 })
  cages[0].droppings = 6
  expect(wellbeing(cages[0].birds[0], cages[0])).toBeCloseTo(60)
})
test('one bird, or two of the same sex, cannot breed', () => {
  const alone = start()
  alone.cages[0].birds.pop()
  expect(breedingBlock(alone.cages[0])).toBe('needsPair')
  const same = start()
  same.cages[0].birds[1].sex = 'male'
  expect(breedingBlock(same.cages[0])).toBe('needsPair')
  expect(live(same, 3, happy(100))).toEqual([])
})
test('the pair hatches its eggs before getting ready for more', () => {
  const s = withEggs()
  expect(breedingBlock(s.cages[0])).toBe('eggsFirst')
  live(s, 0.9, happy(100))
  expect(s.cages[0].laying).toBe(0)
  live(s, 0.2, happy(100))
  expect(breedingBlock(s.cages[0])).toBeNull()
})
test('both eggs hatch a day after laying', () => {
  const s = withEggs()
  const looks = s.cages[0].eggs.map((e) => e.look)
  const hatched = live(s, 1.01, happy(100)).filter((e) => e.type === 'hatched')
  expect(hatched).toHaveLength(1)
  expect(hatched[0]).toMatchObject({ cageId: 'cage-1', names: young(s).map((b) => b.name) })
  expect(s.cages[0].eggs).toEqual([])
  expect(young(s).map((b) => b.look)).toEqual(looks)
  expect(new Set(young(s).map((b) => b.sex)).size).toBe(2)
  for (const b of young(s)) {
    expect(b).toMatchObject({ health: 100, grown: false, original: false, gifted: false })
    expect(Math.min(b.hunger, b.thirst, b.happiness)).toBeGreaterThan(99)
    expect(b.ageDays).toBeLessThan(0.02)
  }
})
test('a chick eats half as much and makes no droppings', () => {
  const s = withChicks()
  const [cage] = s.cages
  cage.birds = young(s)
  Object.assign(cage, { feeder: 4, bottle: 4, droppings: 0 })
  advance(s, 1)
  expect(cage.feeder).toBeCloseTo(3, 1)
  expect(cage.bottle).toBeCloseTo(3, 1)
  expect(cage.droppings).toBe(0)
  for (const b of cage.birds) expect(b.hunger).toBeGreaterThan(98)
})
test('chicks are grown 2 days after hatching and then eat like the others', () => {
  const s = withChicks()
  const names = young(s).map((b) => b.name)
  const grown = live(s, 2.02, happy(100)).filter((e) => e.type === 'grown')
  expect(grown.map((e) => e.type === 'grown' && e.name)).toEqual(names)
  expect(s.birdsRaised).toBe(2)
  expect(young(s).every((b) => b.grown)).toBe(true)
  const [cage] = s.cages
  cage.birds = young(s)
  cage.eggs = []
  Object.assign(cage, { feeder: 4 })
  advance(s, 1)
  expect(cage.feeder).toBeCloseTo(2, 1)
})
test('eggs that were waiting in an older game hatch at the first moment of play, or away', () => {
  const [played, left] = [withEggs(), withEggs()]
  for (const s of [played, left]) for (const e of s.cages[0].eggs) e.progress = 1
  expect(advance(played, 0.001).filter((e) => e.type === 'hatched')).toHaveLength(1)
  expect(played.cages[0].birds).toHaveLength(4)
  expect(applyAway(left, 60_000).hatched).toHaveLength(2)
})
test('chicks grow up safely while the player is away', () => {
  const s = withChicks()
  const names = young(s).map((b) => b.name)
  const report = applyAway(s, 7 * 24 * 3_600_000)
  expect(report).toMatchObject({ hatched: [], grown: names })
  for (const b of young(s)) expect(b).toMatchObject({ grown: true, health: 100 })
})
test('nothing is laid while the player is away', () => {
  const s = start()
  s.cages[0].laying = 0.99
  applyAway(s, 3 * DAY_AWAY)
  expect(s.cages[0].eggs).toEqual([])
  expect(s.cages[0].laying).toBe(0.99)
})
test('chicks carry on when both parents die', () => {
  const s = withChicks()
  for (const b of s.cages[0].birds.slice(0, 2)) Object.assign(b, { health: 0.01, hunger: 0 })
  s.cages[0].feeder = 0
  const died = advance(s, 0.01).filter((e) => e.type === 'died')
  expect(died).toHaveLength(2)
  expect(s.over).toBe(false)
  expect(live(s, 2.02, happy(100)).filter((e) => e.type === 'grown')).toHaveLength(2)
})
test('eggs alone do not keep the game going', () => {
  const s = withEggs()
  for (const b of s.cages[0].birds) Object.assign(b, { health: 0.01, hunger: 0 })
  s.cages[0].feeder = 0
  expect(advance(s, 0.01).at(-1)).toEqual({ type: 'gameOver' })
  expect(s.over).toBe(true)
})
test('one long step and many short ones give the same story', () => {
  const story = (parts: number) => {
    const s = newGame('girl', 8)
    // Enough food that nobody has to refill it halfway.
    Object.assign(s.cages[0], { feeder: 60, bottle: 60 })
    const events: SimEvent[] = []
    for (let i = 0; i < parts; i++) events.push(...advance(s, 5 / parts))
    return { events, birds: s.cages[0].birds.map((b) => [b.name, b.look, b.sex, b.grown]) }
  }
  const once = story(1)
  // The cage is never cleaned, so there is sickness and weakness in the story too.
  expect(once.events.map((e) => e.type).filter((t) => ['laid', 'hatched', 'grown'].includes(t))).toEqual(['laid', 'hatched', 'grown', 'grown'])
  expect(story(1000)).toEqual(once)
})
test('budgies lay budgie eggs that hatch into budgies', () => {
  const s = start()
  for (const b of s.cages[0].birds) Object.assign(b, { breed: 'budgie', look: 'budgie-green' })
  live(s, 2.7, happy(100))
  expect(young(s)).toHaveLength(2)
  for (const b of young(s)) expect(b).toMatchObject({ breed: 'budgie', look: expect.stringMatching(/^budgie-/) })
})
