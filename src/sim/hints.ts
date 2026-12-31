import { helpAvailable, type ActionResult, type Supply } from './actions'
import { BREEDS, type HomeKind } from './breeds'
import { cageOffer, homeKind, homeName } from './cages'
import { CONFIG } from './config'
import { canSellDog, dogOffer } from './dog'
import { isSick } from './health'
import { emptyCage, unlocked } from './incubator'
import { capacityOf, ITEMS, owns } from './items'
import { homeRefund } from './refunds'
import { canSell, mateOffer } from './trade'
import { BREED_IDS, cleanliness, droppingsIn, type Bird, type Cage, type GameState } from './types'
import { aOrAn, capital, minutesLeft, plural } from './words'

export interface Hint {
  /** The same for as long as it is about the same thing: 'feed:cage-1', 'grown:bird-7', 'buy:cage'. */
  key: string
  text: string
  /** The birds or the dog need it now, so it cannot be put off. */
  urgent: boolean
  /** The window to open and the button to outline there, or null when there is nothing to press. */
  go: { panel: 'cage' | 'nest' | 'shop' | 'selling' | 'upgrades' | 'dog'; cageId?: string; step?: string } | null
  /** A grown young bird or dog that can be kept instead. */
  keep?: string
}
export interface HintContext {
  /** Homes with chicks nobody has looked at yet. */
  newChicks: string[]
  /** The nearest home. */
  near: string
  /** A pup nobody has looked at yet. */
  newPup?: string | null
}
type Go = NonNullable<Hint['go']>
type Way = { tail: string; go: Go }

const { minValue: LOW } = CONFIG.breeding
/** Enough droppings to be worth a walk. */
const WORTH = 10
/** A weak bird lacks something that is below this. */
const LACKING = 60

const inCage = (c: Cage, step: string): Go => ({ panel: 'cage', cageId: c.id, step })
/** Names one bird, or counts several. */
const some = (birds: Bird[], one: string, many: string) => (birds.length > 1 ? `${birds.length} birds${many}` : `${birds[0].name}${one}`)

/** How to get what has run out: buy it, or first find the coins, or ask the neighbor. */
function wayToGet(s: GameState, item: Supply): Way | null {
  const { coins } = CONFIG.prices[item]
  if (s.coins >= coins) return { tail: `Buy ${item} for ${plural(coins, 'coin')}.`, go: { panel: 'shop', step: `buy:${item}` } }
  if (s.stock.droppings) return { tail: `Sell your droppings to buy ${item}.`, go: { panel: 'selling', step: 'sell' } }
  const dirty = s.cages.find(droppingsIn)
  if (dirty) return { tail: `Collect droppings to buy ${item}.`, go: inCage(dirty, 'clean') }
  const help = helpAvailable(s)
  return help && ((item === 'food' && help.food) || (item === 'water' && help.water)) ? { tail: 'Your neighbor can help.', go: { panel: 'shop', step: 'help' } } : null
}

