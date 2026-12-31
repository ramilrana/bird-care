import { expect, test } from 'vitest'
import { buy } from './actions'
import { advance } from './advance'
import { applyAway } from './away'
import { bowlSize, buyDog, dogGuards, dogOffer, fillBowl, isGrownDog } from './dog'
import { foxArrived, hitFox } from './fox'
import { newGame } from './newGame'
import type { GameState, SimEvent } from './types'

const rich = () => {
  const s = newGame('girl')
  s.coins = 5000
  return s
}
const withDog = () => {
  const s = rich()
  buyDog(s, 'male')
  s.fox.comesOn = 1e6
  return s
}
const live = (s: GameState, days: number, step = 0.05) => {
  const events: SimEvent[] = []
  for (let i = 0; i < Math.round(days / step); i++) {
    Object.assign(s.cages[0], { feeder: 4, bottle: 4, droppings: 0 })
    for (const b of s.cages[0].birds) Object.assign(b, { happiness: 100, sickDays: null })
    events.push(...advance(s, step))
  }
  return events
}

test('a dog costs 4,000 coins, one of each sex, and the first comes with a full bowl', () => {
  const s = rich()
  s.coins = 3999
  expect(dogOffer(s)).toMatchObject({ sexes: ['male', 'female'], coins: 4000, reason: 'You need 1 more coin.' })
  expect(buyDog(s, 'male')).toEqual({ ok: false, message: 'You need 1 more coin.' })
  s.coins = 5000
  expect(buyDog(s, 'male')).toEqual({ ok: true, message: 'Buddy is your dog now! He will guard your birds.' })
  expect(s).toMatchObject({ coins: 1000, bowl: 5 })
  expect(s.dogs).toEqual([{ id: 'dog-3', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 100, kept: false }])
  expect(s.nextId).toBe(4)
  s.coins = 9000
  s.bowl = 1
  expect(buyDog(s, 'male')).toEqual({ ok: false, message: 'You already have a male dog.' })
  expect(dogOffer(s).sexes).toEqual(['female'])
  expect(buyDog(s, 'female')).toEqual({ ok: true, message: 'Bella is your dog now! She and Buddy can have a pup.' })
  // Only the first brings bones.
  expect(s).toMatchObject({ coins: 5000, bowl: 1 })
  expect(dogOffer(s).sexes).toEqual([])
  expect(buyDog(s, 'female').ok).toBe(false)
  expect(s.dogs).toHaveLength(2)
})
test('a dog never has the name of another animal', () => {
  const s = rich()
  s.coins = 9000
  s.cages[0].birds[0].name = 'buddy'
  buyDog(s, 'male')
  expect(s.dogs[0].name).toBe('Max')
})
test('it eats one bone a day', () => {
  const s = withDog()
  live(s, 3)
  expect(s.bowl).toBeCloseTo(2, 1)
  expect(s.dogs[0].food).toBeGreaterThan(98)
})
test('the bowl takes whole bones, up to 5, and says why when it cannot', () => {
  const s = withDog()
  expect(fillBowl(s)).toEqual({ ok: false, message: 'The bowl is full enough.' })
  s.bowl = 1.5
  expect(fillBowl(s)).toEqual({ ok: false, message: 'You have no bones. Buy more at the shop.' })
  expect(buy(s, 'bones')).toEqual({ ok: true, message: 'Bought 5 bones.' })
  expect(s.coins).toBe(970)
  expect(fillBowl(s)).toEqual({ ok: true, message: 'Added 3 bones.' })
  expect(s).toMatchObject({ bowl: 4.5, stock: { bones: 2 } })
  s.dogs = []
  expect(fillBowl(s).ok).toBe(false)
})
test('one bowl feeds all: it holds 10 for a family, and a pup eats half', () => {
  const s = withDog()
  s.coins = 9000
  buyDog(s, 'female')
  expect(bowlSize(s)).toBe(10)
  s.stock.bones = 20
  expect(fillBowl(s).message).toBe('Added 5 bones.')
  s.dogs.push({ ...s.dogs[0], id: 'dog-90', name: 'Tiny', born: true, ageDays: 0 })
  s.nextId = 91
  expect(isGrownDog(s.dogs[2])).toBe(false)
  live(s, 2)
  expect(s.bowl).toBeCloseTo(5, 1)
  for (const d of s.dogs) expect(d.food).toBeGreaterThan(98)
})
test('without bones a dog is hungry after some days, and waits, however long: it never dies', () => {
  const s = withDog()
  s.bowl = 0
  const events = live(s, 20)
  expect(s.dogs[0].food).toBe(0)
  expect(events.filter((e) => e.type === 'dogHungry')).toEqual([{ type: 'dogHungry', name: 'Buddy' }])
  s.bowl = 5
  live(s, 1)
  expect(s.dogs[0].food).toBeGreaterThan(95)
})
test('while away hunger goes slowly, and stops at 40', () => {
  const s = withDog()
  const report = applyAway(s, 30 * 24 * 3_600_000)
  // Five bones, and hunger goes slowly.
  expect(s.bowl).toBeCloseTo(2.5, 1)
  s.bowl = 0
  expect(applyAway(s, 30 * 24 * 3_600_000).bowlEmpty).toBe(true)
  expect(s.dogs[0].food).toBe(40)
  expect(report.bowlEmpty).toBe(false)
})
const foxAtCage = (s: GameState) => {
  s.day = 10
  s.fox.comesOn = 10
  advance(s, 0.001)
  foxArrived(s)
}
test('a fed dog chases the fox off in 20 seconds', () => {
  const s = withDog()
  foxAtCage(s)
  expect(live(s, 0.12, 0.01).filter((e) => e.type === 'foxLeft')).toEqual([])
  expect(live(s, 0.03, 0.01).filter((e) => e.type === 'foxLeft')).toMatchObject([{ why: 'dog' }])
  expect(s.cages[0].birds).toHaveLength(2)
})
test('with a dog there, one hit is enough', () => {
  const s = withDog()
  foxAtCage(s)
  expect(hitFox(s)).toMatchObject({ ok: true, gone: true })
})
test('a hungry dog does not chase', () => {
  const s = withDog()
  Object.assign(s, { bowl: 0 })
  s.dogs[0].food = 39
  expect(dogGuards(s)).toBe(false)
  foxAtCage(s)
  expect(hitFox(s).gone).toBe(false)
  expect(live(s, 0.82, 0.01).filter((e) => e.type === 'snatched')).toHaveLength(1)
})
test('a pup does not chase, but any fed grown dog does', () => {
  const s = withDog()
  Object.assign(s.dogs[0], { born: true, ageDays: 3 })
  expect(dogGuards(s)).toBe(false)
  s.dogs.push({ ...s.dogs[0], id: 'dog-9', name: 'Max', born: false, ageDays: 24, food: 20 })
  expect(dogGuards(s)).toBe(false)
  s.dogs[1].food = 40
  expect(dogGuards(s)).toBe(true)
})
