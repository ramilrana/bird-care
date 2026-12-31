import { expect, test } from 'vitest'
import { newBird } from './breeding'
import { buyCage, cageNumber, cageOffer, keptCage, moveBird, moveTargets } from './cages'
import { newGame } from './newGame'
import type { Bird, GameState } from './types'

const rich = (cages = 1) => {
  const s = newGame('girl')
  s.coins = 100_000
  for (let i = 1; i < cages; i++) buyCage(s)
  return s
}
const add = (s: GameState, cage: number, over: Partial<Bird> = {}) => {
  const b = { ...newBird(s, { sex: 'male', look: 'lovebird-green', place: 'young', grown: true, gifted: false, ageDays: 5 }), ...over }
  s.cages[cage].birds.push(b)
  return b
}
const refused = (s: GameState, act: () => { ok: boolean; message: string }) => {
  const before = structuredClone(s)
  const r = act()
  expect(r.ok).toBe(false)
  expect(s).toEqual(before)
  return r.message
}

test('the second cage costs 1,000 coins, the third 2,000, then 500 more each time, up to six', () => {
  const s = rich()
  const paid: number[] = []
  for (let offer = cageOffer(s); offer; offer = cageOffer(s)) {
    expect(offer.number).toBe(s.cages.length + 1)
    const before = s.coins
    expect(buyCage(s).ok).toBe(true)
    paid.push(before - s.coins)
    expect(paid.at(-1)).toBe(offer.coins)
  }
  expect(paid).toEqual([1000, 2000, 2500, 3000, 3500])
  expect(s.cages.map((c) => cageNumber(c.id))).toEqual([1, 2, 3, 4, 5, 6])
  expect(refused(s, () => buyCage(s))).toBe('There is no free place. Sell an empty one first.')
})
test('a new cage is empty and clean, with food and water in it', () => {
  const s = rich(2)
  expect(s.cages[1]).toEqual({ id: 'cage-2', birds: [], eggs: [], feeder: 4, bottle: 4, droppings: 0, basket: 0, laying: 0, items: [] })
})
test('a new cage takes the first free place', () => {
  const s = rich(4)
  s.cages.splice(1, 1)
  expect(cageOffer(s)).toEqual({ number: 2, coins: 2500 })
  buyCage(s)
  expect(s.cages.map((c) => c.id)).toEqual(['cage-1', 'cage-2', 'cage-3', 'cage-4'])
})
test('too few coins buy nothing', () => {
  const s = newGame('girl')
  s.coins = 999
  expect(refused(s, () => buyCage(s))).toBe('You need 1 more coin.')
  s.over = true
  refused(s, () => buyCage(s))
})

test('birds in an empty cage become its pair, and more live there as young', () => {
  const s = rich(2)
  const a = add(s, 0)
  const b = add(s, 0, { sex: 'female' })
  const c = add(s, 0)
  expect(moveBird(s, a.id, 'cage-2')).toEqual({ ok: true, message: `${a.name} has moved to cage 2.` })
  expect(a.place).toBe('parent')
  moveBird(s, c.id, 'cage-2')
  expect(c.place).toBe('young')
  moveBird(s, b.id, 'cage-2')
  expect(b.place).toBe('parent')
  expect(s.cages[1].birds).toEqual([a, c, b])
  expect(s.cages[0].birds.map((x) => x.name)).toEqual(['Pip', 'Mango'])
})
test('a first bird can move and still cannot be sold, and its mate starts again', () => {
  const s = rich(2)
  s.cages[0].laying = 0.7
  expect(moveBird(s, 'bird-1', 'cage-2').ok).toBe(true)
  expect(s.cages[1].birds[0]).toMatchObject({ original: true, place: 'parent' })
  expect(s.cages[0].laying).toBe(0)
})
test('the pair carries on when one of the young leaves', () => {
  const s = rich(2)
  const a = add(s, 0)
  s.cages[0].laying = 0.7
  moveBird(s, a.id, 'cage-2')
  expect(s.cages[0].laying).toBe(0.7)
})
test('a move that cannot be made changes nothing and says why', () => {
  const s = rich(3)
  const chick = add(s, 0, { grown: false })
  const sick = add(s, 0, { sickDays: 0 })
  const well = add(s, 0)
  expect(refused(s, () => moveBird(s, chick.id, 'cage-2'))).toBe(`${chick.name} is still growing.`)
  expect(refused(s, () => moveBird(s, sick.id, 'cage-2'))).toBe(`${sick.name} is sick. Give medicine first.`)
  expect(refused(s, () => moveBird(s, well.id, 'cage-1'))).toBe(`${well.name} already lives here.`)
  expect(refused(s, () => moveBird(s, well.id, 'cage-9'))).toBe('That is not here.')
  expect(refused(s, () => moveBird(s, 'bird-99', 'cage-2'))).toBe('That bird is no longer here.')
  add(s, 1, { breed: 'budgie', look: 'budgie-blue' })
  expect(refused(s, () => moveBird(s, well.id, 'cage-2'))).toBe('Only budgies live there.')
  for (let i = 0; i < 6; i++) add(s, 2)
  expect(refused(s, () => moveBird(s, well.id, 'cage-3'))).toBe('That cage is full.')
  s.over = true
  refused(s, () => moveBird(s, well.id, 'cage-2'))
})
test('eggs count as places taken', () => {
  const s = rich(2)
  for (let i = 0; i < 4; i++) add(s, 1)
  s.cages[1].eggs = [1, 2].map((i) => ({ id: `egg-${90 + i}`, sex: 'male', look: 'lovebird-green', progress: 0 }))
  expect(refused(s, () => moveBird(s, 'bird-1', 'cage-2'))).toBe('That cage is full.')
})
test('the last grown bird stays with eggs or chicks', () => {
  const s = rich(2)
  s.cages[0].birds = s.cages[0].birds.slice(0, 1)
  const chick = add(s, 0, { grown: false })
  expect(refused(s, () => moveBird(s, 'bird-1', 'cage-2'))).toBe(`Pip has to look after ${chick.name}.`)
  s.cages[0].birds.pop()
  s.cages[0].eggs = [{ id: 'egg-90', sex: 'male', look: 'lovebird-green', progress: 0 }]
  expect(refused(s, () => moveBird(s, 'bird-1', 'cage-2'))).toBe('Pip has to look after the eggs.')
  s.cages[0].eggs = []
  expect(moveBird(s, 'bird-1', 'cage-2').ok).toBe(true)
})
test('the cage kept for incubator chicks takes no other bird', () => {
  const s = rich(2)
  expect(keptCage(s)).toBeNull()
  const egg = (id: string, sex: 'male' | 'female') => ({ id, sex, look: 'budgie-blue', progress: 0 })
  s.incubator = { eggs: { breed: 'budgie', cageId: 'cage-2', progress: 0, pair: [egg('egg-90', 'male'), egg('egg-91', 'female')] } }
  expect(keptCage(s)).toBe('cage-2')
  expect(refused(s, () => moveBird(s, 'bird-1', 'cage-2'))).toBe('That cage waits for the chicks in the incubator.')
})
test('the list of cages to move to says which can be chosen', () => {
  const s = rich(3)
  add(s, 1, { breed: 'budgie', look: 'budgie-blue' })
  expect(moveTargets(s, 'bird-1')).toEqual([
    { cageId: 'cage-2', number: 2, reason: 'Only budgies live there.' },
    { cageId: 'cage-3', number: 3, reason: '' },
  ])
  expect(moveTargets(s, 'bird-99')).toEqual([])
})