/** What the birds and the dog need now, most urgent first. `stuck` is something they need that cannot be had yet. */
function needs(s: GameState): { list: Hint[]; stuck: Supply | null } {
  let stuck: Supply | null = null
  const get = (item: Supply) => {
    const way = wayToGet(s, item)
    if (!way) stuck ??= item
    return way
  }
  const wayToRefill = (c: Cage, what: 'food' | 'water'): Way | null => {
    const place = what === 'food' ? 'feeder' : 'bottle'
    if (capacityOf(c, place) - c[place] + 1e-6 < 1) return null
    return s.stock[what] ? { tail: what === 'food' ? 'Press Feed.' : 'Press Water.', go: inCage(c, what === 'food' ? 'feed' : 'water') } : get(what)
  }
  const wayToPlay = (c: Cage): Way | null => (s.stock.treats ? { tail: 'Press Play.', go: inCage(c, 'play') } : get('treats'))
  const homes = s.cages.filter((c) => c.birds.length)
  const many = s.cages.length > 1
  const inIt = (c: Cage) => (many ? ` in ${homeName(c.id)}` : '')
  const each = (kind: string, f: (c: Cage) => { text: string; go: Go } | null): Hint[] =>
    homes.flatMap((c) => {
      const found = f(c)
      return found ? [{ key: `${kind}:${c.id}`, urgent: true, ...found }] : []
    })
  const refill = (what: 'food' | 'water', need: 'hunger' | 'thirst', feeling: string) => (c: Cage) => {
    const place = what === 'food' ? 'feeder' : 'bottle'
    const wanting = c.birds.filter((b) => b[need] < LOW)
    if (c[place] > 0 && !wanting.length) return null
    const way = wayToRefill(c, what)
    if (!way) return null
    const why = !s.stock[what] ? `The ${what} is gone.` : wanting.length ? `${some(wanting, `${inIt(c)} is`, `${inIt(c)} are`)} ${feeling}.` : `The ${place === 'feeder' ? 'feeder' : 'water bottle'}${inIt(c)} is empty.`
    return { text: `${why} ${way.tail}`, go: way.go }
  }
  const medicine = (c: Cage) => {
    const sick = c.birds.filter(isSick)
    if (!sick.length) return null
    const { coins } = CONFIG.prices.medicine
    // The Medicine button buys and gives one in a single tap.
    const way: Way | null = s.stock.medicine
      ? { tail: 'Give medicine.', go: inCage(c, 'medicine') }
      : s.coins >= coins
        ? { tail: `Buy medicine for ${plural(coins, 'coin')}.`, go: inCage(c, 'medicine') }
        : get('medicine')
    return way && { text: `${some(sick, `${inIt(c)} is`, `${inIt(c)} are`)} sick. ${way.tail}`, go: way.go }
  }
  const weak = (c: Cage) => {
    const bird = c.birds.filter((b) => b.health <= 50 && !isSick(b)).sort((a, b) => a.health - b.health)[0]
    if (!bird) return null
    const lacks: { value: number; what: string; way: () => Way | null }[] = [
      { value: bird.hunger, what: 'needs food', way: () => wayToRefill(c, 'food') },
      { value: bird.thirst, what: 'needs water', way: () => wayToRefill(c, 'water') },
      { value: cleanliness(c), what: `needs a clean ${homeKind(c.id)}`, way: () => ({ tail: 'Press Clean.', go: inCage(c, 'clean') }) },
      { value: bird.happiness, what: 'needs to play', way: () => wayToPlay(c) },
    ]
    for (const l of lacks.filter((x) => x.value < LACKING).sort((a, b) => a.value - b.value)) {
      const way = l.way()
      if (way) return { text: `${bird.name}${inIt(c)} is weak and ${l.what}. ${way.tail}`, go: way.go }
    }
    return null
  }
  const dog = (): Hint[] => {
    // With bones in the bowl they eat by themselves.
    const [d] = [...s.dogs].sort((a, b) => a.food - b.food)
    if (!d || d.food >= CONFIG.dog.guardsAt || s.bowl >= 1) return []
    const way: Way | null = s.stock.bones ? { tail: 'Fill the bowl.', go: { panel: 'dog', step: 'fill' } } : get('bones')
    return way ? [{ key: 'dog', text: `Your dog ${d.name} is hungry. ${way.tail}`, urgent: true, go: way.go }] : []
  }
  const list = [
    ...each('medicine', medicine),
    ...each('weak', weak),
    ...each('feed', refill('food', 'hunger', 'hungry')),
    ...each('water', refill('water', 'thirst', 'thirsty')),
    ...dog(),
    ...each('clean', (c) => (cleanliness(c) <= 50 ? { text: `${many ? capital(homeName(c.id)) : 'The cage'} is dirty. Press Clean.`, go: inCage(c, 'clean') } : null)),
    ...each('play', (c) => {
      const sad = c.birds.filter((b) => b.happiness < LOW)
      const way = sad.length ? wayToPlay(c) : null
      return way && { text: `${some(sad, `${inIt(c)} wants`, `${inIt(c)} want`)} to play. ${way.tail}`, go: way.go }
    }),
  ]
  return { list, stuck }
}
/** Said when something that is needed cannot be had yet, so that nobody is told all is well. */
function whenBetter(s: GameState, item: Supply): string {
  const { below, everyDays } = CONFIG.help
  const again = s.lastHelpDay === null ? 0 : s.lastHelpDay + everyDays - s.day
  return (item === 'food' || item === 'water') && s.coins < below && again > 0 ? `Your neighbor can help again in ${minutesLeft(again)}.` : `Droppings will come soon. Sell them to buy ${item}.`
}

