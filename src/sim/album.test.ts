import { expect, test } from 'vitest'
import { advance } from './advance'
import { ALL_LOOKS, grownLooks, stepAlbum } from './album'
import { applyAway, joinReports } from './away'
import { newGame } from './newGame'
import { sellBird, takeMate } from './trade'
import type { GameState } from './types'

test('there are 18 places, by species', () => {
  expect(ALL_LOOKS).toHaveLength(18)
  expect(new Set(ALL_LOOKS).size).toBe(18)
  expect(ALL_LOOKS.slice(0, 6)).toEqual(['lovebird-green', 'lovebird-lutino', 'lovebird-masked-blue', 'lovebird-dutch-blue', 'lovebird-violet', 'budgie-green'])
  expect(ALL_LOOKS.at(-1)).toBe('macaw-green-winged')
})
test('only grown birds count, each color once', () => {
  const s = newGame('girl')
  s.cages[0].birds[0].grown = false
  s.cages[0].birds.push({ ...s.cages[0].birds[1], id: 'bird-9' })
  expect(grownLooks(s)).toEqual(['lovebird-lutino'])
})

const add = (s: GameState, look: string, change = {}) => {
  const n = s.nextId++
  s.cages[0].birds.push({ ...s.cages[0].birds[0], id: `bird-${n}`, name: `B${n}`, original: false, place: 'young', look, ...change })
  return `bird-${n}`
}
test('a new color is found once, pays, and stays after the bird is sold', () => {
  const s = newGame('girl')
  const { coins } = s
  expect(advance(s, 0.001)).toEqual([])
  const id = add(s, 'lovebird-violet')
  expect(advance(s, 0.001)).toEqual([{ type: 'sticker', look: 'lovebird-violet', coins: 100, species: false, all: false }])
  expect(s.coins).toBe(coins + 100)
  expect(s.coinsEarned).toBe(100)
  sellBird(s, id)
  add(s, 'lovebird-violet')
  expect(advance(s, 0.001)).toEqual([])
  expect(s.album).toEqual(['lovebird-green', 'lovebird-lutino', 'lovebird-violet'])
})
test('a chick fills no place until it is grown', () => {
  const s = newGame('girl')
  add(s, 'lovebird-violet', { grown: false, ageDays: 0 })
  expect(advance(s, 0.01)).toEqual([])
  s.cages[0].birds[2].ageDays = 50
  expect(advance(s, 0.01).map((e) => e.type)).toEqual(['grown', 'sticker'])
})
test('a bought mate counts too', () => {
  const s = newGame('girl')
  s.coins = 9000
  s.album = []
  s.cages[0].birds.pop()
  stepAlbum(s)
  expect(takeMate(s, 'cage-1').ok).toBe(true)
  const look = s.cages[0].birds[1].look
  if (look !== 'lovebird-green') expect(advance(s, 0.001)).toMatchObject([{ type: 'sticker', look }])
  expect(s.album).toContain(look)
})
test('the last of a species pays 300 more, and the last of all 2,000 more', () => {
  const s = newGame('girl')
  s.album = ['lovebird-green', 'lovebird-lutino', 'lovebird-masked-blue', 'lovebird-dutch-blue']
  add(s, 'lovebird-violet')
  expect(stepAlbum(s)).toEqual([{ type: 'sticker', look: 'lovebird-violet', coins: 400, species: true, all: false }])
  s.album = ALL_LOOKS.filter((x) => x !== 'lovebird-violet')
  const { coins } = s
  expect(stepAlbum(s)).toEqual([{ type: 'sticker', look: 'lovebird-violet', coins: 2400, species: true, all: true }])
  expect(s.coins).toBe(coins + 2400)
  expect(s.album).toHaveLength(18)
})
test('two at once are both paid, and count for the goal', () => {
  const s = newGame('girl')
  s.goals = { rest: {}, now: [{ id: 'sticker1', count: 0 }, ...s.goals.now.slice(1)], later: ['feed5', ...s.goals.later.filter((x) => x !== 'sticker1')] }
  add(s, 'lovebird-violet')
  add(s, 'lovebird-dutch-blue')
  expect(stepAlbum(s).map((e) => e.coins)).toEqual([100, 100])
  expect(s.goals.now[0]).toEqual({ id: 'sticker1', count: 1 })
})
test('a color found while away is in the report, and two reports join', () => {
  const s = newGame('girl')
  add(s, 'lovebird-violet', { grown: false, ageDays: 0 })
  const first = applyAway(s, 8 * 3_600_000)
  expect(first).toMatchObject({ stickers: [{ look: 'lovebird-violet', coins: 100 }] })
  const second = applyAway(s, 1000)
  expect(second).toMatchObject({ stickers: [] })
  expect(joinReports(first, second)).toMatchObject({ stickers: [{ look: 'lovebird-violet', coins: 100 }] })
})
