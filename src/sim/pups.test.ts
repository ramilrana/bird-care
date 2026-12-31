import { expect, test } from 'vitest'
import { advance } from './advance'
import { applyAway, joinReports } from './away'
import { CONFIG } from './config'
import { buyDog, canSellDog, keepDog, renameDog, sellDog } from './dog'
import { renameBird } from './names'
import { newGame } from './newGame'
import { loveBlock, parentsOf } from './pups'
import type { GameState, SimEvent } from './types'

const HOUR = 3_600_000
const pair = (seed = 1) => {
  const s = newGame('girl', seed)
  s.coins = 9000
  s.fox.comesOn = 1e6
  buyDog(s, 'male')
  buyDog(s, 'female')
  s.bowl = 10
  return s
}
const live = (s: GameState, days: number, fed = true, step = 0.05) => {
  const events: SimEvent[] = []
  for (let i = 0; i < Math.round(days / step); i++) {
    Object.assign(s.cages[0], { feeder: 4, bottle: 4, droppings: 0, eggs: [], laying: 0 })
    for (const b of s.cages[0].birds) Object.assign(b, { happiness: 100, sickDays: null })
    if (fed) s.bowl = 5
    s.fox.comesOn = 1e6
    events.push(...advance(s, step))
  }
  return events
}
const born = (e: SimEvent[]) => e.filter((x) => x.type === 'pupBorn')

