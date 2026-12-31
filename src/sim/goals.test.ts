import { expect, test } from 'vitest'
import { QUESTIONS } from '../book/book'
import { collectDroppings, play, refill, sellDroppings } from './actions'
import { advance } from './advance'
import { ALL_LOOKS } from './album'
import { applyAway } from './away'
import { foxArrived, hitFox } from './fox'
import { did, GOAL_IDS, GOALS, goalsReady, swapGoal, takeGoal, tidyGoals, type Deed } from './goals'
import { buyItem } from './items'
import { renameBird } from './names'
import { newGame } from './newGame'
import { answerQuestion } from './quiz'
import { sellBird } from './trade'
import { BREED_IDS, ITEM_IDS, type GameState, type GoalId } from './types'

/** A game with these goals now. */
const asking = (...ids: GoalId[]) => {
  const s = newGame('girl')
  s.coins = 5000
  s.goals = { rest: {}, now: ids.map((id) => ({ id, count: 0 })), later: GOAL_IDS.filter((id) => !ids.includes(id)) }
  return s
}
const counts = (s: GameState) => s.goals.now.map((g) => g.count)
const ids = (s: GameState) => s.goals.now.map((g) => g.id)
const young = (s: GameState, n: number, change = {}) => {
  for (let i = 0; i < n; i++) s.cages[0].birds.push({ ...s.cages[0].birds[i % 2], id: `bird-${50 + i}`, name: `Y${i}`, original: false, place: 'young', ...change })
}

test('the goals are those of the design', () => {
  expect(GOAL_IDS.map((id) => [GOALS[id].what, GOALS[id].need, GOALS[id].coins])).toEqual([
    ['feed', 5, 50], ['pet', 5, 50], ['clean', 3, 50], ['sellDroppings', 10, 50], ['play', 5, 50], ['rename', 1, 50], ['raise', 2, 100], ['quiz', 3, 50],
    ['sellBird', 1, 100], ['upgrade', 1, 100], ['collect', 30, 150], ['raise', 3, 150], ['sticker', 1, 150], ['fox', 1, 150], ['species', 1, 300],
  ])
  expect(GOAL_IDS.filter((id) => GOALS[id].slow)).toEqual(['sticker1', 'fox1', 'species1'])
})

// --- What counts
test('feeding counts when food was added', () => {
  const s = asking('feed5')
  expect(refill(s, 'cage-1', 'food').ok).toBe(false)
  expect(counts(s)).toEqual([0])
  s.cages[0].feeder = s.cages[0].bottle = 1
  refill(s, 'cage-1', 'water')
  expect(counts(s)).toEqual([0])
  refill(s, 'cage-1', 'food')
  expect(counts(s)).toEqual([1])
})
test('playing counts when the birds liked it', () => {
  const s = asking('play5')
  play(s, 'cage-1')
  expect(counts(s)).toEqual([0])
  s.cages[0].birds[0].happiness = 50
  play(s, 'cage-1')
  expect(counts(s)).toEqual([1])
})
test('cleaning counts once, and its droppings one by one', () => {
  const s = asking('clean3', 'collect30', 'sellDroppings10')
  collectDroppings(s, 'cage-1')
  expect(counts(s)).toEqual([0, 0, 0])
  Object.assign(s.cages[0], { droppings: 3, basket: 4 })
  collectDroppings(s, 'cage-1')
  expect(counts(s)).toEqual([1, 7, 0])
  sellDroppings(s)
  sellDroppings(s)
  expect(counts(s)).toEqual([1, 7, 7])
})
test('a new name counts, the same name does not', () => {
  const s = asking('rename1')
  renameBird(s, 'bird-1', 'Pip')
  renameBird(s, 'bird-1', 'Mango')
  expect(counts(s)).toEqual([0])
  renameBird(s, 'bird-1', 'Kiwi')
  expect(counts(s)).toEqual([1])
})
test('right answers count, wrong ones do not', () => {
  const s = asking('quiz3')
  answerQuestion(s, QUESTIONS[0], 1)
  expect(counts(s)).toEqual([0])
  answerQuestion(s, QUESTIONS[0], 0)
  answerQuestion(s, QUESTIONS[1], 0)
  expect(counts(s)).toEqual([2])
})
test('selling a bird and buying an upgrade count', () => {
  const s = asking('sellBird1', 'upgrade1')
  sellBird(s, 'bird-1')
  expect(counts(s)).toEqual([0, 0])
  young(s, 1)
  sellBird(s, 'bird-50')
  buyItem(s, 'cage-1', 'swing')
  buyItem(s, 'cage-1', 'swing')
  expect(counts(s)).toEqual([1, 1])
})
test('raising counts when a young bird grows up, also while away, and a new kind only once', () => {
  const s = asking('raise3', 'species1')
  young(s, 2, { grown: false, ageDays: 0 })
  applyAway(s, 24 * 3_600_000)
  expect(counts(s)).toEqual([2, 1])
  const again = asking('species1')
  again.raised = ['lovebird']
  young(again, 1, { grown: false, ageDays: 50 })
  advance(again, 0.01)
  expect(counts(again)).toEqual([0])
})
const fox = (s: GameState) => {
  s.day = s.fox.comesOn = 10
  advance(s, 0.001)
  foxArrived(s)
  expect(s.fox.visit).not.toBeNull()
  return s
}
test('a fox that leaves without a bird counts: by ball, by dog, or by itself', () => {
  const ball = fox(asking('fox1'))
  for (let i = 0; i < 3; i++) hitFox(ball)
  expect(counts(ball)).toEqual([1])
  const dog = fox(asking('fox1'))
  dog.dogs = [{ id: 'dog-90', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 100, kept: false }]
  advance(dog, 0.3)
  expect(counts(dog)).toEqual([1])
  const alone = asking('fox1')
  alone.cages[0].birds.pop()
  advance(fox(alone), 0.9)
  expect(alone.fox.visit).toBeNull()
  expect(counts(alone)).toEqual([1])
})
test('a fox that takes a bird, or stays away because nobody is there, does not count', () => {
  const taken = fox(asking('fox1'))
  young(taken, 2)
  advance(taken, 0.9)
  expect(taken.cages[0].birds).toHaveLength(3)
  expect(counts(taken)).toEqual([0])
  const away = fox(asking('fox1'))
  applyAway(away, 1000)
  expect(away.fox.visit).toBeNull()
  expect(counts(away)).toEqual([0])
})

