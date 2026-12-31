import { isRare, lookName } from '../sim/breeds'
import { homeKind, homeName, moveTargets } from '../sim/cages'
import { breedingBlock, CLUTCH, layingDaysLeft, pairOf, room, wellbeing } from '../sim/breeding'
import { CONFIG } from '../sim/config'
import { isSick } from '../sim/health'
import { mateOffer } from '../sim/trade'
import { cleanliness, type Bird, type Cage, type GameState } from '../sim/types'
import { minutesLeft } from '../sim/words'
import { button, h, heading, list, rebuild, screen, setText } from './dom'

export interface NestPanelEvents {
  /** Go to the selling table. */
  sell(): void
  shop(): void
  moveIn(birdId: string): void
  /** Choose another cage for a bird. */
  move(birdId: string): void
  back(): void
  close(): void
}

/** What a pair needs most before it will lay. */
export function whatHelps(c: Cage): string {
  const pair = pairOf(c)
  if (!pair) return ''
  const { minValue, minWellbeing } = CONFIG.breeding
  const needs = (b: Bird) => [
    { value: b.hunger, text: `${b.name} needs food` },
    { value: b.thirst, text: `${b.name} needs water` },
    { value: b.health, text: `${b.name} needs time to get well` },
    { value: b.happiness, text: `${b.name} needs to be happier` },
  ]
  const all = [{ value: cleanliness(c), text: `The ${homeKind(c.id)} needs cleaning` }, ...needs(pair.father), ...needs(pair.mother)]
  const low = all.filter((n) => n.value < minValue)
  if (low.length) return low.sort((a, b) => a.value - b.value)[0].text
  const weaker = [pair.father, pair.mother].find((b) => wellbeing(b, c) < minWellbeing) ?? pair.father
  return [all[0], ...needs(weaker)].sort((a, b) => a.value - b.value)[0].text
}

/** The first birds and gifts are never sold. */
const forSale = (b: Bird) => !b.original && !b.gifted

/** Mates are sold only for a bird on its own, so say what to do about the young. `canMove` tells who has somewhere to go. */
function wayToMate(c: Cage, parent: Bird, canMove: (b: Bird) => boolean): string {
  const young = c.birds.filter((b) => b.place === 'young')
  const match = young.filter((b) => b.sex !== parent.sex).sort((a, b) => Number(b.grown) - Number(a.grown))[0]
  if (match) return `${match.name} can move in${match.grown ? '' : ' when grown'}.`
  if (!young.length) return ''
  const names = list(young.map((b) => b.name))
  if (!young.every(forSale)) return young.every(canMove) ? `Move ${names} to another ${homeKind(c.id)} first, then the shop can find one.` : ''
  return young.every((b) => b.grown) ? `Sell ${names} first, then the shop can find one.` : `When ${names} ${young.length > 1 ? 'are' : 'is'} grown and sold, the shop can find one.`
}

function status(c: Cage, canMove: (b: Bird) => boolean): string {
  const parents = c.birds.filter((b) => b.place === 'parent')
  // Chicks from the incubator have the pair's places from the start.
  const growing = parents.filter((b) => !b.grown).map((b) => b.name)
  if (growing.length) return `${list(growing)} ${growing.length > 1 ? 'are' : 'is'} growing up. Then ${parents.length > 1 ? 'they will be the pair' : 'a mate can be found'}.`
  const grown = c.birds.filter((b) => b.place === 'young' && b.grown).map((b) => b.name)
  const sick = parents.filter(isSick).map((b) => b.name)
  if (!c.birds.length && c.eggs.length) return 'The eggs will hatch by themselves.'
  switch (breedingBlock(c)) {
    case 'needsPair':
      return parents.length ? `${parents[0].name} needs a mate. ${wayToMate(c, parents[0], canMove)}`.trim() : grown.length ? 'The young can become the new pair.' : 'There is no pair here.'
    case 'eggsFirst':
      return 'The pair is keeping the eggs warm.'
    case 'cageFull': {
      const need = CLUTCH - room(c)
      const n = need > 1 ? 'two' : 'one'
      const young = c.birds.filter((b) => b.place === 'young')
      const up = young.filter((b) => b.grown)
      const way =
        up.filter(forSale).length >= need
          ? `Sell ${n} of the young to make room for more eggs.`
          : up.filter(canMove).length >= need
            ? `Move ${n} of the young to another ${homeKind(c.id)} to make room for more eggs.`
            : up.length
              ? 'Sell the young as they grow up to make room.'
              : 'Wait for the chicks to grow, then sell some to make room for more eggs.'
      return `There is no room for two eggs. ${way}`
    }
    case 'sick':
      return `${list(sick)} ${sick.length > 1 ? 'are' : 'is'} sick. Give medicine before the pair will lay.`
    case 'unhappy':
      return `${whatHelps(c)} before the pair will lay.`
    default:
      return `Eggs in ${minutesLeft(layingDaysLeft(c))}.`
  }
}

