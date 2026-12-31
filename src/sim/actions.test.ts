import { expect, test } from 'vitest'
import { buy, collectDroppings, helpAvailable, petBird, play, refill, sellDroppings, takeHelp } from './actions'
import { advance } from './advance'
import { newGame } from './newGame'
import type { GameState } from './types'

const ID = 'cage-1'
const unchangedBy = (s: GameState, act: (s: GameState) => { ok: boolean }) => {
  const before = structuredClone(s)
  expect(act(s).ok).toBe(false)
  expect(s).toEqual(before)
}
const broke = () => {
  const s = newGame('girl')
  s.coins = 19
  Object.assign(s.stock, { food: 0, water: 0, treats: 0 })
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  return s
}

test('refilling adds whole portions up to the top', () => {
  const s = newGame('girl')
  s.cages[0].feeder = 1.5
  expect(refill(s, ID, 'food').ok).toBe(true)
  expect(s.cages[0].feeder).toBe(3.5)
  expect(s.stock.food).toBe(8)
})
test('tapping refill many times never overfills or goes below zero', () => {
  const s = newGame('girl')
  s.stock.water = 3
  s.cages[0].bottle = 0
  for (let i = 0; i < 20; i++) refill(s, ID, 'water')
  expect(s.cages[0].bottle).toBe(3)
  expect(s.stock.water).toBe(0)
})
test('refilling with nothing in stock says where to buy', () => {
  const s = newGame('girl')
  s.stock.food = 0
  s.cages[0].feeder = 0
  unchangedBy(s, (x) => refill(x, ID, 'food'))
  expect(refill(s, ID, 'food').message).toBe('You have no food. Buy more at the shop.')
})
test('a full feeder keeps your food', () => unchangedBy(newGame('girl'), (s) => refill(s, ID, 'food')))
test('playing cheers up both birds for one treat', () => {
  const s = newGame('girl')
  s.cages[0].birds[0].happiness = 40
  s.cages[0].birds[1].happiness = 85
  expect(play(s, ID).ok).toBe(true)
  expect(s.cages[0].birds.map((b) => b.happiness)).toEqual([70, 100])
  expect(s.stock.treats).toBe(4)
})
test('tapping play again does not waste treats on birds that are fully happy', () => {
  const s = newGame('girl')
  unchangedBy(s, (x) => play(x, ID))
  expect(play(s, ID).message).toBe('Pip and Mango are as happy as can be.')
})
test('playing needs a treat', () => {
  const s = newGame('girl')
  s.stock.treats = 0
  s.cages[0].birds[0].happiness = 50
  unchangedBy(s, (x) => play(x, ID))
})
test('cleaning takes the floor and the basket together', () => {
  const s = newGame('girl')
  Object.assign(s.cages[0], { droppings: 4, basket: 8 })
  expect(collectDroppings(s, ID).message).toBe('Collected 12 droppings. Sell them at the table.')
  expect(s.cages[0]).toMatchObject({ droppings: 0, basket: 0 })
  expect(s.stock.droppings).toBe(12)
  s.cages[0].basket = 1
  expect(collectDroppings(s, ID).ok).toBe(true)
  expect(collectDroppings(s, ID).ok).toBe(false)
})
test('droppings are collected, then sold', () => {
  const s = newGame('girl')
  s.cages[0].droppings = 6
  collectDroppings(s, ID)
  expect(s.cages[0].droppings).toBe(0)
  expect(s.stock.droppings).toBe(6)
  sellDroppings(s)
  expect(s.stock.droppings).toBe(0)
  expect(s.coins).toBe(560)
  expect(s.coinsEarned).toBe(60)
})
test('nothing to collect or sell changes nothing', () => {
  unchangedBy(newGame('girl'), (s) => collectDroppings(s, ID))
  unchangedBy(newGame('girl'), sellDroppings)
})
test.each([
  ['food', 480, 20],
  ['water', 495, 20],
  ['treats', 490, 10],
] as const)('buying %s', (item, coins, stock) => {
  const s = newGame('girl')
  expect(buy(s, item).ok).toBe(true)
  expect(s.coins).toBe(coins)
  expect(s.stock[item]).toBe(stock)
})
test('you cannot buy what you cannot afford', () => {
  const s = newGame('girl')
  s.coins = 19
  unchangedBy(s, (x) => buy(x, 'food'))
})
test('the neighbor helps when food, water and coins have run out', () => {
  const s = broke()
  expect(helpAvailable(s)).toEqual({ food: true, water: true })
  expect(takeHelp(s).ok).toBe(true)
  expect(s.stock).toMatchObject({ food: 4, water: 4, treats: 2 })
})
test('the neighbor gives only what is missing', () => {
  const s = broke()
  s.cages[0].feeder = 1
  takeHelp(s)
  expect(s.stock).toMatchObject({ food: 0, water: 4, treats: 0 })
})
test('no help with 20 coins, or while food and water remain', () => {
  const rich = broke()
  rich.coins = 20
  expect(helpAvailable(rich)).toBeNull()
  const fed = broke()
  Object.assign(fed.cages[0], { feeder: 0.5, bottle: 0.5 })
  expect(helpAvailable(fed)).toBeNull()
})
test('help comes once a day', () => {
  const s = broke()
  takeHelp(s)
  Object.assign(s.stock, { food: 0, water: 0 })
  advance(s, 0.9)
  unchangedBy(s, takeHelp)
  advance(s, 0.11)
  expect(takeHelp(s).ok).toBe(true)
})
test('no action works after game over, or on a cage that does not exist', () => {
  const s = broke()
  s.stock = { food: 5, water: 5, treats: 5, medicine: 1, bones: 0, droppings: 5 }
  s.coins = 500
  s.cages[0].droppings = 3
  unchangedBy(s, (x) => play(x, 'cage-9'))
  s.over = true
  for (const act of [(x: GameState) => refill(x, ID, 'food'), (x: GameState) => play(x, ID), (x: GameState) => collectDroppings(x, ID), sellDroppings, (x: GameState) => buy(x, 'food'), takeHelp]) unchangedBy(s, act)
})

