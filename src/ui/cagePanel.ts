import { BREEDS } from '../sim/breeds'
import { room } from '../sim/breeding'
import { homeKind, homeName, keptCage, moveTargets } from '../sim/cages'
import { isSick } from '../sim/health'
import { capacityOf } from '../sim/items'
import { homeRefund } from '../sim/refunds'
import { CONFIG } from '../sim/config'
import { capital } from '../sim/words'
import { cleanliness, droppingsIn, type Bird, type GameState } from '../sim/types'
import { askSure, button, count, dropQuestion, h, heading, rebuild, screen, setText } from './dom'

export interface CagePanelEvents {
  feed(cageId: string): void
  water(cageId: string): void
  play(cageId: string): void
  clean(cageId: string): void
  nest(cageId: string): void
  names(cageId: string): void
  medicine(birdId: string): void
  /** Medicine for whichever bird needs it most. */
  treat(cageId: string): void
  pet(birdId: string): void
  upgrades(cageId: string): void
  /** Show another cage. */
  go(cageId: string): void
  /** Choose a bird for this empty cage. */
  bringIn(cageId: string): void
  shop(): void
  /** Sell this empty cage or aviary. */
  sellHome(cageId: string): void
  close(): void
}
const NEEDS = ['hunger', 'thirst', 'happiness', 'health'] as const
/** Hunger and thirst are stored as how satisfied the bird is, so they are named for that. */
const LABELS = { hunger: 'Food', thirst: 'Water', happiness: 'Happy', health: 'Health' }

/** Said whenever pressing would spend coins. */
const BUY = `Buy medicine, ${CONFIG.prices.medicine.coins} coins`

