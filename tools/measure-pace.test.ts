import { writeFileSync } from 'node:fs'
import { expect, test } from 'vitest'
import { QUESTIONS } from '../src/book/book'
import { buy, collectDroppings, petBird, play, refill, sellDroppings, treatCage } from '../src/sim/actions'
import { advance } from '../src/sim/advance'
import { applyAway } from '../src/sim/away'
import { BREEDS, birdPrice } from '../src/sim/breeds'
import { buyCage, cageOffer } from '../src/sim/cages'
import { CONFIG } from '../src/sim/config'
import { buyDog } from '../src/sim/dog'
import { takeGift } from '../src/sim/gift'
import { GOALS, swapGoal, takeGoal } from '../src/sim/goals'
import { renameBird } from '../src/sim/names'
import { answerQuestion } from '../src/sim/quiz'
import { hitFox } from '../src/sim/fox'
import { isSick } from '../src/sim/health'
import { buyEggs, buyIncubator, emptyCage, unlocked } from '../src/sim/incubator'
import { newGame } from '../src/sim/newGame'
import { canSell, sellBird } from '../src/sim/trade'
import { BREED_IDS, type GameState } from '../src/sim/types'

/** 15 seconds of play. */
const VISIT = 0.1
const minutes = (days: number) => Math.round((days * CONFIG.dayMs) / 60_000)

function care(s: GameState) {
  if (s.fox.visit) hitFox(s)
  for (const c of s.cages.filter((x) => x.birds.length)) {
    while (s.stock.food < 4 && buy(s, 'food').ok);
    while (s.stock.water < 4 && buy(s, 'water').ok);
    refill(s, c.id, 'food')
    refill(s, c.id, 'water')
    collectDroppings(s, c.id)
    while (c.birds.some(isSick) && treatCage(s, c.id).ok);
    if (c.birds.some((b) => b.happiness < 80)) {
      if (s.stock.treats < 1) buy(s, 'treats')
      play(s, c.id)
    }
    for (const b of [...c.birds]) if (b.place === 'young' && canSell(s, b.id).ok) sellBird(s, b.id)
  }
  sellDroppings(s)
  reachGoals(s)
}
/** Does what the goals ask when it is quick, and takes the coins. Upgrades are not in this player's plan. */
function reachGoals(s: GameState) {
  const [bird] = s.cages.flatMap((c) => c.birds)
  for (const { id, count } of [...s.goals.now]) {
    const { what, need } = GOALS[id]
    if (what === 'pet') petBird(s, bird.id)
    if (what === 'rename' && count < need) renameBird(s, bird.id, `Bird ${Math.round(s.day * 10)}`)
    if (what === 'quiz') answerQuestion(s, QUESTIONS[0], 0)
    if (what === 'upgrade') swapGoal(s, id)
    else takeGoal(s, id)
  }
}

/** Sells every young bird, and saves only for the next kind, then for the dog. */
function careful(seed: number) {
  const s = newGame('girl', seed)
  takeGift(s, 1)
  const at: Record<string, number> = {}
  const note = (what: string) => void (at[what] ??= s.day)
  while (s.day < 400 && !s.over && !at.dog) {
    care(s)
    if (s.cages.length < 2) {
      if (s.coins >= cageOffer(s)!.coins + 50 && buyCage(s).ok) note('second cage')
    } else if (!s.incubator) {
      if (s.coins >= CONFIG.prices.incubator + 50 && buyIncubator(s).ok) note('incubator')
    } else {
      const next = BREED_IDS.find((b) => b !== 'lovebird' && !s.raised.includes(b))
      if (!next) {
        if (buyDog(s, 'male').ok) note('dog')
      } else if (unlocked(s, next) && !s.incubator.eggs && !s.cages.some((c) => c.birds[0]?.breed === next)) {
        const kind = BREEDS[next].home
        if (!emptyCage(s, kind)) {
          if (s.coins >= cageOffer(s, kind)!.coins + 50) buyCage(s, kind)
        } else if (s.coins >= CONFIG.breeds[next].eggs! + 50) buyEggs(s, next)
      }
    }
    advance(s, VISIT)
    for (const b of s.raised) note(b)
  }
  return at
}

/** For the owner. Writes to the file that is named: `MEASURE=pace.txt npx vitest run tools/measure-pace.test.ts`. */
test.runIf(process.env.MEASURE)('how long the game is', () => {
  const games = Array.from({ length: 9 }, (_, i) => careful(i + 1))
  const rows = ['second cage', 'incubator', ...BREED_IDS, 'dog'].map((what) => {
    const all = games.map((g) => g[what] ?? Infinity).sort((a, b) => a - b)
    return `${what}: ${minutes(all[4])} minutes (${minutes(all[0])} to ${minutes(all[8])})`
  })
  // One night of 8 hours, with everybody fed and the eggs just laid.
  const night = (s: GameState) => {
    const was = new Set(s.cages.flatMap((c) => c.birds.map((b) => b.id)))
    const report = applyAway(s, 8 * 3_600_000)
    const grown = s.cages.flatMap((c) => c.birds).filter((b) => !was.has(b.id) && b.grown)
    return `${report.droppings * CONFIG.prices.dropping} coins of droppings, ${grown.reduce((n, b) => n + birdPrice(b), 0)} for the young`
  }
  const egg = (look: string, n: number) => ({ id: `egg-${n}`, sex: 'male' as const, look, progress: 0 })
  const pair = newGame('girl')
  pair.cages[0].eggs = [egg('lovebird-green', 90), egg('lovebird-green', 91)]
  const full = newGame('girl')
  const [home] = full.cages
  full.cages = Array.from({ length: 6 }, (_, k) => ({ ...structuredClone(home), id: `cage-${k + 1}`, birds: Array.from({ length: 6 }, (_, i) => ({ ...home.birds[i % 2], id: `bird-${k * 10 + i + 100}`, name: `B${k}${i}` })) }))
  rows.push(`a night with one pair and two eggs: ${night(pair)}`, `a night with six full homes: ${night(full)}`)
  writeFileSync(process.env.MEASURE!, rows.join('\n') + '\n')
  expect(rows).toHaveLength(11)
}, 120_000)