// --- Petting
test('a bird enjoys being petted twice a game day, and every touch counts for the goal', () => {
  const s = newGame('girl')
  const [pip] = s.cages[0].birds
  pip.happiness = 60
  expect(petBird(s, 'bird-1')).toEqual({ ok: true, message: '', happier: true })
  expect(petBird(s, 'bird-1').happier).toBe(true)
  expect(petBird(s, 'bird-1')).toMatchObject({ ok: true, happier: false })
  expect(pip.happiness).toBe(70)
  expect(s.goals.now.find((g) => g.id === 'pet5')!.count).toBe(3)
  s.day = 1.2
  petBird(s, 'bird-1')
  expect(pip.happiness).toBe(75)
  expect(pip.petting).toEqual({ day: 1, times: 1 })
})
test('petting never goes over the top, and each bird has its own turn', () => {
  const s = newGame('girl')
  const [pip, mango] = s.cages[0].birds
  pip.happiness = 98
  mango.happiness = 50
  for (let i = 0; i < 3; i++) petBird(s, 'bird-1')
  petBird(s, 'bird-2')
  expect([pip.happiness, mango.happiness]).toEqual([100, 55])
})
test('a chick, a bird that is gone, and a finished game are left alone', () => {
  const s = newGame('girl')
  s.cages[0].birds[0].grown = false
  expect(petBird(s, 'bird-1').ok).toBe(false)
  expect(petBird(s, 'bird-99').ok).toBe(false)
  s.over = true
  expect(petBird(s, 'bird-2').ok).toBe(false)
  expect(s.goals.now.find((g) => g.id === 'pet5')!.count).toBe(0)
})
