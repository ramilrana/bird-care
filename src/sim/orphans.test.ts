import { expect, test } from 'vitest'
import { helpAvailable, takeHelp } from './actions'
import { advance } from './advance'
import { applyAway } from './away'
import { buyCage } from './cages'
import { newGame } from './newGame'
import { canSell, sellBird } from './trade'
import type { Bird, GameState } from './types'

const HOUR = 3_600_000
const twoCages = () => {
  const s = newGame('girl')
  s.coins = 5000
  s.fox.comesOn = 1e6
  buyCage(s)
  return s
}
const budgies = (s: GameState, n = 2): Bird[] => {
  const birds = s.cages[0].birds.slice(0, n).map((b, i) => ({ ...b, id: `bird-${40 + i}`, name: ['Kiwi', 'Sunny'][i], breed: 'budgie' as const, look: 'budgie-blue', original: false }))
  s.cages[1].birds = birds
  return birds
}
const eggs = () => (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${60 + i}`, sex, look: 'budgie-blue', progress: 0.2 }))

test('an empty cage with food in it does not stop the neighbor from helping', () => {
  const s = twoCages()
  Object.assign(s, { coins: 0 })
  Object.assign(s.stock, { food: 0, water: 0 })
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  expect(helpAvailable(s)).toEqual({ food: true, water: true })
  expect(takeHelp(s).ok).toBe(true)
})
test('one hungry cage is enough for help, even when another still has food', () => {
  const s = twoCages()
  budgies(s)
  Object.assign(s, { coins: 0 })
  Object.assign(s.stock, { food: 0, water: 0 })
  s.cages[0].feeder = 0
  expect(helpAvailable(s)).toEqual({ food: true, water: false })
  s.cages[0].feeder = 2
  expect(helpAvailable(s)).toBeNull()
})
test('the last grown bird is not sold away from eggs or chicks', () => {
  const s = twoCages()
  const [kiwi, sunny] = budgies(s)
  s.cages[1].eggs = eggs()
  expect(sellBird(s, sunny.id).ok).toBe(true)
  expect(canSell(s, kiwi.id)).toEqual({ ok: false, reason: 'Kiwi has to look after the eggs.', coins: 0 })
  s.cages[1].eggs = []
  s.cages[1].birds.push({ ...kiwi, id: 'bird-50', name: 'Echo', grown: false, ageDays: 0, place: 'young' })
  expect(canSell(s, kiwi.id).reason).toBe('Kiwi has to look after Echo.')
})
test('eggs left alone by death or the fox still hatch, and the chicks grow up', () => {
  const s = twoCages()
  s.cages[1].eggs = eggs()
  const hatched = Array.from({ length: 45 }, () => {
    for (const c of s.cages) Object.assign(c, { feeder: 4, bottle: 4, droppings: 0 })
    return advance(s, 0.02)
  }).flat().filter((e) => e.type === 'hatched')
  expect(hatched).toHaveLength(1)
  expect(s.cages[1].birds.map((b) => [b.breed, b.grown])).toEqual([['budgie', false], ['budgie', false]])
  for (let i = 0; i < 105; i++) {
    for (const c of s.cages) Object.assign(c, { feeder: 4, bottle: 4, droppings: 0 })
    advance(s, 0.02)
  }
  expect(s.cages[1].birds.every((b) => b.grown)).toBe(true)
})
test('the report after an absence names the cages where something ran out', () => {
  const s = twoCages()
  budgies(s)
  Object.assign(s.cages[1], { feeder: 0.1, bottle: 4 })
  const r = applyAway(s, HOUR)
  expect(r).toMatchObject({ feederEmpty: true, feederCages: ['cage-2'], bottleCages: [] })
})
test('prices in messages are written as on the buttons', () => {
  const s = newGame('girl')
  s.coins = 0
  expect(buyCage(s).message).toBe('You need 1,000 more coins.')
})
