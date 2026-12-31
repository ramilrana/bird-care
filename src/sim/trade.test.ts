import { expect, test } from 'vitest'
import { isRare } from './breeds'
import { breedingBlock, newBird, pairOf } from './breeding'
import { newGame } from './newGame'
import { canSell, mateOffer, moveIn, sellBird, sellEgg, takeMate } from './trade'
import type { Bird, GameState } from './types'

const GREEN = 'lovebird-green'
const add = (s: GameState, over: Partial<Bird> = {}) => {
  const b = newBird(s, { sex: 'male', look: GREEN, place: 'young', grown: true, gifted: false, ageDays: 2, ...over })
  s.cages[0].birds.push(b)
  return b
}
const withEggs = () => {
  const s = newGame('girl')
  s.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i}`, sex, look: GREEN, progress: 0.5 }))
  return s
}
/** Only Pip (male) or Mango (female) is left. */
const alone = (name = 'Pip') => {
  const s = newGame('girl')
  s.cages[0].birds = s.cages[0].birds.filter((b) => b.name === name)
  return s
}
const refused = (s: GameState, act: () => { ok: boolean }) => {
  const before = structuredClone(s)
  expect(act().ok).toBe(false)
  expect(s).toEqual(before)
}

test('an egg sells for 100 coins and the other one stays', () => {
  const s = withEggs()
  expect(sellEgg(s, 'egg-0')).toMatchObject({ ok: true })
  expect(s).toMatchObject({ coins: 600, coinsEarned: 100 })
  expect(s.cages[0].eggs.map((e) => e.id)).toEqual(['egg-1'])
  refused(s, () => sellEgg(s, 'egg-0'))
})
test.each([
  [GREEN, 300],
  ['lovebird-violet', 450],
])('a grown young %s sells for %i coins, once', (look, price) => {
  const s = newGame('girl')
  const b = add(s, { look })
  expect(canSell(s, b.id)).toMatchObject({ ok: true, coins: price })
  expect(sellBird(s, b.id).ok).toBe(true)
  expect(s).toMatchObject({ coins: 500 + price, coinsEarned: price })
  expect(s.cages[0].birds).toHaveLength(2)
  refused(s, () => sellBird(s, b.id))
})
test('birds that cannot be sold each say why', () => {
  const s = newGame('girl')
  const gift = add(s, { gifted: true })
  const chick = add(s, { grown: false })
  const lone = alone()
  lone.cages[0].birds = []
  const last = add(lone)
  const reasons = [canSell(s, 'bird-1'), canSell(s, gift.id), canSell(s, chick.id), canSell(lone, last.id)]
  for (const r of reasons) expect(r.ok).toBe(false)
  expect(new Set(reasons.map((r) => r.reason)).size).toBe(4)
  for (const [game, id] of [[s, 'bird-1'], [s, gift.id], [s, chick.id], [lone, last.id]] as const) refused(game, () => sellBird(game, id))
})
test('a grown young bird takes the place of a dead mate', () => {
  const s = alone('Pip')
  const daughter = add(s, { sex: 'female' })
  expect(moveIn(s, daughter.id).ok).toBe(true)
  expect(pairOf(s.cages[0])).toMatchObject({ father: { name: 'Pip' }, mother: { id: daughter.id } })
})
test('a bird of the same sex cannot', () => {
  const s = alone('Pip')
  const son = add(s)
  expect(moveIn(s, son.id).message).toBe('Pip needs a female.')
  refused(s, () => moveIn(s, son.id))
})
test('nor can a chick, a parent, or a bird with no free place', () => {
  const s = newGame('girl')
  const son = add(s)
  refused(s, () => moveIn(s, son.id))
  refused(s, () => moveIn(s, 'bird-1'))
  const lone = alone('Pip')
  const chick = add(lone, { sex: 'female', grown: false })
  refused(lone, () => moveIn(lone, chick.id))
})
test('when both parents are gone, two young can become the pair', () => {
  const s = alone('nobody')
  const a = add(s)
  const b = add(s, { sex: 'female' })
  expect([moveIn(s, a.id).ok, moveIn(s, b.id).ok]).toEqual([true, true])
  expect(pairOf(s.cages[0])).not.toBeNull()
})
test.each([
  ['Pip', 'female'],
  ['Mango', 'male'],
])('a mate for %s costs 400 coins and is a grown %s', (name, sex) => {
  const s = alone(name)
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 400, gift: false })
  expect(takeMate(s, 'cage-1').ok).toBe(true)
  expect(s.coins).toBe(100)
  const mate = s.cages[0].birds[1]
  expect(mate).toMatchObject({ sex, grown: true, gifted: false, original: false, place: 'parent' })
  expect(isRare(mate.look)).toBe(false)
  expect(pairOf(s.cages[0])).not.toBeNull()
})
test('there is no offer for a pair, or for a chick on its own', () => {
  expect(mateOffer(newGame('girl'), 'cage-1')).toBeNull()
  const s = alone('nobody')
  add(s, { grown: false })
  expect(mateOffer(s, 'cage-1')).toBeNull()
})
test('a lone young bird that gets a mate becomes a parent too', () => {
  const s = alone('nobody')
  add(s)
  takeMate(s, 'cage-1')
  expect(pairOf(s.cages[0])).not.toBeNull()
})
test('the neighbor gives a mate to a player who cannot pay', () => {
  const s = alone()
  s.coins = 399
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 0, gift: true })
  expect(takeMate(s, 'cage-1').ok).toBe(true)
  expect(s.coins).toBe(399)
  expect(s.cages[0].birds[1].gifted).toBe(true)
  expect(canSell(s, s.cages[0].birds[1].id).ok).toBe(false)
})
test('there is no gift while there are eggs to sell or hatch', () => {
  const s = withEggs()
  s.cages[0].birds.pop()
  s.coins = 0
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 400, gift: false })
  refused(s, () => takeMate(s, 'cage-1'))
})
test('the next gift comes 3 days later at the earliest', () => {
  const s = alone()
  Object.assign(s, { coins: 0, day: 10 })
  takeMate(s, 'cage-1')
  s.cages[0].birds.pop()
  s.day = 12.9
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 400, gift: false })
  s.day = 13
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 0, gift: true })
})
test('nothing can be traded after the game is over', () => {
  const s = withEggs()
  const b = add(s)
  s.over = true
  refused(s, () => sellEgg(s, 'egg-0'))
  refused(s, () => sellBird(s, b.id))
  refused(s, () => moveIn(s, b.id))
  const lone = alone()
  lone.over = true
  expect(mateOffer(lone, 'cage-1')).toBeNull()
  refused(lone, () => takeMate(lone, 'cage-1'))
})
test('selling the last egg lets the pair get ready to lay again', () => {
  const s = withEggs()
  sellEgg(s, 'egg-0')
  expect(breedingBlock(s.cages[0])).toBe('eggsFirst')
  sellEgg(s, 'egg-1')
  expect(breedingBlock(s.cages[0])).toBeNull()
})

// --- Other species
test('a lone conure gets a conure for 1,600 coins', () => {
  const s = alone()
  Object.assign(s, { coins: 1600 })
  Object.assign(s.cages[0].birds[0], { breed: 'conure', look: 'conure-sun' })
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 1600, gift: false })
  expect(takeMate(s, 'cage-1').ok).toBe(true)
  expect(s.coins).toBe(0)
  expect(s.cages[0].birds[1]).toMatchObject({ breed: 'conure', look: 'conure-green-cheeked', sex: 'female', gifted: false })
})
test("the neighbor's mate is of the last bird's species", () => {
  const s = alone()
  Object.assign(s, { coins: 599 })
  Object.assign(s.cages[0].birds[0], { breed: 'budgie', look: 'budgie-blue' })
  expect(mateOffer(s, 'cage-1')).toEqual({ price: 0, gift: true })
  takeMate(s, 'cage-1')
  expect(s.cages[0].birds[1]).toMatchObject({ breed: 'budgie', gifted: true })
})
test('a cockatiel egg sells for 250 coins', () => {
  const s = withEggs()
  s.cages[0].eggs[0].look = 'cockatiel-grey'
  expect(sellEgg(s, 'egg-0')).toEqual({ ok: true, message: 'Sold an egg for 250 coins.' })
  expect(s.coins).toBe(750)
})
