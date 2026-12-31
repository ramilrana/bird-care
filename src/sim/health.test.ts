import { expect, test } from 'vitest'
import { giveMedicine, treatCage } from './actions'
import { advance } from './advance'
import { applyAway } from './away'
import { breedingBlock } from './breeding'
import { sickChance } from './health'
import { newGame } from './newGame'
import { canSell } from './trade'
import type { GameState, SimEvent } from './types'

const STEP = 0.01
const care = (s: GameState) => {
  Object.assign(s.cages[0], { feeder: 4, bottle: 4, droppings: 0 })
  for (const b of s.cages[0].birds) b.happiness = 100
}
/** Good care by default. `hold` runs before every step. */
const live = (s: GameState, days: number, hold: (s: GameState) => void = care) => {
  const events: SimEvent[] = []
  for (let i = 0; i < Math.round(days / STEP); i++) {
    hold(s)
    events.push(...advance(s, STEP))
  }
  return events
}
const start = (seed = 1) => {
  const s = newGame('girl', seed)
  const [cage] = s.cages
  return { s, cage, pip: cage.birds[0], mango: cage.birds[1] }
}

test('a clean cage is safe, and dirt, a sick mate, sadness and weakness each add risk', () => {
  const { cage, pip, mango } = start()
  const at = (droppings: number) => {
    cage.droppings = droppings
    return sickChance(pip, cage)
  }
  expect(at(0)).toBeCloseTo(0.01)
  expect(at(5)).toBeCloseTo(0.01)
  expect(at(8)).toBeCloseTo(0.124)
  expect(at(10)).toBeCloseTo(0.2)
  mango.sickDays = 0
  expect(at(0)).toBeCloseTo(0.06)
  pip.happiness = 39
  expect(at(0)).toBeCloseTo(0.12)
  pip.health = 50
  expect(at(0)).toBeCloseTo(0.24)
  expect(at(10)).toBeLessThanOrEqual(0.95)
})
const filthy = (s: GameState) => {
  care(s)
  s.cages[0].droppings = 10
  for (const b of s.cages[0].birds) Object.assign(b, { happiness: 0, health: 45 })
}
test('nobody falls sick in the first 3 days, however bad the cage', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { s } = start(seed)
    expect(live(s, 2.98, filthy).filter((e) => e.type === 'sick')).toEqual([])
  }
})
test('after that a filthy cage makes birds sick', () => {
  const { s, cage } = start()
  s.day = 3
  expect(live(s, 4, filthy).some((e) => e.type === 'sick')).toBe(true)
  expect(cage.birds.some((b) => b.sickDays !== null)).toBe(true)
})
test('nobody falls sick while the player is away, or in the safe time after', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const { s, cage } = start(seed)
    s.day = 10
    filthy(s)
    applyAway(s, 150 * 3_600_000)
    expect(cage.birds.every((b) => b.sickDays === null)).toBe(true)
    expect(live(s, 0.75, filthy).filter((e) => e.type === 'sick')).toEqual([])
  }
})
test('chance does not depend on how often the game is drawn', () => {
  const run = (parts: number) => {
    const { s, cage } = start(4)
    s.day = 3
    Object.assign(cage, { feeder: 60, bottle: 60, droppings: 10 })
    const events: SimEvent[] = []
    for (let i = 0; i < parts; i++) events.push(...advance(s, 2 / parts))
    return [s.seed, events.map((e) => e.type)]
  }
  expect(run(1700)).toEqual(run(1))
})
test('a sick bird in good care loses 25 health a day and is well after 3 days', () => {
  const { s, pip } = start()
  pip.sickDays = 0
  live(s, 1)
  expect(pip.health).toBeCloseTo(75, 0)
  const events = live(s, 2.05)
  expect(events.filter((e) => e.type === 'recovered')).toEqual([{ type: 'recovered', birdId: 'bird-1', name: 'Pip' }])
  expect(pip.sickDays).toBeNull()
  expect(pip.health).toBeGreaterThan(24)
  expect(pip.health).toBeLessThan(28)
})
test('a weak bird does not live through sickness without medicine', () => {
  const { s, cage, pip } = start()
  Object.assign(pip, { sickDays: 0, health: 70 })
  live(s, 3)
  expect(cage.birds).toHaveLength(1)
})
test('thirst or a dirty cage starts the recovery again', () => {
  for (const spoil of [(s: GameState) => (s.cages[0].birds[0].thirst = 0), (s: GameState) => (s.cages[0].droppings = 6)]) {
    const { s, cage, pip } = start()
    pip.sickDays = 2
    spoil(s)
    if (pip.thirst === 0) cage.bottle = 0
    advance(s, STEP)
    expect(pip.sickDays).toBeLessThan(0.02)
  }
})
test('sickness stands still while the player is away', () => {
  const { s, pip } = start()
  Object.assign(pip, { sickDays: 1.5, health: 60 })
  const report = applyAway(s, 24 * 3_600_000)
  expect(pip).toMatchObject({ sickDays: 1.5, health: 60 })
  expect(report.sick).toEqual(['Pip'])
})
test.each([5, 8, 24])('a nearly well bird is not lost because the player was away for %i hours', (hours) => {
  const { s, cage, pip } = start()
  // A full cage with nobody to clean it.
  for (let i = 0; i < 4; i++) cage.birds.push({ ...cage.birds[i % 2], id: `bird-${i + 5}`, place: 'young' })
  s.stock.medicine = 0
  Object.assign(pip, { sickDays: 2.5, health: 37.5 })
  applyAway(s, hours * 3_600_000)
  // It takes a moment to reach the cage.
  advance(s, 0.3)
  expect(pip.sickDays).toBeGreaterThanOrEqual(2.5)
  live(s, 1)
  expect(cage.birds).toContain(pip)
  expect(pip.sickDays).toBeNull()
})
test('the safe time also protects a sick bird', () => {
  const { s, pip } = start()
  Object.assign(pip, { sickDays: 0, health: 60 })
  s.graceDays = 0.8
  live(s, 0.7)
  expect(pip.health).toBe(60)
})

