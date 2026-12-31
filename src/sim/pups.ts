import { CONFIG } from './config'
import { isGrownDog, newPup } from './dog'
import type { Dog, GameState, SimEvent } from './types'

/** The two bought ones, when both are here. A dog that was born here is their child, and has no pups. */
export function parentsOf(s: GameState): { mother: Dog; father: Dog } | null {
  const mother = s.dogs.find((d) => !d.born && d.sex === 'female')
  const father = s.dogs.find((d) => !d.born && d.sex === 'male')
  return mother && father ? { mother, father } : null
}
/** Why no pup is on its way, or null when one is. */
export function loveBlock(s: GameState): 'needsPair' | 'full' | 'hungry' | null {
  const pair = parentsOf(s)
  if (!pair) return 'needsPair'
  if (s.dogs.length >= CONFIG.dog.most) return 'full'
  return Math.min(pair.mother.food, pair.father.food) < CONFIG.dog.happyAt ? 'hungry' : null
}
/** A pup needs food to grow. When it is hungry it waits, also while the player is away. */
export const pupWaits = (d: Dog) => !isGrownDog(d) && d.food <= CONFIG.dog.guardsAt
/** Growing goes on while the player is away; a pup is born only while someone is playing. */
export function stepPups(s: GameState, dt: number, playing: boolean): SimEvent[] {
  const events: SimEvent[] = []
  for (const d of s.dogs) {
    if (isGrownDog(d) || pupWaits(d)) continue
    d.ageDays += dt
    if (isGrownDog(d)) events.push({ type: 'dogGrown', dogId: d.id, name: d.name })
  }
  const block = loveBlock(s)
  // Hungry parents carry on where they were.
  if (block && block !== 'hungry') s.pup = 0
  if (block || !playing) return events
  s.pup += dt / CONFIG.dog.waitDays
  if (s.pup < 1 - 1e-6) return events
  s.pup = 0
  const { id, name } = newPup(s)
  return [...events, { type: 'pupBorn', dogId: id, name }]
}