test('two dogs have a pup after 4 days of care, and then it stops at three', () => {
  const s = pair()
  expect(loveBlock(s)).toBeNull()
  expect(born(live(s, 3.9))).toEqual([])
  const events = born(live(s, 0.2))
  expect(events).toHaveLength(1)
  expect(s.dogs).toHaveLength(3)
  expect(s.dogs[2]).toMatchObject({ born: true, kept: false })
  expect(s.dogs[2].ageDays).toBeLessThan(0.2)
  expect(events[0]).toEqual({ type: 'pupBorn', dogId: s.dogs[2].id, name: s.dogs[2].name })
  expect(new Set(s.dogs.map((d) => d.name)).size).toBe(3)
  expect(loveBlock(s)).toBe('full')
  expect(born(live(s, 40))).toEqual([])
  expect(s.dogs).toHaveLength(3)
  expect(s.pup).toBe(0)
})
test('both sexes come', () => {
  const sexes = Array.from({ length: 20 }, (_, i) => {
    const s = pair(i + 1)
    live(s, 4.2)
    return s.dogs[2].sex
  })
  expect(new Set(sexes).size).toBe(2)
})
test('one dog alone, or two that are not a bought pair, have none', () => {
  const s = pair()
  s.dogs[1].born = true
  expect(parentsOf(s)).toBeNull()
  expect(loveBlock(s)).toBe('needsPair')
  expect(born(live(s, 10))).toEqual([])
})
test('a hungry parent makes it wait, and nothing is lost', () => {
  const s = pair()
  live(s, 2)
  const before = s.pup
  expect(before).toBeCloseTo(0.5, 1)
  s.bowl = 0
  s.dogs[0].food = 59
  expect(loveBlock(s)).toBe('hungry')
  live(s, 3, false)
  expect(s.pup).toBeCloseTo(before, 5)
  s.dogs.forEach((d) => (d.food = 100))
  expect(born(live(s, 2.2))).toHaveLength(1)
})
test('no pup is born while the player is away', () => {
  const s = pair()
  live(s, 3.9)
  s.bowl = 10
  applyAway(s, 100 * HOUR)
  expect(s.dogs).toHaveLength(2)
  expect(s.pup).toBeCloseTo(0.975, 2)
})
test('a pup is grown after 24 fed days, and is told then', () => {
  const s = pair()
  live(s, 4.05)
  const { id, name } = s.dogs[2]
  expect(canSellDog(s, id)).toMatchObject({ ok: false, reason: `${name} is still growing.` })
  expect(live(s, 23.8).filter((e) => e.type === 'dogGrown')).toEqual([])
  expect(live(s, 0.4).filter((e) => e.type === 'dogGrown')).toEqual([{ type: 'dogGrown', dogId: id, name }])
  expect(canSellDog(s, id)).toEqual({ ok: true, reason: '', coins: 1500 })
})
test('without food it does not grow', () => {
  const s = pair()
  live(s, 4.05)
  s.bowl = 0
  for (const d of s.dogs) d.food = 0
  const { ageDays } = s.dogs[2]
  live(s, 5, false)
  expect(s.dogs[2].ageDays).toBeCloseTo(ageDays, 5)
})
test('it takes at least three absences to grow up, and the report names it', () => {
  const s = pair()
  live(s, 4.05)
  const { name } = s.dogs[2]
  const reports = Array.from({ length: 3 }, () => ((s.bowl = 10), applyAway(s, 1000 * HOUR)))
  expect(reports.map((r) => r.dogsGrown)).toEqual([[], [], [name]])
  expect(joinReports(reports[2], { ...reports[0] }).dogsGrown).toEqual([name])
})
test('ten days away with three dogs and no bones: nobody is gone', () => {
  const s = pair()
  live(s, 4.05)
  s.bowl = 0
  const r = applyAway(s, 1000 * HOUR)
  expect(s.dogs.map((d) => d.food)).toEqual([40, 40, 40].map((n) => expect.closeTo(n, 0)))
  expect(r.bowlEmpty).toBe(true)
  // Without bones the pup waits, and the report says so.
  expect(s.dogs[2].ageDays).toBeLessThan(9)
  expect(r.pupWaits).toBe(s.dogs[2].name)
  const age = s.dogs[2].ageDays
  applyAway(s, 1000 * HOUR)
  expect(s.dogs[2].ageDays).toBeCloseTo(age, 5)
  s.bowl = 10
  expect(applyAway(s, 1000 * HOUR).pupWaits).toBeNull()
  expect(s.dogs[2].ageDays).toBeCloseTo(age + 10, 0)
})
test('a hungry pup does not grow in play either', () => {
  const s = pair()
  live(s, 4.05)
  s.bowl = 0
  s.dogs[2].food = 40
  const age = s.dogs[2].ageDays
  live(s, 0.5, false)
  expect(s.dogs[2].ageDays).toBeCloseTo(age, 5)
})
test('after the grown one is sold it begins again from the start', () => {
  const s = pair()
  live(s, 28.2)
  const { coins } = s
  expect(sellDog(s, s.dogs[2].id)).toMatchObject({ ok: true })
  expect(s.coins).toBe(coins + 1500)
  expect(born(live(s, 3.9))).toEqual([])
  expect(born(live(s, 0.2))).toHaveLength(1)
})
test('without one parent there is no pup, the small one grows on, and the shop has the missing one', () => {
  const s = pair()
  live(s, 4.05)
  const mother = s.dogs.find((d) => d.sex === 'female' && !d.born)!
  s.bowl = 9.5
  const { coins } = s
  expect(sellDog(s, mother.id)).toMatchObject({ ok: true, message: 'Bella has a new home. You got 2,000 coins.' })
  expect(s.coins).toBe(coins + 2000)
  const age = s.dogs[1].ageDays
  live(s, 5)
  expect(s.dogs).toHaveLength(2)
  expect(s.pup).toBe(0)
  expect(s.dogs[1].ageDays).toBeCloseTo(age + 5, 1)
  s.coins = 4000
  // There is no room for a pup, so none is promised.
  expect(buyDog(s, 'female').message).toBe('Bella is your dog now! She will guard your birds.')
  // Three again, so it stays at that.
  expect(born(live(s, 10))).toEqual([])
  expect(s.dogs).toHaveLength(3)
})
test('bones that no longer fit go back to the stock when a dog is sold', () => {
  const s = pair()
  s.bowl = 9.5
  sellDog(s, s.dogs[1].id)
  expect(s.bowl).toBe(5)
  expect(s.stock.bones).toBe(5)
})
test('buying and selling at once loses half', () => {
  const s = newGame('girl')
  s.coins = 4000
  buyDog(s, 'female')
  sellDog(s, s.dogs[0].id)
  expect(s.coins).toBe(2000)
  expect(s.coinsEarned).toBe(0)
  expect(s.dogs).toEqual([])
})
test('names: no two animals share one, and a grown dog can be kept', () => {
  const s = pair()
  const [buddy, bella] = s.dogs
  expect(renameDog(s, buddy.id, '  Rex ')).toEqual({ ok: true, message: 'Buddy is now called Rex.' })
  expect(renameDog(s, bella.id, 'rex')).toEqual({ ok: false, message: 'You already have a dog called Rex.' })
  expect(renameDog(s, bella.id, 'pip')).toEqual({ ok: false, message: 'You already have a bird called Pip.' })
  expect(renameBird(s, 'bird-1', 'Bella')).toEqual({ ok: false, message: 'You already have a dog called Bella.' })
  expect(renameDog(s, bella.id, ' ').ok).toBe(false)
  expect(keepDog(s, bella.id).ok).toBe(true)
  expect(bella.kept).toBe(true)
})
test('never more than three, whatever is bought and sold', () => {
  const s = pair(7)
  for (let i = 0; i < 60; i++) {
    s.coins = 50_000
    live(s, 1.5)
    if (i % 7 === 3) sellDog(s, s.dogs[i % s.dogs.length].id)
    buyDog(s, 'male')
    buyDog(s, 'female')
    expect(s.dogs.length).toBeLessThanOrEqual(CONFIG.dog.most)
    expect(s.dogs.filter((d) => d.born).length).toBeLessThanOrEqual(1)
    expect(s.bowl).toBeLessThanOrEqual(10)
  }
})
test('dogs are no way to easy coins', () => {
  const { waitDays, growDays, pupEats, bornSells } = CONFIG.dog
  const { coins, amount } = CONFIG.prices.bones
  const days = waitDays + growDays
  const gain = bornSells - (days * 2 + growDays * pupEats) * (coins / amount)
  // One pair of lovebirds: two young each time, laid, hatched and grown in 5 days at most, less what they all eat and drink.
  const { layDays, hatchDays, growDays: birdDays } = CONFIG.breeding
  const broods = Math.floor(days / (layDays + hatchDays + birdDays))
  const care = days * 4 * (CONFIG.prices.food.coins / CONFIG.prices.food.amount + CONFIG.prices.water.coins / CONFIG.prices.water.amount)
  const birds = broods * 2 * CONFIG.breeds.lovebird.bird + days * 2 * CONFIG.prices.dropping - care
  expect(gain).toBeGreaterThan(0)
  expect(gain).toBeLessThan(birds / 2)
})
