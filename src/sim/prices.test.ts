import { expect, test } from 'vitest'
import { sellDroppings } from './actions'
import { CONFIG } from './config'
import { newGame } from './newGame'
import { BREED_IDS } from './types'

const kinds = BREED_IDS.map((id) => CONFIG.breeds[id])

test('each species is dearer than the one before, and lovebirds are the cheapest', () => {
  expect(CONFIG.breeds.lovebird).toEqual({ eggs: null, egg: 100, bird: 300, mate: 400 })
  for (const what of ['egg', 'bird', 'mate'] as const) for (let i = 1; i < kinds.length; i++) expect(kinds[i][what], `${what} ${BREED_IDS[i]}`).toBeGreaterThan(kinds[i - 1][what])
})
test('ten droppings sell for 100 coins', () => {
  const s = newGame('girl')
  s.stock.droppings = 10
  s.coins = 0
  sellDroppings(s)
  expect(s.coins).toBe(100)
})
test('a bought mate never sells for more than it cost', () => {
  for (const k of kinds) expect(k.mate).toBeGreaterThan(k.bird)
})
