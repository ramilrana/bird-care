import { expect, test } from 'vitest'
import { newGame } from '../sim/newGame'
import type { ItemId } from '../sim/types'
import { nextActivity } from './cageLife'
import { makeRandom } from './materials'

const { next } = makeRandom(5)
const NOBODY = { feeder: 0, bottle: 0 }
const many = (change: (s: ReturnType<typeof newGame>) => void, busy = { feeder: 0, bottle: 0 }) => {
  const s = newGame('girl')
  change(s)
  return Array.from({ length: 400 }, () => nextActivity(s.cages[0].birds[0], s.cages[0], busy, next))
}
const places = (list: ReturnType<typeof many>) => new Set(list.map((a) => a.place))

test('a healthy bird rests, eats, drinks and naps', () => {
  const list = many(() => {})
  expect(places(list)).toEqual(new Set(['perch', 'feeder', 'bottle']))
  expect(new Set(list.map((a) => a.mood))).toEqual(new Set(['idle', 'hop', 'eat', 'drink', 'sleep']))
  for (const a of list) expect(a.seconds).toBeGreaterThan(2)
})
test('birds do not peck at an empty feeder or bottle', () => {
  expect(places(many((s) => (s.cages[0].feeder = 0)))).not.toContain('feeder')
  expect(places(many((s) => (s.cages[0].bottle = 0)))).not.toContain('bottle')
})
test('two birds never crowd the feeder', () => {
  expect(places(many(() => {}, { feeder: 1, bottle: 0 }))).not.toContain('feeder')
})
test('a second feeder and bottle each let one more bird in', () => {
  const both = (s: ReturnType<typeof newGame>) => Object.assign(s.cages[0], { items: ['feeder2', 'bottle2'], feeder: 8, bottle: 8 })
  expect(places(many(both, { feeder: 1, bottle: 1 }))).toEqual(new Set(['perch', 'feeder', 'bottle']))
  expect(places(many(both, { feeder: 2, bottle: 2 }))).toEqual(new Set(['perch']))
})
test('nobody eats or drinks from a second cup or bottle that is still empty', () => {
  const half = (s: ReturnType<typeof newGame>) => void Object.assign(s.cages[0], { items: ['feeder2', 'bottle2'], feeder: 4, bottle: 3 })
  expect(places(many(half, { feeder: 1, bottle: 1 }))).toEqual(new Set(['perch']))
})
test('a hungry bird goes straight to a filled feeder', () => {
  const list = many((s) => (s.cages[0].birds[0].hunger = 40))
  expect(list.every((a) => a.mood === 'eat')).toBe(true)
})
test('an unwell bird looks unwell and stays quiet', () => {
  const list = many((s) => {
    s.cages[0].birds[0].health = 45
  })
  expect(new Set(list.filter((a) => a.place === 'perch').map((a) => a.mood))).toEqual(new Set(['sick']))
})

test('a sick bird sits quietly even while its health is good, and only gets up to eat and drink', () => {
  const list = many((s) => (s.cages[0].birds[0].sickDays = 0))
  expect(new Set(list.map((a) => a.mood))).toEqual(new Set(['sick', 'eat', 'drink']))
})
test('a sick mother stays out of the nest', () => {
  const s = newGame('girl')
  s.cages[0].eggs = eggs()
  s.cages[0].birds[1].sickDays = 0
  const list = Array.from({ length: 200 }, () => nextActivity(s.cages[0].birds[1], s.cages[0], NOBODY, next))
  expect(list.some((a) => a.place === 'nest')).toBe(false)
})

const eggs = () => (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i}`, sex, look: 'lovebird-green', progress: 0 }))
const nestShare = (who: 'Pip' | 'Mango', withEggs = true) => {
  const s = newGame('girl')
  if (withEggs) s.cages[0].eggs = eggs()
  const bird = s.cages[0].birds.find((b) => b.name === who)!
  const list = Array.from({ length: 400 }, () => nextActivity(bird, s.cages[0], NOBODY, next))
  return list.filter((a) => a.place === 'nest').length / 400
}
test('a mother with eggs spends most of her time in the nest, and the father none', () => {
  expect(nestShare('Mango')).toBeGreaterThan(0.5)
  expect(nestShare('Mango')).toBeLessThan(0.8)
  expect(nestShare('Pip')).toBe(0)
  expect(nestShare('Mango', false)).toBe(0)
})
test('a hungry mother leaves her eggs to eat', () => {
  const s = newGame('girl')
  s.cages[0].eggs = eggs()
  s.cages[0].birds[1].hunger = 40
  expect(nextActivity(s.cages[0].birds[1], s.cages[0], NOBODY, next).place).toBe('feeder')
})

// --- Toys
const withToys = (change: (s: ReturnType<typeof newGame>) => void = () => {}, toys: ItemId[] = ['swing', 'bath']) => {
  const s = newGame('girl')
  change(s)
  return Array.from({ length: 600 }, () => nextActivity(s.cages[0].birds[0], s.cages[0], NOBODY, next, toys))
}
test('a well bird plays with a free toy now and then', () => {
  const list = withToys()
  const played = list.filter((a) => a.place === 'toy')
  expect(new Set(played.map((a) => a.toy))).toEqual(new Set(['swing', 'bath']))
  expect(played.length / list.length).toBeGreaterThan(0.1)
  expect(played.length / list.length).toBeLessThan(0.4)
  expect(withToys(() => {}, []).some((a) => a.place === 'toy')).toBe(false)
})
test('a sick, weak, hungry or thirsty bird does not play', () => {
  for (const trouble of [{ sickDays: 0 }, { health: 45 }, { hunger: 30 }, { thirst: 30 }])
    expect(withToys((s) => (Object.assign(s.cages[0].birds[0], trouble), Object.assign(s.cages[0], { feeder: 0, bottle: 0 }))).some((a) => a.place === 'toy'), JSON.stringify(trouble)).toBe(false)
})
