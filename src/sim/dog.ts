import type { ActionResult } from './actions'
import { CONFIG } from './config'
import { cleanName } from './names'
import { pick } from './random'
import type { Dog, GameState, SimEvent } from './types'
import { missing, plural } from './words'

const no = (message: string): ActionResult => ({ ok: false, message })
const OVER = 'The game is over.'
/** How much food falls in a day without bones. One bone makes up for one day of a grown dog. */
const FALL = 100 / CONFIG.dog.starveDays

export const DOG_NAMES = {
  male: ['Buddy', 'Max', 'Rocky', 'Charlie', 'Milo', 'Toby', 'Duke', 'Bruno', 'Leo', 'Oscar', 'Teddy', 'Rex'],
  female: ['Bella', 'Luna', 'Daisy', 'Molly', 'Lucy', 'Ruby', 'Rosie', 'Nala', 'Stella', 'Lola', 'Sadie', 'Zoe'],
} as const
/** Names of that sex that no animal here has. There are more of them than dogs and birds with such names could take, unless a child gives them all away; then a number is added. */
export function freeDogNames(sex: Dog['sex'], taken: string[]): string[] {
  const used = new Set(taken.map((n) => n.toLowerCase()))
  for (let round = 1; ; round++) {
    const free = DOG_NAMES[sex].map((n) => (round === 1 ? n : `${n} ${round}`)).filter((n) => !used.has(n.toLowerCase()))
    if (free.length) return free
  }
}
const namesOf = (s: GameState) => [...s.cages.flatMap((c) => c.birds), ...s.dogs].map((x) => x.name)

export const isGrownDog = (d: Dog) => !d.born || d.ageDays >= CONFIG.dog.growDays
export const dogGuards = (s: GameState) => s.dogs.some((d) => isGrownDog(d) && d.food >= CONFIG.dog.guardsAt)
/** Bones that the bowl holds. */
export const bowlSize = (s: Pick<GameState, 'dogs'>) => (s.dogs.length > 1 ? CONFIG.dog.familyBowl : CONFIG.dog.bowl)

/** Which dogs the shop has: of the two that are bought, those not here. */
export function dogOffer(s: GameState): { sexes: Dog['sex'][]; coins: number; reason: string } {
  const { coins } = CONFIG.dog
  const sexes = (['male', 'female'] as const).filter((sex) => !s.dogs.some((d) => !d.born && d.sex === sex))
  return { sexes, coins, reason: s.over ? OVER : missing(s.coins, coins) }
}
export function buyDog(s: GameState, sex: Dog['sex']): ActionResult {
  const { sexes, coins, reason } = dogOffer(s)
  if (!s.over && !sexes.includes(sex)) return no(`You already have a ${sex} dog.`)
  if (reason) return no(reason)
  // With one that was born here there is no room for a pup.
  const mate = s.dogs.some((d) => d.born) ? null : s.dogs[0]
  s.coins -= coins
  // The first one brings a full bowl.
  if (!s.dogs.length) s.bowl = Math.max(s.bowl, CONFIG.dog.bowl)
  const [name] = freeDogNames(sex, namesOf(s))
  s.dogs.push({ id: `dog-${s.nextId++}`, name, sex, born: false, ageDays: CONFIG.dog.growDays, food: 100, kept: false })
  const she = sex === 'male' ? 'He' : 'She'
  return { ok: true, message: `${name} is your dog now! ${mate ? `${she} and ${mate.name} can have a pup.` : `${she} will guard your birds.`}` }
}
/** One that is born here. */
export function newPup(s: GameState): Dog {
  const sex = pick(s, ['male', 'female'] as const)
  const pup: Dog = { id: `dog-${s.nextId++}`, name: pick(s, freeDogNames(sex, namesOf(s))), sex, born: true, ageDays: 0, food: 100, kept: false }
  s.dogs.push(pup)
  return pup
}