const poor = (change: { droppings?: number; happiness?: number }, health = 100) => {
  const { s, pip } = start()
  pip.health = health
  live(s, 1, (x) => {
    care(x)
    x.cages[0].droppings = change.droppings ?? 0
    for (const b of x.cages[0].birds) b.happiness = change.happiness ?? 100
  })
  return pip.health
}
test('a dirty cage and an unhappy bird each slowly lower health', () => {
  expect(poor({ droppings: 5 })).toBeCloseTo(90, 0)
  expect(poor({ happiness: 39 })).toBeCloseTo(90, 0)
  expect(poor({ droppings: 5, happiness: 39 })).toBeCloseTo(80, 0)
  expect(poor({ droppings: 3, happiness: 60 }, 50)).toBeCloseTo(70, 0)
})
test('poor care alone never takes health below 30, and leaves a weaker bird as it is', () => {
  expect(poor({ droppings: 10, happiness: 0 }, 35)).toBe(30)
  expect(poor({ droppings: 10, happiness: 0 }, 20)).toBe(20)
})
test('poor care does not make starving any faster', () => {
  const { s, pip } = start()
  live(s, 1, (x) => {
    Object.assign(x.cages[0], { feeder: 0, bottle: 4, droppings: 10 })
    for (const b of x.cages[0].birds) b.hunger = 0
  })
  expect(pip.health).toBeCloseTo(75, 0)
})
test('a slow fall past 50 gives one warning', () => {
  const { s, pip } = start()
  pip.health = 52
  const events = live(s, 1, (x) => {
    care(x)
    x.cages[0].droppings = 5
  })
  expect(events.filter((e) => e.type === 'healthWarning')).toHaveLength(1)
})

