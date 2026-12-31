import type { ActionResult } from './actions'
import { ALL_LOOKS } from './album'
import { CONFIG } from './config'
import { BREED_IDS, ITEM_IDS, type GameState, type GoalId } from './types'
import { plural } from './words'

/** What can be counted for a goal. */
export type Deed = 'feed' | 'pet' | 'clean' | 'sellDroppings' | 'play' | 'rename' | 'raise' | 'quiz' | 'sellBird' | 'upgrade' | 'collect' | 'sticker' | 'fox' | 'species'
export interface Goal {
  what: Deed
  need: number
  coins: number
  /** These can take long, so only one of them is asked at a time. */
  slow: boolean
  text: string
}
const goal = (what: Deed, need: number, coins: number, text: string, slow = false): Goal => ({ what, need, coins, slow, text })
/** In the order they come. */
export const GOALS: Record<GoalId, Goal> = {
  feed5: goal('feed', 5, 50, 'Fill a feeder 5 times'),
  pet5: goal('pet', 5, 50, 'Pet a bird 5 times. Open a cage and touch a bird'),
  clean3: goal('clean', 3, 50, 'Clean 3 times'),
  sellDroppings10: goal('sellDroppings', 10, 50, 'Sell 10 droppings'),
  play5: goal('play', 5, 50, 'Play with your birds 5 times'),
  rename1: goal('rename', 1, 50, 'Give a bird a new name'),
  raise2: goal('raise', 2, 100, 'Raise 2 young birds'),
  quiz3: goal('quiz', 3, 50, 'Answer 3 quiz questions right'),
  sellBird1: goal('sellBird', 1, 100, 'Sell a grown bird'),
  upgrade1: goal('upgrade', 1, 100, 'Buy an upgrade'),
  collect30: goal('collect', 30, 150, 'Collect 30 droppings'),
  raise3: goal('raise', 3, 150, 'Raise 3 young birds'),
  sticker1: goal('sticker', 1, 150, 'Get a new sticker', true),
  fox1: goal('fox', 1, 150, 'Keep your birds safe from a fox', true),
  species1: goal('species', 1, 300, 'Raise a new kind of bird', true),
}
export const GOAL_IDS = Object.keys(GOALS) as GoalId[]
/** How many are asked at a time. */
export const AT_ONCE = 3
export const freshGoals = (): GameState['goals'] => ({ now: GOAL_IDS.slice(0, AT_ONCE).map((id) => ({ id, count: 0 })), later: GOAL_IDS.slice(AT_ONCE), rest: {} })

/** Counts something the player did, for each goal that asks for it. */
export function did(s: GameState, what: Deed, n = 1) {
  for (const g of s.goals.now) if (GOALS[g.id].what === what) g.count = Math.min(GOALS[g.id].need, g.count + n)
}
const finished = (g: { id: GoalId; count: number }) => g.count >= GOALS[g.id].need
export const goalsReady = (s: GameState) => s.goals.now.filter(finished).length

/** Some goals have an end: every color found, every species raised, every upgrade bought. */
const possible = (s: GameState, id: GoalId) =>
  id === 'sticker1' ? s.album.length < ALL_LOOKS.length : id === 'species1' ? s.raised.length < BREED_IDS.length : id === 'upgrade1' ? s.cages.some((c) => c.items.length < ITEM_IDS.length) : true

/** Puts the next goal in place of one, which goes to the end of the line. */
function change(s: GameState, id: GoalId) {
  const { now, later, rest } = s.goals
  const others = now.filter((g) => g.id !== id)
  const could = later.filter((x) => possible(s, x) && !(GOALS[x].slow && others.some((g) => GOALS[g.id].slow)))
  const until = (x: GoalId) => rest[x] ?? 0
  // When every other one rests, the one that has rested longest comes.
  const next = could.find((x) => until(x) <= s.day) ?? could.sort((a, b) => until(a) - until(b))[0]
  if (!next) return
  s.goals = { rest, now: now.map((g) => (g.id === id ? { id: next, count: 0 } : g)), later: [...later.filter((x) => x !== next), id] }
}
/** A goal that can no longer be done makes room for another. A finished one stays until it is taken. */
export function tidyGoals(s: GameState) {
  for (const g of s.goals.now) if (!finished(g) && !possible(s, g.id)) change(s, g.id)
}

const no = (message: string): ActionResult => ({ ok: false, message })
export function takeGoal(s: GameState, id: GoalId): ActionResult {
  if (s.over) return no('The game is over.')
  const g = s.goals.now.find((x) => x.id === id)
  if (!g) return no('That goal is no longer here.')
  if (!finished(g)) return no('This goal is not finished yet.')
  const { coins } = GOALS[id]
  s.coins += coins
  s.coinsEarned += coins
  s.goals.rest[id] = s.day + CONFIG.goals.restDays
  change(s, id)
  return { ok: true, message: `Well done! ${plural(coins, 'coin')} for you.` }
}
export function swapGoal(s: GameState, id: GoalId): ActionResult {
  if (s.over) return no('The game is over.')
  const g = s.goals.now.find((x) => x.id === id)
  if (!g) return no('That goal is no longer here.')
  if (finished(g)) return no('This goal is finished. Take your coins first!')
  change(s, id)
  return { ok: true, message: 'Here is another goal.' }
}