// --- Taking and swapping
const finish = (s: GameState, id: GoalId) => did(s, GOALS[id].what as Deed, GOALS[id].need)
test('a finished goal waits, counts no further, and pays once', () => {
  const s = newGame('girl')
  const { coins } = s
  did(s, 'feed', 4)
  expect(goalsReady(s)).toBe(0)
  expect(takeGoal(s, 'feed5')).toMatchObject({ ok: false })
  did(s, 'feed', 4)
  expect(counts(s)).toEqual([5, 0, 0])
  expect(goalsReady(s)).toBe(1)
  expect(takeGoal(s, 'feed5')).toEqual({ ok: true, message: 'Well done! 50 coins for you.' })
  expect(s.coins).toBe(coins + 50)
  expect(s.coinsEarned).toBe(50)
  expect(s.goals.now).toEqual([{ id: 'sellDroppings10', count: 0 }, { id: 'pet5', count: 0 }, { id: 'clean3', count: 0 }])
  expect(s.goals.later.at(-1)).toBe('feed5')
  expect(takeGoal(s, 'feed5').ok).toBe(false)
  expect(s.coins).toBe(coins + 50)
})
test('another one comes in its place, and the first goes to the end, without pay', () => {
  const s = newGame('girl')
  did(s, 'pet', 2)
  const { coins } = s
  expect(swapGoal(s, 'pet5').ok).toBe(true)
  expect(ids(s)).toEqual(['feed5', 'sellDroppings10', 'clean3'])
  expect(s.goals.later.at(-1)).toBe('pet5')
  expect(s.coins).toBe(coins)
  expect(swapGoal(s, 'pet5').ok).toBe(false)
})
test('a finished goal is not swapped away by accident', () => {
  const s = newGame('girl')
  finish(s, 'feed5')
  expect(swapGoal(s, 'feed5').ok).toBe(false)
  expect(goalsReady(s)).toBe(1)
})
test('never two slow ones at a time', () => {
  const s = asking('sticker1', 'feed5', 'pet5')
  s.goals.later = ['fox1', 'species1', 'clean3', ...s.goals.later.filter((x) => !['fox1', 'species1', 'clean3'].includes(x))]
  swapGoal(s, 'feed5')
  expect(ids(s)).toEqual(['sticker1', 'clean3', 'pet5'])
  swapGoal(s, 'sticker1')
  expect(ids(s)).toEqual(['fox1', 'clean3', 'pet5'])
})
const everything = (s: GameState) => {
  s.album = [...ALL_LOOKS]
  s.raised = [...BREED_IDS]
  for (const c of s.cages) c.items = [...ITEM_IDS]
}
test('what can no longer be done is passed over', () => {
  const s = asking('raise3', 'feed5', 'pet5')
  everything(s)
  s.goals.later = ['sticker1', 'upgrade1', 'species1', 'quiz3', ...s.goals.later.filter((x) => !['sticker1', 'upgrade1', 'species1', 'quiz3'].includes(x))]
  swapGoal(s, 'raise3')
  expect(ids(s)).toEqual(['quiz3', 'feed5', 'pet5'])
  expect(s.goals.later).toHaveLength(12)
})
test('a goal that became impossible is replaced, a finished one stays to be taken', () => {
  const s = asking('upgrade1', 'species1', 'feed5')
  everything(s)
  finish(s, 'species1')
  advance(s, 0.001)
  expect(ids(s)).toEqual(['pet5', 'species1', 'feed5'])
  expect(takeGoal(s, 'species1').ok).toBe(true)
  expect(ids(s)).not.toContain('species1')
})
test('the last upgrade of all counts, and can be taken', () => {
  const s = asking('upgrade1', 'pet5', 'feed5')
  s.cages[0].items = ITEM_IDS.filter((id) => id !== 'swing')
  expect(buyItem(s, 'cage-1', 'swing').ok).toBe(true)
  advance(s, 0.001)
  expect(goalsReady(s)).toBe(1)
})
test('they go round for ever, always three, and each is there exactly once', () => {
  const s = newGame('girl')
  const seen: GoalId[] = []
  for (let i = 0; i < 100; i++) {
    s.day++
    const { id } = s.goals.now[i % 3]
    seen.push(id)
    finish(s, id)
    expect(takeGoal(s, id).ok).toBe(true)
    expect(ids(s)).toHaveLength(3)
    expect([...ids(s), ...s.goals.later].sort()).toEqual([...GOAL_IDS].sort())
    expect(s.goals.now.filter((g) => GOALS[g.id].slow).length).toBeLessThan(2)
    expect(s.goals.now.find((g) => g.count > 0)).toBeUndefined()
    if (i === 60) everything(s), tidyGoals(s)
  }
  expect(new Set(seen.slice(0, 40)).size).toBe(15)
})
test('nothing when the game is over', () => {
  const s = newGame('girl')
  finish(s, 'feed5')
  s.over = true
  expect(takeGoal(s, 'feed5').ok).toBe(false)
  expect(swapGoal(s, 'pet5').ok).toBe(false)
})