export function fillBowl(s: GameState): ActionResult {
  if (s.over) return no(OVER)
  if (!s.dogs.length) return no('You have no dog.')
  const room = Math.floor(bowlSize(s) - s.bowl + 1e-6)
  if (room < 1) return no('The bowl is full enough.')
  if (s.stock.bones < 1) return no('You have no bones. Buy more at the shop.')
  const added = Math.min(room, s.stock.bones)
  s.bowl = Math.min(bowlSize(s), s.bowl + added)
  s.stock.bones -= added
  return { ok: true, message: `Added ${plural(added, 'bone')}.` }
}

const GONE = 'That dog is no longer here.'
const find = (s: GameState, id: string) => s.dogs.find((d) => d.id === id)
export function canSellDog(s: GameState, id: string): { ok: boolean; reason: string; coins: number } {
  const d = find(s, id)
  const reason = !d ? GONE : s.over ? OVER : !isGrownDog(d) ? `${d.name} is still growing.` : ''
  return { ok: !reason, reason, coins: d && !reason ? (d.born ? CONFIG.dog.bornSells : CONFIG.dog.sells) : 0 }
}
export function sellDog(s: GameState, id: string): ActionResult {
  const sale = canSellDog(s, id)
  if (!sale.ok) return no(sale.reason)
  const d = find(s, id)!
  s.dogs = s.dogs.filter((x) => x !== d)
  s.coins += sale.coins
  // Half of the price comes back for a bought one, so only a dog that grew up here earns.
  if (d.born) s.coinsEarned += sale.coins
  const over = s.bowl - bowlSize(s)
  if (over > 0) {
    s.stock.bones += Math.ceil(over - 1e-6)
    s.bowl -= over
  }
  return { ok: true, message: `${d.name} has a new home. You got ${plural(sale.coins, 'coin')}.` }
}
export function keepDog(s: GameState, id: string): ActionResult {
  const d = find(s, id)
  if (!d) return no(GONE)
  d.kept = true
  return { ok: true, message: `${d.name} stays with you.` }
}
export function renameDog(s: GameState, id: string, text: string): ActionResult {
  const d = find(s, id)
  if (!d) return no(GONE)
  const name = cleanName(text)
  const reason = name ? nameTaken(s, name, id) : 'Type a name first.'
  if (reason) return no(reason)
  const before = d.name
  d.name = name
  return { ok: true, message: before === name ? `${name} keeps the same name.` : `${before} is now called ${name}.` }
}
/** Why no other animal may have this name, or nothing. */
export function nameTaken(s: GameState, name: string, id: string): string {
  const is = (x: { id: string; name: string }) => x.id !== id && x.name.toLowerCase() === name.toLowerCase()
  const bird = s.cages.flatMap((c) => c.birds).find(is)
  const dog = s.dogs.find(is)
  return bird ? `You already have a bird called ${bird.name}.` : dog ? `You already have a dog called ${dog.name}.` : ''
}

/** They eat from one bowl. A dog without food is hungry and waits; it is never hurt. */
export function stepDogs(s: GameState, dt: number, playing: boolean): SimEvent[] {
  const { guardsAt, awayFloor, pupEats } = CONFIG.dog
  const events: SimEvent[] = []
  for (const d of s.dogs) {
    const before = d.food
    const eats = isGrownDog(d) ? 1 : pupEats
    const wanted = Math.min(100 - before + FALL * dt, CONFIG.needs.regain * dt)
    const eaten = Math.min((wanted / FALL) * eats, s.bowl)
    s.bowl = Math.max(0, s.bowl - eaten)
    const after = before + (eaten / eats) * FALL - FALL * dt
    const floor = playing ? 0 : awayFloor
    d.food = after >= before ? Math.min(100, after) : before <= floor ? before : Math.max(floor, after)
    if (before >= guardsAt && d.food < guardsAt) events.push({ type: 'dogHungry', name: d.name })
  }
  return events
}