interface Wish {
  key: string
  /** "a second cage". */
  name: string
  coins: number
  go: Go
}
/** What is worth buying next, in order, and what to say when a species has nowhere to live. */
function wishes(s: GameState, near: string): { list: Wish[]; room: Hint | null } {
  const list: Wish[] = []
  let room: Hint | null = null
  const home = (kind: HomeKind, name: string) => {
    const offer = cageOffer(s, kind)
    if (offer) list.push({ key: `buy:${kind}`, name, coins: offer.coins, go: { panel: 'shop', step: `buy:${kind}` } })
    return !!offer
  }
  if (s.cages.length < 2) home('cage', 'a second cage')
  if (!s.incubator) list.push({ key: 'buy:incubator', name: 'an incubator', coins: CONFIG.prices.incubator, go: { panel: 'shop', step: 'buy:incubator' } })
  // Only one species can be next: the others are locked until it has grown up here.
  const next = BREED_IDS.find((b) => CONFIG.breeds[b].eggs !== null && !s.raised.includes(b))
  const coming = !!s.incubator?.eggs || s.cages.some((c) => c.birds[0]?.breed === next)
  if (s.incubator && next && unlocked(s, next) && !coming) {
    const { home: kind, many, one } = BREEDS[next]
    if (emptyCage(s, kind)) list.push({ key: `buy:eggs:${next}`, name: `two ${one} eggs`, coins: CONFIG.breeds[next].eggs!, go: { panel: 'shop', step: `buy:eggs:${next}` } })
    else if (s.cages.length > 1 && !home(kind, `${aOrAn(kind)} for ${many}`)) {
      const spare = s.cages.find((c) => !homeRefund(s, c.id).reason)
      room = {
        key: `room:${next}`,
        text: spare ? `To raise ${many}, sell ${homeName(spare.id)} and buy ${aOrAn(kind)}.` : `All six places are taken. To raise ${many}, move the birds out of one home.`,
        urgent: false,
        go: spare ? { panel: 'cage', cageId: spare.id, step: 'sellHome' } : null,
      }
    }
  }
  const dogs = dogOffer(s).sexes
  const dog = (key: string, name: string) => void list.push({ key, name, coins: CONFIG.dog.coins, go: { panel: 'shop', step: `buy:dog:${dogs[0]}` } })
  if (!s.dogs.length) dog('buy:dog', 'a guard dog')
  const here = s.cages.find((c) => c.id === near && c.birds.length) ?? s.cages.find((c) => c.birds.length)
  if (here)
    for (const i of [...ITEMS].sort((a, b) => a.coins - b.coins))
      if (!owns(here, i.id)) list.push({ key: `buy:item:${i.id}:${here.id}`, name: i.one, coins: i.coins, go: { panel: 'upgrades', cageId: here.id, step: `item:${i.id}` } })
  if (s.dogs.length && dogs.length) dog('buy:dog2', dogs.length > 1 ? 'a guard dog' : 'a second dog')
  return { list, room }
}

