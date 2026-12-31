import { expect, test } from 'vitest'
import { buy, collectDroppings, giveMedicine, helpAvailable, play, refill, sellDroppings, takeHelp } from './actions'
import { advance } from './advance'
import { buyDog, fillBowl } from './dog'
import { hitFox } from './fox'
import { isSick } from './health'
import { buyItem, ITEMS } from './items'
import { newGame } from './newGame'
import { mateOffer, sellBird, sellEgg, takeMate } from './trade'
import type { GameState } from './types'

const TICK = 0.1
const look = (s: GameState) => {
  const [c] = s.cages
  // One seed ball at each look: the fox is gone long before its 2 minutes are up.
  if (s.fox.visit) hitFox(s)
  if (helpAvailable(s)) takeHelp(s)
  if (c.droppings >= 2) {
    collectDroppings(s, c.id)
    sellDroppings(s)
  }
  if (s.stock.water < 2) buy(s, 'water')
  if (s.stock.food < 2) buy(s, 'food')
  refill(s, c.id, 'food')
  refill(s, c.id, 'water')
  for (const b of c.birds.filter(isSick)) {
    if (s.stock.medicine < 1) buy(s, 'medicine')
    giveMedicine(s, b.id)
  }
  if (c.birds.some((b) => b.happiness < 60)) {
    if (s.stock.treats < 1) buy(s, 'treats')
    play(s, c.id)
  }
}
const live = (s: GameState, days: number, act: (s: GameState) => void) => {
  for (let t = 0; t < days && !s.over; t += TICK) {
    act(s)
    advance(s, TICK)
  }
}

test('a careful player keeps every bird healthy and happy for a month', () => {
  const s = newGame('girl')
  live(s, 30, look)
  expect(s.cages[0].birds.filter((b) => b.original)).toHaveLength(2)
  // Nobody sold the young, so the cage is full.
  expect(s.cages[0].birds).toHaveLength(6)
  for (const b of s.cages[0].birds) {
    expect(b.health).toBeGreaterThan(50)
    expect(b.happiness).toBeGreaterThan(40)
  }
  expect(s.coins).toBeGreaterThan(400)
})
test('a player who does nothing loses between day five and six', () => {
  const s = newGame('girl')
  live(s, 10, () => {})
  expect(s.over).toBe(true)
  expect(s.day).toBeGreaterThanOrEqual(4.9)
  expect(s.day).toBeLessThan(6)
})
test('a player with nothing left survives with help from the neighbor', () => {
  const s = newGame('girl')
  s.coins = 0
  s.stock = { food: 0, water: 0, treats: 0, medicine: 1, bones: 0, droppings: 0 }
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  live(s, 10, look)
  expect(s.over).toBe(false)
  expect(s.cages[0].birds.filter((b) => b.original)).toHaveLength(2)
})
const month = (sell: (s: GameState) => void) => {
  const s = newGame('girl', 3)
  live(s, 30, (x) => {
    look(x)
    sell(x)
  })
  return s
}
const sellYoung = (s: GameState) => {
  for (const b of s.cages[0].birds.filter((x) => x.place === 'young' && x.grown)) sellBird(s, b.id)
}
const sellEggs = (s: GameState) => {
  for (const e of [...s.cages[0].eggs]) sellEgg(s, e.id)
}
test('raising every clutch pays for a second cage within a month', () => {
  const s = month(sellYoung)
  expect(s.coins).toBeGreaterThanOrEqual(1500)
  expect(s.birdsRaised).toBeGreaterThanOrEqual(8)
})
// The limits below stand about a quarter around what was measured on 2026-12-30 at the new prices: day 8 to 11, and day 23 to 26.
test.each([1, 2, 3, 4, 5])('a player who sells young can own every item between day 6 and 14 (game %i)', (seed) => {
  const s = newGame('girl', seed)
  let done = 0
  live(s, 30, (x) => {
    look(x)
    sellYoung(x)
    for (const i of ITEMS) if (x.coins >= i.coins + 150) buyItem(x, 'cage-1', i.id)
    if (!done && x.cages[0].items.length === ITEMS.length) done = x.day
  })
  expect(s.over).toBe(false)
  expect(done).toBeGreaterThan(6)
  expect(done).toBeLessThan(14)
})
test.each([1, 2, 3])('saving up for the dog takes until day 17 to 32, after every upgrade (game %i)', (seed) => {
  const s = newGame('girl', seed)
  let bought = 0
  live(s, 62, (x) => {
    look(x)
    sellYoung(x)
    for (const i of ITEMS) if (x.coins >= i.coins + 150) buyItem(x, 'cage-1', i.id)
    if (!bought && x.coins >= 4150 && buyDog(x, 'male').ok) bought = x.day
    if (x.dogs.length && x.bowl < 1) {
      buy(x, 'bones')
      fillBowl(x)
    }
  })
  expect(bought).toBeGreaterThan(17)
  expect(bought).toBeLessThan(32)
  expect(s.dogs[0].food).toBeGreaterThan(90)
})
test('selling eggs earns less than raising young, but still a living', () => {
  const eggs = month(sellEggs)
  expect(eggs.coins).toBeGreaterThan(1000)
  expect(eggs.coins).toBeLessThan(month(sellYoung).coins)
})
test('a broke player with one bird left is breeding again within 5 days', () => {
  const s = newGame('girl')
  Object.assign(s, { coins: 0, stock: { food: 0, water: 0, treats: 0, medicine: 0, bones: 0, droppings: 0 } })
  s.cages[0].birds.pop()
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  let laid = false
  live(s, 5, (x) => {
    look(x)
    if (mateOffer(x, 'cage-1')) takeMate(x, 'cage-1')
    laid ||= x.cages[0].eggs.length > 0
  })
  expect(laid).toBe(true)
})