export function createNestPanel(root: HTMLElement, on: NestPanelEvents) {
  let id = 'cage-1'
  const s = screen(root, 'nest', 'Nest box', on.close)
  const note = h('p')
  const rows = h('div', { class: 'rows' })
  const shop = button('Find a mate at the shop', on.shop, 'main')
  const sell = button('Go to the selling table', on.sell)
  const head = heading('Nest box', on.close)
  const back = button('', on.back, 'quiet')
  s.el.append(head, note, rows, shop, sell, back)
  const times = new Map<string, HTMLElement>()
  let known = ''

  const build = (c: Cage, young: Bird[], many: boolean) => {
    times.clear()
    const time = (key: string) => {
      const el = h('span', { class: 'note' })
      times.set(key, el)
      return el
    }
    const free = c.birds.filter((b) => b.place === 'parent')
    rows.replaceChildren(
      ...c.eggs.map((e, i) => h('div', { class: 'item' }, h('div', {}, h('b', {}, `Egg ${i + 1} `), time(e.id)))),
      ...young.map((b) => {
        const color = h('span', { class: 'note' }, ` ${lookName(b.look)}. `, ...(isRare(b.look) ? [h('strong', { class: 'rare' }, 'Rare color')] : []))
        const canMove = b.grown && free.length < 2 && free[0]?.sex !== b.sex
        const move = canMove ? [button('Move in', () => on.moveIn(b.id), 'main')] : []
        move[0]?.setAttribute('aria-label', `Let ${b.name} move in`)
        const away = many && b.grown ? [button('Move', () => on.move(b.id))] : []
        away[0]?.setAttribute('aria-label', `Move ${b.name} to another ${homeKind(c.id)}`)
        return h('div', { class: 'item' }, h('div', {}, h('b', {}, `${b.name}, ${b.sex}`), color, time(b.id)), h('span', { class: 'two' }, ...away, ...move))
      }),
    )
  }
  return {
    ...s,
    open(cageId: string) {
      id = cageId
      s.show()
    },
    update(state: GameState) {
      const c = state.cages.find((x) => x.id === id)
      if (!c) return
      const many = state.cages.length > 1
      setText(head.querySelector('h2')!, many ? `Nest box, ${homeName(c.id)}` : 'Nest box')
      setText(back, `Back to the ${homeKind(c.id)}`)
      const young = c.birds.filter((b) => b.place === 'young' || !b.grown)
      const parents = c.birds.filter((b) => b.place === 'parent')
      const key = JSON.stringify([c.id, many, c.eggs.map((e) => e.id), young.map((b) => [b.id, b.name, b.grown]), parents.map((b) => b.id)])
      if (key !== known) {
        known = key
        rebuild(s.el, () => build(c, young, many))
      }
      for (const e of c.eggs) setText(times.get(e.id)!, `Hatches in ${minutesLeft((1 - e.progress) * CONFIG.breeding.hatchDays)}`)
      for (const b of young) setText(times.get(b.id)!, b.grown ? 'Grown' : `Grown in ${minutesLeft(CONFIG.breeding.growDays - b.ageDays)}`)
      setText(note, status(c, (b) => moveTargets(state, b.id).some((t) => !t.reason)))
      shop.hidden = !mateOffer(state, id)
      sell.hidden = !c.eggs.length && !young.some((b) => b.grown)
    },
  }
}
