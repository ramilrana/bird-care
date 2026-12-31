import { expect, test } from 'vitest'
import { readSaveFile, writeSaveFile } from '../save/file'
import { buyCage, cageOffer } from './cages'
import { buyItem, ITEMS, itemRefund, sellItem } from './items'
import { newGame } from './newGame'
import { homeRefund, sellHome } from './refunds'
import type { GameState } from './types'

const rich = (cages = 1) => {
  const s = newGame('girl')
  s.coins = 50_000
  for (let i = 1; i < cages; i++) buyCage(s)
  return s
}
const refused = (s: GameState, act: () => { ok: boolean; message: string }) => {
  const before = structuredClone(s)
  const r = act()
  expect(r.ok).toBe(false)
  expect(s).toEqual(before)
  return r.message
}

test('every upgrade sells for half its price', () => {
  for (const item of ITEMS) {
    const s = rich()
    buyItem(s, 'cage-1', item.id)
    const before = s.coins
    expect(sellItem(s, 'cage-1', item.id).ok).toBe(true)
    expect(s.coins - before).toBe(item.coins / 2)
    expect(itemRefund(item.id)).toBe(item.coins / 2)
    expect(s.cages[0].items).toEqual([])
  }
  const s = rich()
  buyItem(s, 'cage-1', 'swing')
  expect(sellItem(s, 'cage-1', 'swing').message).toBe('You sold the swing for 75 coins.')
  expect(s.coinsEarned).toBe(0)
})
test('food and water that no longer fit go back to the stock', () => {
  const s = rich()
  buyItem(s, 'cage-1', 'feeder2')
  buyItem(s, 'cage-1', 'bottle2')
  Object.assign(s.cages[0], { feeder: 7.5, bottle: 3 })
  Object.assign(s.stock, { food: 1, water: 1 })
  sellItem(s, 'cage-1', 'feeder2')
  sellItem(s, 'cage-1', 'bottle2')
  expect(s.cages[0]).toMatchObject({ feeder: 4, bottle: 3 })
  expect(s.stock).toMatchObject({ food: 5, water: 1 })
  s.fox.comesOn = 5
  expect(readSaveFile(writeSaveFile(s, 1))).not.toBeNull()
})
test('what is not there cannot be sold', () => {
  const s = rich()
  refused(s, () => sellItem(s, 'cage-1', 'swing'))
  refused(s, () => sellItem(s, 'cage-9', 'swing'))
  buyItem(s, 'cage-1', 'swing')
  s.over = true
  refused(s, () => sellItem(s, 'cage-1', 'swing'))
})

test('an empty cage sells for half of what the newest one cost, so buying and selling never pays', () => {
  const s = rich(4)
  expect(homeRefund(s, 'cage-2')).toEqual({ coins: 1250, reason: '' })
  const offers: number[] = []
  for (const id of ['cage-2', 'cage-4', 'cage-3']) {
    const before = s.coins
    expect(sellHome(s, id).ok).toBe(true)
    offers.push(s.coins - before)
    expect(cageOffer(s)!.coins).toBe(2 * (s.coins - before))
  }
  expect(offers).toEqual([1250, 1000, 500])
  expect(s.cages.map((c) => c.id)).toEqual(['cage-1'])
})
test('an aviary sells for 1,750, with half of its upgrades, and what was in it is kept', () => {
  const s = rich()
  buyCage(s, 'aviary')
  buyItem(s, 'aviary-2', 'swing')
  Object.assign(s.cages[1], { feeder: 3.6, bottle: 4, droppings: 2, basket: 1 })
  Object.assign(s.stock, { food: 0, water: 0, droppings: 1 })
  expect(homeRefund(s, 'aviary-2').coins).toBe(1825)
  expect(sellHome(s, 'aviary-2').message).toBe('You sold aviary 2 for 1,825 coins.')
  expect(s.stock).toMatchObject({ food: 4, water: 4, droppings: 4 })
})
test('a home that is in use is not sold, and says why', () => {
  const s = rich(3)
  expect(refused(s, () => sellHome(s, 'cage-1'))).toBe('Your first cage stays with you.')
  s.cages[1].birds.push({ ...s.cages[0].birds[0], id: 'bird-70' })
  expect(refused(s, () => sellHome(s, 'cage-2'))).toBe('Only an empty cage can be sold.')
  s.cages[1].birds = []
  s.cages[1].eggs = [{ id: 'egg-70', sex: 'male', look: 'lovebird-green', progress: 0 }]
  expect(refused(s, () => sellHome(s, 'cage-2'))).toBe('Only an empty cage can be sold.')
  const egg = (id: string, sex: 'male' | 'female') => ({ id, sex, look: 'budgie-blue', progress: 0 })
  s.incubator = { eggs: { breed: 'budgie', cageId: 'cage-3', progress: 0, pair: [egg('egg-80', 'male'), egg('egg-81', 'female')] } }
  expect(refused(s, () => sellHome(s, 'cage-3'))).toBe('This cage waits for the chicks in the incubator.')
  s.incubator = null
  s.fox.visit = { cageId: 'cage-3', left: 0.5, hits: 0, guarded: 0, out: 0.1 }
  expect(refused(s, () => sellHome(s, 'cage-3'))).toBe('Chase the fox away first.')
  refused(s, () => sellHome(s, 'cage-9'))
  s.fox.visit = null
  s.over = true
  refused(s, () => sellHome(s, 'cage-3'))
})
