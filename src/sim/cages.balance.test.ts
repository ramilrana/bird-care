import { expect, test } from 'vitest'
import { buy, collectDroppings, play, refill, sellDroppings, treatCage } from './actions'
import { advance } from './advance'
import { breedOfLook } from './breeds'
import { buyCage, cageOffer } from './cages'
import { hitFox } from './fox'
import { isSick } from './health'
import { newGame } from './newGame'
import { canSell, sellBird } from './trade'
import type { Cage, GameState } from './types'

/** 15 seconds of play. */
const VISIT = 0.1

/** What a careful player does in the few seconds at one cage. */
function visit(s: GameState, c: Cage) {
  if (s.fox.visit) hitFox(s)
  while (s.stock.food < 8 && buy(s, 'food').ok);
  while (s.stock.water < 8 && buy(s, 'water').ok);
  refill(s, c.id, 'food')
  refill(s, c.id, 'water')
  collectDroppings(s, c.id)
  sellDroppings(s)
  while (c.birds.some(isSick) && treatCage(s, c.id).ok);
  if (c.birds.some((b) => b.happiness < 65)) {
    if (s.stock.treats < 1) buy(s, 'treats')
    play(s, c.id)
  }
}

test.each([1, 2, 3, 4, 5, 6])('one player can look after six full cages for 60 days, seed %i', (seed) => {
  const s = newGame('girl', seed)
  s.coins = 1e6
  while (cageOffer(s)) buyCage(s)
  const looks = ['lovebird-green', 'budgie-green', 'cockatiel-grey', 'conure-sun', 'budgie-blue', 'lovebird-lutino']
  const [pip, mango] = s.cages[0].birds
  s.cages.forEach((c, k) => {
    c.items = ['feeder2', 'bottle2']
    c.birds = Array.from({ length: 6 }, (_, i) => ({ ...(i % 2 ? mango : pip), id: `bird-${100 + k * 10 + i}`, name: `B${k}${i}`, look: looks[k], breed: breedOfLook(looks[k]), place: i < 2 ? ('parent' as const) : ('young' as const) }))
  })
  s.day = 3
  const lost: string[] = []
  for (let i = 0; i < 60 / VISIT; i++) {
    visit(s, s.cages[i % 6])
    for (const e of advance(s, VISIT)) if (e.type === 'died' || e.type === 'snatched') lost.push(`${e.type} on day ${s.day.toFixed(1)}`)
  }
  expect(lost).toEqual([])
}, 30_000)

test('a careful new player can buy a second cage within 20 minutes', () => {
  const days = Array.from({ length: 9 }, (_, i) => {
    const s = newGame('girl', i + 1)
    while (s.coins < cageOffer(s)!.coins && s.day < 60) {
      const [c] = s.cages
      // Enough food for one cage only, as money is short.
      if (s.fox.visit) hitFox(s)
      if (s.stock.food < 2) buy(s, 'food')
      if (s.stock.water < 2) buy(s, 'water')
      refill(s, c.id, 'food')
      refill(s, c.id, 'water')
      collectDroppings(s, c.id)
      sellDroppings(s)
      while (c.birds.some(isSick) && treatCage(s, c.id).ok);
      if (c.birds.some((b) => b.happiness < 80)) {
        if (s.stock.treats < 1) buy(s, 'treats')
        play(s, c.id)
      }
      for (const b of [...c.birds]) if (b.place === 'young' && canSell(s, b.id).ok) sellBird(s, b.id)
      advance(s, VISIT)
    }
    return s.day
  }).sort((a, b) => a - b)
  expect(days.at(-1), days.map((d) => d.toFixed(1)).join(' ')).toBeLessThan(8)
}, 30_000)