test('one medicine cures one bird, and a second tap wastes nothing', () => {
  const { s, pip } = start()
  s.stock.medicine = 2
  pip.sickDays = 1
  expect(giveMedicine(s, 'bird-1')).toEqual({ ok: true, message: 'Pip feels better already!' })
  expect(pip.sickDays).toBeNull()
  expect(giveMedicine(s, 'bird-1')).toEqual({ ok: false, message: 'Pip is not sick.' })
  expect(s.stock.medicine).toBe(1)
})
test('medicine is kept when there is no one to give it to', () => {
  const { s, pip } = start()
  expect(giveMedicine(s, 'bird-99').ok).toBe(false)
  s.over = true
  pip.sickDays = 0
  expect(giveMedicine(s, 'bird-1').ok).toBe(false)
  expect(s.stock.medicine).toBe(1)
  Object.assign(s, { over: false })
  s.stock.medicine = 0
  s.coins = 59
  expect(giveMedicine(s, 'bird-1')).toEqual({ ok: false, message: 'You have no medicine. You need 1 more coin to buy some.' })
  expect(pip.sickDays).toBe(0)
  expect(s.coins).toBe(59)
})
test('with none left, medicine is bought and given at once', () => {
  const { s, pip } = start()
  Object.assign(s, { coins: 100 })
  s.stock.medicine = 0
  pip.sickDays = 0
  expect(giveMedicine(s, 'bird-1')).toEqual({ ok: true, message: 'You bought medicine for 60 coins. Pip feels better already!' })
  expect(pip.sickDays).toBeNull()
  expect(s.coins).toBe(40)
  expect(s.stock.medicine).toBe(0)
})
test('the medicine button cures the weakest sick bird first', () => {
  const { s, cage, pip } = start()
  const mango = cage.birds[1]
  Object.assign(pip, { sickDays: 0, health: 80 })
  Object.assign(mango, { sickDays: 0, health: 40 })
  expect(treatCage(s, cage.id).message).toBe('Mango feels better already!')
  expect(mango.sickDays).toBeNull()
  expect(pip.sickDays).toBe(0)
})
test('the medicine button uses nothing when no bird is sick, and says what helps a weak one', () => {
  const { s, cage, pip } = start()
  expect(treatCage(s, cage.id)).toEqual({ ok: false, message: 'No bird is sick here.' })
  pip.health = 45
  expect(treatCage(s, cage.id)).toEqual({ ok: false, message: 'Pip is weak, but not sick. Food, water, play and a clean cage will help.' })
  expect(treatCage(s, 'cage-9').ok).toBe(false)
  expect(s.stock.medicine).toBe(1)
  expect(s.coins).toBe(500)
})
test('a pair waits to lay while one is sick, and carries on where it was', () => {
  const { s, cage, pip } = start()
  Object.assign(cage, { laying: 0.5 })
  pip.sickDays = 0
  expect(breedingBlock(cage)).toBe('sick')
  live(s, 0.2)
  expect(cage.laying).toBe(0.5)
  pip.sickDays = null
  cage.birds.push({ ...pip, id: 'bird-9', place: 'young', sickDays: 0 })
  expect(breedingBlock(cage)).toBeNull()
})
test('a sick bird cannot be sold', () => {
  const { s, cage, pip } = start()
  cage.birds.push({ ...pip, id: 'bird-9', name: 'Kiwi', original: false, place: 'young', sickDays: 0 })
  expect(canSell(s, 'bird-9')).toEqual({ ok: false, reason: 'Kiwi is sick. Give medicine first.', coins: 0 })
})
test('a broke player without medicine can still save a strong bird by caring for it', () => {
  const { s, cage, pip } = start()
  Object.assign(s, { coins: 0 })
  s.stock.medicine = 0
  cage.birds.pop()
  pip.sickDays = 0
  live(s, 4)
  expect(s.over).toBe(false)
  expect(cage.birds).toHaveLength(1)
})
