import type { ActionResult } from './actions'
import { BREEDS, breedOf, type HomeKind } from './breeds'
import { room } from './breeding'
import { CONFIG } from './config'
import { isSick } from './health'
import type { Bird, Cage, GameState } from './types'
import { and, capital, missing } from './words'

const no = (message: string): ActionResult => ({ ok: false, message })
/** Its place along the wall, from 1. */
export const cageNumber = (cageId: string) => Number(cageId.split('-')[1])
export const homeKind = (cageId: string): HomeKind => (cageId.startsWith('aviary-') ? 'aviary' : 'cage')
/** "cage 2" or "aviary 4". */
export const homeName = (cageId: string) => `${homeKind(cageId)} ${cageNumber(cageId)}`
/** "cage 2", "cages 2 and 4", "cage 1 and aviary 3". */
export function homeNames(ids: string[]): string {
  const sorted = [...ids].sort((a, b) => cageNumber(a) - cageNumber(b))
  const kinds = new Set(sorted.map(homeKind))
  if (sorted.length < 2 || kinds.size > 1) return and(sorted.map(homeName))
  return `${kinds.has('aviary') ? 'aviaries' : 'cages'} ${and(sorted.map((id) => String(cageNumber(id))))}`
}

/** The next cage or aviary to buy, or null when every place is taken. Only cages make the next cage dearer. */
export function cageOffer(s: GameState, kind: HomeKind = 'cage'): { number: number; coins: number } | null {
  const taken = s.cages.map((c) => cageNumber(c.id))
  const number = Array.from({ length: CONFIG.cage.most }, (_, i) => i + 1).find((n) => !taken.includes(n))
  const { cages, aviary } = CONFIG.prices
  const owned = s.cages.filter((c) => homeKind(c.id) === 'cage').length
  return number ? { number, coins: kind === 'aviary' ? aviary : cages[owned - 1] } : null
}
export function buyCage(s: GameState, kind: HomeKind = 'cage'): ActionResult {
  if (s.over) return no('The game is over.')
  const offer = cageOffer(s, kind)
  if (!offer) return no('There is no free place. Sell an empty one first.')
  const short = missing(s.coins, offer.coins)
  if (short) return no(short)
  const { capacity } = CONFIG.cage
  s.coins -= offer.coins
  s.cages.push({ id: `${kind}-${offer.number}`, birds: [], eggs: [], feeder: capacity, bottle: capacity, droppings: 0, basket: 0, laying: 0, items: [] })
  s.cages.sort((a, b) => cageNumber(a.id) - cageNumber(b.id))
  return { ok: true, message: `${capital(kind)} ${offer.number} is ready.` }
}

/** The empty cage waiting for the chicks in the incubator. */
export const keptCage = (s: GameState) => s.incubator?.eggs?.cageId ?? null

/** Why the last grown bird of a cage cannot leave it, or nothing. */
export function caresFor(bird: Bird, cage: Cage): string {
  const chicks = cage.birds.filter((b) => !b.grown)
  if (cage.birds.some((b) => b.grown && b !== bird) || !(chicks.length || cage.eggs.length)) return ''
  return `${bird.name} has to look after ${cage.eggs.length ? 'the eggs' : chicks.map((b) => b.name).join(' and ')}.`
}

function whyNot(s: GameState, bird: Bird, from: Cage, to: Cage | undefined): string {
  if (s.over) return 'The game is over.'
  if (!to) return 'That is not here.'
  if (to === from) return `${bird.name} already lives here.`
  if (!bird.grown) return `${bird.name} is still growing.`
  if (isSick(bird)) return `${bird.name} is sick. Give medicine first.`
  const duty = caresFor(bird, from)
  if (duty) return duty
  const { many, home } = BREEDS[bird.breed]
  if (home !== homeKind(to.id)) return home === 'aviary' ? `${capital(many)} need an aviary.` : `${capital(many)} live in a cage.`
  if (keptCage(s) === to.id) return `That ${home} waits for the chicks in the incubator.`
  const breed = breedOf(to)
  if (breed && breed !== bird.breed) return `Only ${BREEDS[breed].many} live there.`
  return room(to) < 1 ? `That ${home} is full.` : ''
}
const homeOf = (s: GameState, birdId: string) => s.cages.find((c) => c.birds.some((b) => b.id === birdId))

/** Every other cage. An empty reason means the bird can go there. */
export function moveTargets(s: GameState, birdId: string): { cageId: string; number: number; reason: string }[] {
  const from = homeOf(s, birdId)
  const bird = from?.birds.find((b) => b.id === birdId)
  if (!from || !bird) return []
  return s.cages.filter((c) => c !== from).map((c) => ({ cageId: c.id, number: cageNumber(c.id), reason: whyNot(s, bird, from, c) }))
}
export function moveBird(s: GameState, birdId: string, cageId: string): ActionResult {
  const from = homeOf(s, birdId)
  const bird = from?.birds.find((b) => b.id === birdId)
  if (!from || !bird) return no('That bird is no longer here.')
  const to = s.cages.find((c) => c.id === cageId)
  const reason = whyNot(s, bird, from, to)
  if (reason || !to) return no(reason)
  from.birds = from.birds.filter((b) => b !== bird)
  // A new pair, or none, starts from the beginning.
  if (bird.place === 'parent') from.laying = 0
  const parents = to.birds.filter((b) => b.place === 'parent')
  bird.place = !parents.length || (parents.length === 1 && parents[0].sex !== bird.sex) ? 'parent' : 'young'
  to.birds.push(bird)
  return { ok: true, message: `${bird.name} has moved to ${homeName(cageId)}.` }
}
