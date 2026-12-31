import { expect, test } from 'vitest'
import { refill } from './actions'
import { advance } from './advance'
import { layingDaysLeft } from './breeding'
import { sickChance } from './health'
import { buyItem, capacityOf, ITEMS, joyLoss, layingShare, sicknessShare } from './items'
import { newGame } from './newGame'
import { ITEM_IDS, type ItemId } from './types'

const start = (...items: ItemId[]) => {
  const s = newGame('girl')
  s.coins = 5000
  const [cage] = s.cages
  cage.items = items
  return { s, cage }
}

test('ten items at the agreed prices, each once', () => {
  expect(Object.fromEntries(ITEMS.map((i) => [i.id, i.coins]))).toEqual({ feeder2: 100, bottle2: 100, ladder: 100, shelf: 100, swing: 150, hoop: 150, forage: 200, bath: 250, covers: 300, nest2: 400 })
  expect(ITEMS.map((i) => i.id)).toEqual([...ITEM_IDS])
  for (const i of ITEMS) expect(i.name && i.effect).toBeTruthy()
})
test('buying takes the coins once and puts the item in the cage', () => {
  const { s, cage } = start()
  expect(buyItem(s, 'cage-1', 'swing')).toEqual({ ok: true, message: 'You bought a swing.' })
  expect(cage.items).toEqual(['swing'])
  expect(buyItem(s, 'cage-1', 'swing')).toEqual({ ok: false, message: 'The cage already has a swing.' })
  expect(s.coins).toBe(4850)
  expect(cage.items).toEqual(['swing'])
})
test('nothing is bought without enough coins, or for a cage or item that is not there', () => {
  const { s, cage } = start()
  s.coins = 99
  expect(buyItem(s, 'cage-1', 'ladder')).toEqual({ ok: false, message: 'You need 1 more coin.' })
  s.coins = 5000
  expect(buyItem(s, 'cage-9', 'ladder').ok).toBe(false)
  expect(buyItem(s, 'cage-1', 'piano' as ItemId).ok).toBe(false)
  s.over = true
  expect(buyItem(s, 'cage-1', 'ladder').ok).toBe(false)
  expect(s.coins).toBe(5000)
  expect(cage.items).toEqual([])
})
test('a second feeder and bottle come empty and then hold 8 together', () => {
  const { s, cage } = start()
  buyItem(s, 'cage-1', 'feeder2')
  expect(cage.feeder).toBe(4)
  expect(capacityOf(cage, 'feeder')).toBe(8)
  expect(capacityOf(cage, 'bottle')).toBe(4)
  refill(s, 'cage-1', 'food')
  expect(cage.feeder).toBe(8)
  expect(refill(s, 'cage-1', 'water').ok).toBe(false)
  buyItem(s, 'cage-1', 'bottle2')
  refill(s, 'cage-1', 'water')
  expect(cage.bottle).toBe(8)
})
test('a refill never goes a hair over the top, so the save file still opens', () => {
  const { s, cage } = start()
  cage.feeder = 2.0000005
  refill(s, 'cage-1', 'food')
  expect(cage.feeder).toBeLessThanOrEqual(4)
})
test('toys keep birds happy for longer, and add up', () => {
  const { cage } = start('ladder')
  const loss = (...items: ItemId[]) => {
    cage.items = items
    return joyLoss(cage)
  }
  expect(loss()).toBe(1)
  expect(loss('ladder')).toBeCloseTo(0.9)
  expect(loss('shelf')).toBeCloseTo(0.9)
  expect(loss('swing')).toBeCloseTo(0.85)
  expect(loss('hoop')).toBeCloseTo(0.85)
  expect(loss('forage')).toBeCloseTo(0.8)
  const all = start('ladder', 'shelf', 'swing', 'hoop', 'forage')
  advance(all.s, 1)
  expect(all.cage.birds[0].happiness).toBeCloseTo(92.5, 1)
})
test('a bath and covers each make sickness 30% less likely, even in a clean cage', () => {
  const { cage } = start('bath')
  expect(sicknessShare(cage)).toBeCloseTo(0.7)
  cage.items = ['bath', 'covers']
  expect(sickChance(cage.birds[0], cage)).toBeCloseTo(0.004)
})
test('an extra nest box makes laying 25% faster, but never under 1.25 days', () => {
  const { cage } = start()
  const days = (happiness: number, ...items: ItemId[]) => {
    cage.items = items
    for (const b of cage.birds) b.happiness = happiness
    return layingDaysLeft(cage)
  }
  expect(days(70)).toBeCloseTo(2)
  expect(days(70, 'nest2')).toBeCloseTo(1.5)
  expect(days(100)).toBeCloseTo(1.6)
  expect(days(100, 'nest2')).toBeCloseTo(1.25)
  expect(layingShare(cage)).toBeCloseTo(0.75)
})
