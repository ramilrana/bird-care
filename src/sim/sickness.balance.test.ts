import { expect, test } from 'vitest'
import { buy, collectDroppings, giveMedicine, play, refill } from './actions'
import { advance } from './advance'
import { isSick } from './health'
import { newGame } from './newGame'
import type { GameState } from './types'

// These tests take a second, or several on a busy computer, so they have a longer limit.
/** Cases of sickness for each hour of play in a full cage, looked after every so many minutes. */
function casesAnHour(everyMinutes: number) {
  const [seeds, days] = [12, 60]
  let cases = 0
  let lived = 0
  for (let seed = 1; seed <= seeds; seed++) {
    const s: GameState = newGame('girl', seed)
    const [c] = s.cages
    for (let i = 0; i < 4; i++) c.birds.push({ ...c.birds[i % 2], id: `bird-${90 + i}`, name: `B${i}`, place: 'young' })
    s.day = 3
    while (s.day < 3 + days && !s.over) {
      s.coins = 1000
      // The fox is not what this is about.
      s.fox = { comesOn: 1e6, visit: null }
      collectDroppings(s, c.id)
      for (const item of ['food', 'water', 'treats', 'medicine'] as const) buy(s, item)
      refill(s, c.id, 'food')
      refill(s, c.id, 'water')
      for (const b of c.birds.filter(isSick)) {
        buy(s, 'medicine')
        giveMedicine(s, b.id)
      }
      if (c.birds.some((b) => b.happiness < 65)) play(s, c.id)
      cases += advance(s, everyMinutes / 2.5).filter((e) => e.type === 'sick').length
    }
    lived += s.day - 3
  }
  return cases / ((lived * 2.5) / 60)
}
test('a full cage cleaned every 2 minutes has about 2 sick birds an hour', () => {
  const n = casesAnHour(2)
  expect(n).toBeGreaterThan(1)
  expect(n).toBeLessThan(4)
}, 30_000)
test('a neglected one has far more', () => expect(casesAnHour(4)).toBeGreaterThan(5), 30_000)
