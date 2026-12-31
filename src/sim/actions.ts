import { CONFIG } from './config'
import { homeKind } from './cages'
import { did } from './goals'
import { isSick } from './health'
import { capacityOf } from './items'
import { droppingsIn, type GameState } from './types'
import { plural } from './words'

export interface ActionResult {
  ok: boolean
  message: string
}
export type Supply = 'food' | 'water' | 'treats' | 'medicine' | 'bones'

const no = (message: string): ActionResult => ({ ok: false, message })
const yes = (message: string): ActionResult => ({ ok: true, message })
const OVER = no('The game is over.')
const cageOf = (s: GameState, id: string) => s.cages.find((c) => c.id === id)

export function refill(s: GameState, cageId: string, what: 'food' | 'water'): ActionResult {
  if (s.over) return OVER
  const cage = cageOf(s, cageId)
  if (!cage) return no('That is not here.')
  const place = what === 'food' ? 'feeder' : 'bottle'
  const room = Math.floor(capacityOf(cage, place) - cage[place] + 1e-6)
  if (room < 1) return no(what === 'food' ? 'The feeder is full enough.' : 'The water bottle is full enough.')
  if (s.stock[what] < 1) return no(`You have no ${what}. Buy more at the shop.`)
  const added = Math.min(room, s.stock[what])
  cage[place] = Math.min(capacityOf(cage, place), cage[place] + added)
  s.stock[what] -= added
  if (what === 'food') did(s, 'feed')
  return yes(`Added ${plural(added, 'portion')} of ${what}.`)
}

export function play(s: GameState, cageId: string): ActionResult {
  if (s.over) return OVER
  const cage = cageOf(s, cageId)
  if (!cage?.birds.length) return no('There is no bird to play with here.')
  const names = cage.birds.map((b) => b.name).join(' and ')
  if (cage.birds.every((b) => b.happiness >= 99.5)) return no(`${names} ${cage.birds.length > 1 ? 'are' : 'is'} as happy as can be.`)
  if (s.stock.treats < 1) return no('You have no treats. Buy more at the shop.')
  s.stock.treats--
  for (const b of cage.birds) b.happiness = Math.min(100, b.happiness + CONFIG.play.happiness)
  did(s, 'play')
  return yes(`${names} loved that!`)
}

/** A touch. A bird is happier for it a few times a day; after that it is only nice. */
export function petBird(s: GameState, birdId: string): ActionResult & { happier: boolean } {
  const bird = s.cages.flatMap((c) => c.birds).find((b) => b.id === birdId)
  if (s.over || !bird?.grown) return { ok: false, message: '', happier: false }
  const today = Math.floor(s.day)
  if (bird.petting.day !== today) bird.petting = { day: today, times: 0 }
  const happier = bird.petting.times < CONFIG.petting.timesADay
  if (happier) {
    bird.petting.times++
    bird.happiness = Math.min(100, bird.happiness + CONFIG.petting.happiness)
  }
  did(s, 'pet')
  return { ok: true, message: '', happier }
}

/** Cures one bird. With no medicine left, it buys one first. */
export function giveMedicine(s: GameState, birdId: string): ActionResult {
  if (s.over) return OVER
  const bird = s.cages.flatMap((c) => c.birds).find((b) => b.id === birdId)
  if (!bird) return no('That bird is no longer here.')
  if (!isSick(bird)) return no(`${bird.name} is not sick.`)
  const price = CONFIG.prices.medicine.coins
  const buying = s.stock.medicine < 1
  if (buying && s.coins < price) return no(`You have no medicine. You need ${plural(price - s.coins, 'more coin')} to buy some.`)
  if (buying) buy(s, 'medicine')
  s.stock.medicine--
  bird.sickDays = null
  return yes(`${buying ? `You bought medicine for ${price} coins. ` : ''}${bird.name} feels better already!`)
}
/** Gives medicine to the sick bird that needs it most, or says why nobody gets any. */
export function treatCage(s: GameState, cageId: string): ActionResult {
  if (s.over) return OVER
  const cage = cageOf(s, cageId)
  if (!cage) return no('That is not here.')
  const weakest = [...cage.birds].sort((a, b) => a.health - b.health)
  const sick = weakest.find(isSick)
  if (sick) return giveMedicine(s, sick.id)
  const [weak] = weakest
  return no(weak && weak.health <= 50 ? `${weak.name} is weak, but not sick. Food, water, play and a clean ${homeKind(cage.id)} will help.` : 'No bird is sick here.')
}

export function collectDroppings(s: GameState, cageId: string): ActionResult {
  if (s.over) return OVER
  const cage = cageOf(s, cageId)
  if (!cage) return no('That is not here.')
  const n = droppingsIn(cage)
  if (!n) return no(`The ${homeKind(cage.id)} is already clean.`)
  cage.droppings = cage.basket = 0
  s.stock.droppings += n
  did(s, 'clean')
  did(s, 'collect', n)
  return yes(`Collected ${plural(n, 'dropping')}. Sell them at the table.`)
}

export function sellDroppings(s: GameState): ActionResult {
  if (s.over) return OVER
  const n = s.stock.droppings
  if (!n) return no('You have no droppings to sell.')
  const coins = n * CONFIG.prices.dropping
  s.stock.droppings = 0
  did(s, 'sellDroppings', n)
  s.coins += coins
  s.coinsEarned += coins
  return yes(`Sold ${plural(n, 'dropping')} for ${plural(coins, 'coin')}.`)
}

export function buy(s: GameState, item: Supply): ActionResult {
  if (s.over) return OVER
  const { coins, amount } = CONFIG.prices[item]
  if (s.coins < coins) return no(`You need ${plural(coins - s.coins, 'more coin')}.`)
  s.coins -= coins
  s.stock[item] += amount
  return yes(`Bought ${amount} ${item}.`)
}

/** What the neighbor would give now, or null if help is not needed or was given within the last day. */
export function helpAvailable(s: GameState): { food: boolean; water: boolean } | null {
  if (s.over || s.coins >= CONFIG.help.below) return null
  if (s.lastHelpDay !== null && s.day - s.lastHelpDay < CONFIG.help.everyDays) return null
  // What stands in an empty cage, or in another one, does not feed a hungry bird.
  const homes = s.cages.filter((c) => c.birds.length)
  const food = s.stock.food < 1 && homes.some((c) => c.feeder <= 0)
  const water = s.stock.water < 1 && homes.some((c) => c.bottle <= 0)
  return food || water ? { food, water } : null
}

export function takeHelp(s: GameState): ActionResult {
  const help = helpAvailable(s)
  if (!help) return s.over ? OVER : no('Your neighbor cannot help right now.')
  if (help.food) s.stock.food += CONFIG.help.food
  if (help.water) s.stock.water += CONFIG.help.water
  if (help.food && help.water) s.stock.treats += CONFIG.help.treats
  s.lastHelpDay = s.day
  const gifts = [help.food && 'food', help.water && 'water', help.food && help.water && 'treats'].filter(Boolean)
  return yes(`Your neighbor gave you ${gifts.join(', ')}.`)
}
