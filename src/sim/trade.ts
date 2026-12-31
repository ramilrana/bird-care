import type { ActionResult } from './actions'
import { birdPrice, commonLook, eggPrice } from './breeds'
import { newBird } from './breeding'
import { caresFor } from './cages'
import { CONFIG } from './config'
import { did } from './goals'
import { isSick } from './health'
import type { Bird, Cage, GameState } from './types'
import { missing, plural } from './words'

export interface Sale {
  ok: boolean
  /** Why it cannot be sold, or empty. */
  reason: string
  coins: number
}
const no = (message: string): ActionResult => ({ ok: false, message })
const OVER = 'The game is over.'

function find(s: GameState, birdId: string): { bird: Bird; cage: Cage } | null {
  for (const cage of s.cages) {
    const bird = cage.birds.find((b) => b.id === birdId)
    if (bird) return { bird, cage }
  }
  return null
}
const birdCount = (s: GameState) => s.cages.reduce((n, c) => n + c.birds.length, 0)
const earn = (s: GameState, coins: number) => {
  s.coins += coins
  s.coinsEarned += coins
}

export function canSell(s: GameState, birdId: string): Sale {
  const found = find(s, birdId)
  const bird = found?.bird
  const reason = !bird
    ? 'That bird is no longer here.'
    : s.over
      ? OVER
      : bird.original
        ? `${bird.name} is one of your first birds and stays with you.`
        : bird.gifted
          ? `${bird.name} was a gift from your neighbor.`
          : !bird.grown
            ? `${bird.name} is still growing.`
            : birdCount(s) === 1
              ? `${bird.name} is your only bird.`
              : isSick(bird)
                ? `${bird.name} is sick. Give medicine first.`
                : caresFor(bird, found!.cage)
  return { ok: !reason, reason, coins: bird && !reason ? birdPrice(bird) : 0 }
}

export function sellBird(s: GameState, birdId: string): ActionResult {
  const sale = canSell(s, birdId)
  if (!sale.ok) return no(sale.reason)
  const { bird, cage } = find(s, birdId)!
  cage.birds = cage.birds.filter((b) => b !== bird)
  earn(s, sale.coins)
  did(s, 'sellBird')
  return { ok: true, message: `Sold ${bird.name} for ${plural(sale.coins, 'coin')}.` }
}

export function sellEgg(s: GameState, eggId: string): ActionResult {
  if (s.over) return no(OVER)
  const cage = s.cages.find((c) => c.eggs.some((e) => e.id === eggId))
  if (!cage) return no('That egg is no longer here.')
  const coins = eggPrice(cage.eggs.find((e) => e.id === eggId)!.look)
  cage.eggs = cage.eggs.filter((e) => e.id !== eggId)
  earn(s, coins)
  return { ok: true, message: `Sold an egg for ${coins} coins.` }
}

/** A grown young bird takes a free parent place. */
export function moveIn(s: GameState, birdId: string): ActionResult {
  if (s.over) return no(OVER)
  const found = find(s, birdId)
  if (!found) return no('That bird is no longer here.')
  const { bird, cage } = found
  if (bird.place === 'parent') return no(`${bird.name} already lives here.`)
  if (!bird.grown) return no(`${bird.name} is still growing.`)
  const parents = cage.birds.filter((b) => b.place === 'parent')
  if (parents.length > 1) return no('There is no free place here.')
  if (parents[0]?.sex === bird.sex) return no(`${parents[0].name} needs a ${bird.sex === 'male' ? 'female' : 'male'}.`)
  bird.place = 'parent'
  return { ok: true, message: `${bird.name} has moved in${parents[0] ? ` with ${parents[0].name}` : ''}.` }
}

/** What a mate would cost for a cage with one grown bird in it, or null if it needs none. */
export function mateOffer(s: GameState, cageId: string): { price: number; gift: boolean } | null {
  const cage = s.cages.find((c) => c.id === cageId)
  if (s.over || cage?.birds.length !== 1 || !cage.birds[0].grown) return null
  const price = CONFIG.breeds[cage.birds[0].breed].mate
  const waited = s.lastMateGiftDay === null || s.day - s.lastMateGiftDay >= CONFIG.help.mateEveryDays
  const gift = birdCount(s) === 1 && s.cages.every((c) => !c.eggs.length) && !s.incubator?.eggs && s.coins < price && waited
  return { price: gift ? 0 : price, gift }
}

export function takeMate(s: GameState, cageId: string): ActionResult {
  const offer = mateOffer(s, cageId)
  if (!offer) return no(s.over ? OVER : 'No mate is needed here.')
  const short = missing(s.coins, offer.price)
  if (short) return no(short)
  const cage = s.cages.find((c) => c.id === cageId)!
  const [bird] = cage.birds
  bird.place = 'parent'
  const mate = newBird(s, { sex: bird.sex === 'male' ? 'female' : 'male', look: commonLook(s, bird.breed), place: 'parent', grown: true, gifted: offer.gift, ageDays: 30 })
  cage.birds.push(mate)
  s.coins -= offer.price
  if (offer.gift) s.lastMateGiftDay = s.day
  return { ok: true, message: offer.gift ? `Your neighbor gave you ${mate.name}, a mate for ${bird.name}.` : `${mate.name} has moved in with ${bird.name}.` }
}