/** Everything that could be done now, best first. Never empty while the game goes on. */
export function hintsFor(s: GameState, { newChicks, near, newPup = null }: HintContext): Hint[] {
  if (s.over) return []
  const many = s.cages.length > 1
  const inIt = (c: Cage) => (many ? ` in ${homeName(c.id)}` : '')
  const { list: hints, stuck } = needs(s)
  const say = (key: string, text: string, go: Hint['go'], more: Partial<Hint> = {}) => void hints.push({ key, text, urgent: false, go, ...more })

  for (const c of s.cages) if (newChicks.includes(c.id)) say(`chicks:${c.id}`, `New chicks${inIt(c)}! Look in the nest.`, { panel: 'nest', cageId: c.id })
  for (const c of s.cages)
    for (const b of c.birds) {
      const sale = b.place === 'young' && b.grown && !b.kept ? canSell(s, b.id) : null
      if (sale?.ok) say(`grown:${b.id}`, `${b.name} is grown up. Sell for ${plural(sale.coins, 'coin')}, or keep?`, { panel: 'selling', step: `bird:${b.id}` }, { keep: b.id })
    }

  for (const d of s.dogs) {
    if (d.id === newPup) say(`pup:${d.id}`, `Your pup ${d.name} was born! Say hello.`, { panel: 'dog' })
    const sale = d.born && !d.kept ? canSellDog(s, d.id) : null
    if (sale?.ok) say(`grown:${d.id}`, `${d.name} is grown up. Sell for ${plural(sale.coins, 'coin')}, or keep?`, { panel: 'dog', step: `sell:${d.id}` }, { keep: d.id })
  }

  const carried = s.stock.droppings
  const full = s.cages.find((c) => droppingsIn(c) >= WORTH)
  if (carried >= WORTH) say('sell', `You carry ${plural(carried, 'dropping')}. Sell them for ${plural(carried * CONFIG.prices.dropping, 'coin')}.`, { panel: 'selling', step: 'sell' })
  else if (full) say(`collect:${full.id}`, `There are ${plural(droppingsIn(full), 'dropping')}${inIt(full)} to collect. Press Clean.`, inCage(full, 'clean'))

  for (const c of s.cages) {
    const offer = mateOffer(s, c.id)
    if (offer && s.coins >= offer.price) say(`mate:${c.id}`, `${c.birds[0].name}${inIt(c)} is alone. ${offer.gift ? 'Your neighbor has a mate for free.' : `Find a mate for ${plural(offer.price, 'coin')}.`}`, { panel: 'shop', step: `mate:${c.id}` })
  }

  const { list, room } = wishes(s, near)
  // Never past the first thing there are too few coins for: someone who saves for a cage is not sent after a feeder.
  const dear = list.findIndex((w) => s.coins < w.coins)
  for (const w of dear < 0 ? list : list.slice(0, dear)) say(w.key, `You can buy ${w.name} for ${plural(w.coins, 'coin')}!`, w.go)

  if (room) hints.push(room)
  if (stuck) say('stuck', whenBetter(s, stuck), null)
  const eggs = [...s.cages.flatMap((c) => c.eggs), ...(s.incubator?.eggs ? [s.incubator.eggs] : [])]
  if (eggs.length) say('wait', `The eggs hatch in ${minutesLeft((1 - Math.max(...eggs.map((e) => e.progress))) * CONFIG.breeding.hatchDays)}. Play with your birds!`, null)
  const saving = list[dear]
  if (saving) say(`save:${saving.key}`, `Save for ${saving.name}: ${Math.floor(s.coins).toLocaleString('en-US')} of ${plural(saving.coins, 'coin')}.`, null)
  if (!hints.length) {
    const poorly = s.cages.flatMap((c) => c.birds).find((b) => isSick(b) || b.health <= 50)
    if (poorly) say('rest', `${poorly.name} needs time to get well. Keep it fed and happy.`, null)
    else say('well', 'All is well. Play with your birds!', null)
  }
  return hints
}

/** The player keeps a young bird, so it is not asked about again. */
export function keepBird(s: GameState, birdId: string): ActionResult {
  const bird = s.cages.flatMap((c) => c.birds).find((b) => b.id === birdId)
  if (!bird) return { ok: false, message: 'That bird is no longer here.' }
  bird.kept = true
  return { ok: true, message: `${bird.name} stays with you.` }
}

/** A shown hint stays at least this long, so that it can be read. */
const STAY_MS = 4000
/** Which of them the card shows. */
export function createHintPicker() {
  const off = new Map<string, number>()
  let shown = ''
  let since = 0
  return {
    /** `day` is the game's, `now` is in milliseconds. */
    pick(hints: Hint[], day: number, now: number): Hint | null {
      const open = hints.filter((x) => x.urgent || !((off.get(x.key) ?? 0) > day))
      const [best] = open
      const same = open.find((x) => x.key === shown)
      if (same && (same === best || (!best.urgent && now - since < STAY_MS))) return same
      shown = best?.key ?? ''
      since = now
      return best ?? null
    },
    /** Not that one again for a game day. */
    putOff: (key: string, day: number) => void off.set(key, day + 1),
  }
}
