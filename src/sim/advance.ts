import { stepAlbum } from './album'
import { stepBreeding } from './breeding'
import { CONFIG } from './config'
import { stepDogs } from './dog'
import { stepFox } from './fox'
import { catchSickness, checkDue, stepHealth } from './health'
import { tidyGoals } from './goals'
import { stepIncubator } from './incubator'
import { joyLoss } from './items'
import { stepPups } from './pups'
import type { Bird, Cage, GameState, SimEvent } from './types'

const STEP = 1 / 600

/** What differs while the player is away: needs are slower and stop at a floor, health stands still, and a basket catches what the floor may not hold. */
export interface Limits {
  /** How fast needs fall, compared with everything else. */
  needPace: number
  needFloor: number
  happinessFloor: number
  maxDroppings: number
  basket: boolean
  healthMoves: boolean
}
const PLAYING: Limits = { needPace: 1, needFloor: 0, happinessFloor: 0, maxDroppings: CONFIG.cage.maxDroppings, basket: false, healthMoves: true }

/** Lowers a value to its floor, leaving it alone if it is already below. */
const fall = (value: number, by: number, floor: number) => (value <= floor ? value : Math.max(floor, value - by))

/** The bird gets hungry and eats what it can. */
function useSupply(bird: Bird, need: 'hunger' | 'thirst', cage: Cage, from: 'feeder' | 'bottle', dt: number, floor: number) {
  const appetite = bird.grown ? 1 : CONFIG.breeding.chickAppetite
  const wanted = Math.min(100 - bird[need] + CONFIG.needs.fall * dt, CONFIG.needs.regain * dt)
  const eaten = Math.min((wanted / 100) * appetite, cage[from])
  cage[from] = Math.max(0, cage[from] - eaten)
  const change = (eaten * 100) / appetite - CONFIG.needs.fall * dt
  bird[need] = change >= 0 ? Math.min(100, bird[need] + change) : fall(bird[need], -change, floor)
}

export function advance(s: GameState, days: number, limits: Limits = PLAYING): SimEvent[] {
  const events: SimEvent[] = []
  if (!(days > 0)) return events
  let left = days
  while (left > 1e-9 && !s.over) {
    const dt = Math.min(STEP, left)
    left -= dt
    const needTime = dt * limits.needPace
    const before = s.day
    s.day += dt
    const check = limits.healthMoves && checkDue(before, s.day)
    const safe = s.graceDays > 0
    if (limits.healthMoves) s.graceDays = Math.max(0, s.graceDays - dt)
    for (const cage of s.cages) {
      const sadder = CONFIG.needs.happinessFall * joyLoss(cage) * needTime
      for (const bird of cage.birds) {
        bird.ageDays += dt
        useSupply(bird, 'hunger', cage, 'feeder', needTime, limits.needFloor)
        useSupply(bird, 'thirst', cage, 'bottle', needTime, limits.needFloor)
        bird.happiness = fall(bird.happiness, sadder, limits.happinessFloor)
        if (bird.grown) bird.droppingProgress += dt
        if (bird.droppingProgress >= 1) {
          bird.droppingProgress -= 1
          if (cage.droppings < limits.maxDroppings) cage.droppings++
          else if (limits.basket) cage.basket++
        }
        if (limits.healthMoves) events.push(...stepHealth(bird, cage, dt, safe))
      }
      if (cage.birds.some((b) => b.health <= 0)) {
        for (const b of cage.birds) if (b.health <= 0) events.push({ type: 'died', birdId: b.id, name: b.name })
        cage.birds = cage.birds.filter((b) => b.health > 0)
      }
      if (check && !safe) events.push(...catchSickness(s, cage))
      events.push(...stepBreeding(s, cage, dt, limits.healthMoves))
    }
    events.push(...stepIncubator(s, dt))
    events.push(...stepAlbum(s))
    events.push(...stepDogs(s, needTime, limits.healthMoves))
    events.push(...stepPups(s, dt, limits.healthMoves))
    if (limits.healthMoves && s.cages.some((c) => c.birds.length)) events.push(...stepFox(s, before))
    if (s.cages.every((c) => c.birds.length === 0)) {
      s.over = true
      events.push({ type: 'gameOver' })
    }
  }
  tidyGoals(s)
  return events
}
