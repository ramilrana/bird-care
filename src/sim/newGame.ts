import { CONFIG } from './config'
import { firstVisit } from './fox'
import { freshGoals } from './goals'
import type { Bird, Gender, GameState } from './types'

const starter = (id: string, name: string, sex: Bird['sex'], look: string): Bird => ({
  id,
  name,
  breed: 'lovebird',
  look,
  sex,
  ageDays: 30,
  original: true,
  place: 'parent',
  gifted: false,
  kept: false,
  petting: { day: 0, times: 0 },
  grown: true,
  hunger: 100,
  thirst: 100,
  happiness: 100,
  health: 100,
  sickDays: null,
  droppingProgress: 0,
})

/** `seed` decides the colors and names chance will bring. */
export function newGame(gender: Gender, seed = 1): GameState {
  const { coins, ...stock } = CONFIG.start
  const { capacity } = CONFIG.cage
  return {
    version: 10,
    playerName: '',
    gender,
    day: 0,
    coins,
    coinsEarned: 0,
    stock: { ...stock, bones: 0, droppings: 0 },
    cages: [{ id: 'cage-1', feeder: capacity, bottle: capacity, droppings: 0, basket: 0, eggs: [], laying: 0, items: [], birds: [starter('bird-1', 'Pip', 'male', 'lovebird-green'), starter('bird-2', 'Mango', 'female', 'lovebird-lutino')] }],
    graceDays: 0,
    lastHelpDay: null,
    fox: { comesOn: firstVisit(seed >>> 0), visit: null },
    dogs: [],
    bowl: 0,
    pup: 0,
    incubator: null,
    raised: [],
    seed: seed >>> 0,
    nextId: 3,
    birdsRaised: 0,
    lastMateGiftDay: null,
    quiz: { lastPaidDay: null, right: [], wrong: [] },
    guide: null,
    gift: { last: null, next: 0 },
    goals: freshGoals(),
    album: ['lovebird-green', 'lovebird-lutino'],
    over: false,
  }
}