export function createCagePanel(root: HTMLElement, on: CagePanelEvents) {
  let id = 'cage-1'
  const s = screen(root, 'cage', 'Cage', on.close)
  const head = heading('Cage 1', on.close)
  const title = head.querySelector('h2')!
  /** The cages before and after this one, going round. */
  let around = [id, id]
  const arrows = [0, 1].map((side) => {
    const arrow = button(side ? '\u203a' : '\u2039', () => {
      on.go(around[side])
      // A new window takes the keyboard to its first button; whoever pressed this wants to press it again.
      arrow.focus({ preventScroll: true })
    }, 'quiet step')
    return arrow
  })
  arrows[0].setAttribute('aria-label', 'Home before')
  arrows[1].setAttribute('aria-label', 'Next home')
  title.before(arrows[0])
  title.after(arrows[1])
  const about = h('p')
  const bringIn = button('Move a bird in', () => on.bringIn(id), 'main')
  const eggs = button('Buy eggs at the shop', on.shop, 'main')
  const empty = h('div', { class: 'vacant' }, about, bringIn, eggs)
  /** The lower buttons are always in front, so while a question is asked nothing else is shown. */
  const asking = (on: boolean) => {
    for (const el of [about, bringIn, eggs, sell, supplies, actions]) el.classList.toggle('aside', on)
  }
  const sell = button('', () => (asking(true), askSure(sure)), 'quiet')
  sell.dataset.step = 'sellHome'
  const keep = () => {
    asking(false)
    dropQuestion(sure, sell)
  }
  const question = h('p', { class: 'warning' })
  const sure = h('div', { class: 'sure' }, question, h('div', { class: 'choices' }, button('Yes, sell', () => (keep(), on.sellHome(id)), 'danger'), button('Keep it', keep)))
  sure.hidden = true
  empty.append(sell, sure)
  /** Medicine for each sick bird, above the birds so it shows without scrolling. */
  const cures = h('div', { class: 'cures' })
  const birds = h('div', { class: 'birds' })
  const actions = h('div', { class: 'actions' })
  const supplies = h('p', { class: 'supplies' })
  const feed = button('Feed', () => on.feed(id))
  const water = button('Water', () => on.water(id))
  const play = button('Play', () => on.play(id))
  const clean = button('Clean', () => on.clean(id))
  const treat = button('Medicine', () => on.treat(id))
  for (const [b, step] of [[feed, 'feed'], [water, 'water'], [play, 'play'], [clean, 'clean'], [treat, 'medicine']] as const) b.dataset.step = step
  const nest = button('Nest', () => on.nest(id))
  const names = button('Names', () => on.names(id))
  actions.append(feed, water, play, clean, treat, nest, names, button('Upgrades', () => on.upgrades(id)))
  s.el.append(head, empty, cures, birds, supplies, actions)

  const rows = new Map<string, (b: Bird, medicine: number) => void>()
  const build = (list: Bird[]) => {
    rows.clear()
    cures.replaceChildren()
    birds.replaceChildren(
      ...list.map((bird) => {
        const parts = NEEDS.map((need) => {
          const fill = h('i')
          const value = h('b')
          const meter = h('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': `${bird.name} ${need}` }, fill)
          return { need, fill, value, meter, row: h('div', { class: 'need' }, h('span', {}, LABELS[need]), meter, value) }
        })
        const give = isSick(bird) ? button('', () => on.medicine(bird.id), 'main give') : null
        if (give) cures.append(give)
        // Others touch the bird itself, so this shows only when the keyboard comes to it.
        const pet = bird.grown ? button('Pet', () => on.pet(bird.id), 'keys') : null
        pet?.setAttribute('aria-label', `Pet ${bird.name}`)
        rows.set(bird.id, (b, medicine) => {
          if (give) setText(give, `${b.name} is sick. ${medicine ? `Give medicine (${medicine})` : BUY}`)
          for (const p of parts) {
            const v = Math.round(b[p.need])
            if (p.meter.getAttribute('aria-valuenow') === String(v)) continue
            p.meter.setAttribute('aria-valuenow', String(v))
            p.meter.dataset.level = v <= 25 ? 'bad' : v <= 50 ? 'low' : 'good'
            p.fill.style.width = `${v}%`
            setText(p.value, String(v))
          }
        })
        return h('div', { class: 'bird', 'data-bird': bird.id }, h('h3', {}, h('span', { class: 'called' }, bird.name), h('span', { class: 'sex' }, `, ${bird.sex}`), ...(give ? [h('span', { class: 'ill' }, ', sick')] : []), ...(pet ? [pet] : [])), ...parts.map((p) => p.row))
      }),
    )
  }
  let known = '-'
  return {
    ...s,
    open(cageId: string) {
      id = cageId
      sure.hidden = true
      asking(false)
      s.show()
    },
    update(state: GameState) {
      const cage = state.cages.find((c) => c.id === id)
      if (!cage) return
      const at = state.cages.indexOf(cage)
      const many = state.cages.length > 1
      around = [-1, 1].map((step) => state.cages.at((at + step) % state.cages.length)!.id)
      for (const a of arrows) a.hidden = !many
      const alone = !cage.birds.length
      const eggsOnly = alone && cage.eggs.length > 0
      const kept = keptCage(state) === cage.id
      setText(about, kept ? `This ${homeKind(cage.id)} waits for the two ${BREEDS[state.incubator!.eggs!.breed].many} in the incubator.` : eggsOnly ? 'Only eggs live here now. They will hatch by themselves.' : `This ${homeKind(cage.id)} is empty.${alone && state.fox.visit?.cageId === cage.id ? ` ${homeRefund(state, cage.id).reason}` : ''}`)
      empty.hidden = !alone
      const refund = homeRefund(state, cage.id)
      sell.hidden = !!refund.reason
      if (refund.reason && !sure.hidden) {
        sure.hidden = true
        asking(false)
      }
      s.el.setAttribute('aria-label', capital(homeKind(cage.id)))
      setText(sell, `Sell it for ${count(refund.coins, 'coin')}`)
      setText(question, `Sell ${homeName(cage.id)} for ${count(refund.coins, 'coin')}?`)
      eggs.hidden = kept || eggsOnly
      bringIn.hidden = kept || eggsOnly || !alone || !state.cages.some((c) => c.birds.some((b) => moveTargets(state, b.id).some((t) => t.cageId === cage.id && !t.reason)))
      for (const b of [play, treat, names]) b.hidden = alone
      nest.hidden = alone && !eggsOnly
      setText(names, many ? 'Names, move' : 'Names')
      const key = cage.id + cage.birds.map((b) => b.id + b.name + isSick(b) + b.grown).join()
      if (key !== known) {
        known = key
        birds.classList.toggle('many', cage.birds.length > 2)
        cures.hidden = !cage.birds.some(isSick)
        rebuild(s.el, () => build(cage.birds))
      }
      for (const b of cage.birds) rows.get(b.id)?.(b, state.stock.medicine)
      const left = (n: number, of: number) => (n > 0 && n < 1 ? 'almost empty' : n <= 0 ? 'empty' : `${Math.round(n)} of ${of}`)
      const living = `${CONFIG.cage.maxBirds - room(cage)} of ${CONFIG.cage.maxBirds}`
      const things = cage.eggs.length ? 'birds and eggs' : 'birds'
      setText(supplies, `Feeder ${left(cage.feeder, capacityOf(cage, 'feeder'))}. Water ${left(cage.bottle, capacityOf(cage, 'bottle'))}. Cleanliness ${cleanliness(cage)}.`)
      setText(title, !many ? `Cage 1, ${living} ${things}` : `${capital(homeName(cage.id))}: ${alone && !eggsOnly ? 'empty' : `${living} ${cage.eggs.length ? things : BREEDS[cage.birds[0].breed].many}`}`)
      setText(feed, `Feed (${state.stock.food})`)
      setText(water, `Water (${state.stock.water})`)
      setText(play, `Play (${state.stock.treats})`)
      setText(clean, `Clean (${droppingsIn(cage)})`)
      setText(treat, !state.stock.medicine && cage.birds.some(isSick) ? BUY : `Medicine (${state.stock.medicine})`)
      const chicks = cage.birds.filter((b) => !b.grown).length
      setText(nest, cage.eggs.length ? `Nest (${count(cage.eggs.length, 'egg')})` : chicks ? `Nest (${count(chicks, 'chick')})` : 'Nest')
    },
  }
}