// --- Quick goals must not be a well of coins
test('a goal that was paid rests for 5 game days, one that was swapped does not', () => {
  const s = newGame('girl')
  finish(s, 'pet5')
  takeGoal(s, 'pet5')
  swapGoal(s, 'feed5')
  const seen = new Set<GoalId>()
  for (let i = 0; i < 40; i++) {
    for (const id of ids(s)) seen.add(id)
    swapGoal(s, ids(s)[i % 3])
  }
  expect(seen.has('pet5')).toBe(false)
  expect(seen.has('feed5')).toBe(true)
  s.day = 5
  for (let i = 0; i < 40; i++) {
    for (const id of ids(s)) seen.add(id)
    swapGoal(s, ids(s)[i % 3])
  }
  expect(seen.has('pet5')).toBe(true)
})
test('swapping to the quick ones again and again earns no more than one round of them', () => {
  const s = newGame('girl')
  s.coins = 500
  for (let i = 0; i < 300; i++) {
    const { id } = s.goals.now[i % 3]
    if (['pet5', 'rename1', 'quiz3', 'upgrade1'].includes(id)) finish(s, id), takeGoal(s, id)
    else swapGoal(s, id)
  }
  expect(s.coins).toBe(500 + 50 + 50 + 50 + 100)
  expect(ids(s)).toHaveLength(3)
})
test('when all others rest, the one that rested longest comes', () => {
  const s = newGame('girl')
  for (let i = 0; i < 60; i++) {
    const id = ids(s)[0]
    finish(s, id)
    expect(takeGoal(s, id).ok).toBe(true)
    expect(ids(s)).toHaveLength(3)
    expect(ids(s)[0]).not.toBe(id)
  }
})
