import { CONFIG } from '../sim/config'
import { bowlSize, canSellDog, dogGuards, isGrownDog } from '../sim/dog'
import { loveBlock, parentsOf, pupWaits } from '../sim/pups'
import type { Dog, GameState } from '../sim/types'
import { minutesLeft } from '../sim/words'
import { button, count, h, heading, holdTaps, rebuild, screen, setText } from './dom'
import { nameInput } from './nameInput'

export interface DogPanelEvents {
  fill(): void
  shop(): void
  /** True when the name was accepted. */
  rename(dogId: string, name: string): boolean
  sell(dogId: string): void
  /** The player was asked, and keeps this one that grew up here. */
  keep(dogId: string): void
  pet(dogId: string): void
  /** A name is being typed, or no longer. */
  editing(on: boolean): void
  close(): void
}
const HER = { male: 'him', female: 'her' } as const

/** What the family is waiting for. */
function news(s: GameState): string {
  const pair = parentsOf(s)
  const both = pair && `${pair.father.name} and ${pair.mother.name}`
  switch (loveBlock(s)) {
    case 'full': {
      const young = s.dogs.find((d) => d.born)!
      return `Three dogs are a full house. When ${young.name} ${isGrownDog(young) ? 'has' : 'is grown and has'} a new home, there can be a new pup.`
    }
    case 'hungry':
      return `A pup can come when ${both} have eaten well.`
    case null:
      return `${both} are happy together. A pup may come soon!`
  }
  const alone = s.dogs.find((d) => !d.born)
  return alone ? `A ${alone.sex === 'male' ? 'female' : 'male'} dog from the shop can join ${alone.name}.` : 'A male and a female dog from the shop can have a pup.'
}

/** The dogs, their one bowl, and what becomes of the family. */
export function createDogPanel(root: HTMLElement, on: DogPanelEvents) {
  const s = screen(root, 'dog', 'Your dogs', on.close)
  const rows = h('div', { class: 'rows' })
  const family = h('p')
  const guard = h('p', { class: 'note' })
  const bowl = h('p', { class: 'note' })
  const fill = button('', on.fill, 'main')
  fill.dataset.step = 'fill'
  // Feeding comes first, so that it is in reach however many dogs there are.
  s.el.append(heading('Your dogs', on.close), h('div', { class: 'bowl' }, bowl, fill), rows, family, guard, button('Buy bones at the shop', on.shop))

  let state: GameState | null = null
  let known = ''
  let editing: string | null = null
  let asking: string | null = null
  /** The dog, and which of its buttons, that the keyboard goes back to. */
  let after: { id: string; step: 'name' | 'sale' } | null = null
  let writers = new Map<string, (d: Dog) => void>()

  const edit = (id: string | null) => {
    if (!!id !== !!editing) on.editing(!!id)
    after = !id && editing ? { id: editing, step: 'name' } : null
    editing = id
    asking = null
    if (state) update(state)
  }
  const ask = (id: string | null) => {
    // One thing at a time: a name half typed is let go.
    if (editing) on.editing(false)
    editing = null
    after = !id && asking ? { id: asking, step: 'sale' } : null
    asking = id
    if (state) update(state)
  }

  const nameRow = (d: Dog) => {
    const save = () => {
      const name = field.take('Type a name first.')
      if (name && on.rename(d.id, name)) edit(null)
    }
    const field = nameInput(`New name for ${d.name}`, d.name, save)
    return { box: field.box, el: h('div', { class: 'sure' }, field.el, h('div', { class: 'choices' }, button('Save', save, 'main'), button('Cancel', () => edit(null)))) }
  }
  const askRow = (d: Dog, coins: number) => {
    const done = (act?: () => void) => () => {
      ask(null)
      act?.()
    }
    const keep = button(`Keep ${d.name}`, done(d.born && !d.kept ? () => on.keep(d.id) : undefined))
    return { box: keep, el: h('div', { class: 'sure' }, h('p', { class: 'warning' }, `Sell ${d.name} for ${count(coins, 'coin')}? You cannot get ${HER[d.sex]} back.`), h('div', { class: 'choices' }, button(`Yes, sell ${d.name}`, done(() => on.sell(d.id)), 'danger'), keep)) }
  }
  const dogRow = (x: GameState, d: Dog) => {
    const grown = isGrownDog(d)
    const [bar, value] = [h('i'), h('b')]
    const meter = h('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': `${d.name} food` }, bar)
    const age = h('p', { class: 'note' })
    const growing = h('i')
    const growth = h('div', { class: 'meter', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-label': `${d.name} growing` }, growing)
    const grows = h('div', { class: 'need grows' }, h('span', {}, 'Age'), growth)
    writers.set(d.id, (now) => {
      const v = Math.round(now.food)
      meter.setAttribute('aria-valuenow', String(v))
      meter.dataset.level = v <= 25 ? 'bad' : v <= 50 ? 'low' : 'good'
      bar.style.width = `${v}%`
      setText(value, String(v))
      if (grown) return
      const part = Math.round((now.ageDays / CONFIG.dog.growDays) * 100)
      growth.setAttribute('aria-valuenow', String(part))
      growing.style.width = `${part}%`
      setText(age, pupWaits(now) ? 'Hungry. Grows again after a bone' : `Grown in ${minutesLeft(CONFIG.dog.growDays - now.ageDays)} of play`)
    })
    const named = (b: HTMLButtonElement, label: string) => (b.setAttribute('aria-label', label), b)
    const rename = named(button('Rename', () => edit(d.id)), `Rename ${d.name}`)
    rename.dataset.after = `${d.id} name`
    const buttons = [rename]
    const sale = canSellDog(x, d.id)
    if (sale.ok) {
      const sell = named(button('Sell', () => ask(d.id)), `Sell ${d.name} for ${count(sale.coins, 'coin')}`)
      sell.dataset.step = `sell:${d.id}`
      sell.dataset.after = `${d.id} sale`
      buttons.push(sell)
    }
    return h(
      'div',
      { class: 'dog' },
      h('div', {}, h('h3', {}, h('span', { class: `collar ${d.born ? 'born' : d.sex}`, 'aria-hidden': 'true' }), h('span', { class: 'called' }, d.name), h('span', { class: 'sex' }, `, ${d.sex}${grown ? '' : ' pup'}`), named(button('Pet', () => on.pet(d.id), 'keys'), `Pet ${d.name}`)), h('div', { class: 'need' }, h('span', {}, 'Food'), meter, value), ...(grown ? [] : [grows, age])),
      h('span', { class: 'two' }, ...buttons),
    )
  }

  function update(x: GameState) {
    state = x
    if (editing && !x.dogs.some((d) => d.id === editing)) edit(null)
    if (asking && !canSellDog(x, asking).ok) asking = null
    const key = JSON.stringify([editing, asking, x.over, x.dogs.map((d) => [d.id, d.name, isGrownDog(d), d.kept])])
    if (key !== known) {
      known = key
      let first: HTMLElement | null = null
      rebuild(s.el, () => {
        writers = new Map()
        rows.replaceChildren(
          ...x.dogs.map((d) => {
            if (d.id !== editing && d.id !== asking) return dogRow(x, d)
            const { box, el } = d.id === editing ? nameRow(d) : askRow(d, canSellDog(x, d.id).coins)
            first = box
            return el
          }),
        )
      })
      const back = after && rows.querySelector<HTMLElement>(`[data-after="${after.id} ${after.step}"]`)
      after = null
      if (back) back.focus({ preventScroll: true })
      if (first) {
        const box = first as HTMLElement
        box.focus({ preventScroll: true })
        if (box instanceof HTMLInputElement) box.select()
        box.closest('.sure')?.scrollIntoView?.({ block: 'nearest' })
      }
    }
    for (const d of x.dogs) writers.get(d.id)?.(d)
    const one = x.dogs.length === 1
    setText(guard, dogGuards(x) ? `${one ? `${x.dogs[0].name} is` : 'Your dogs are'} ready to chase the fox.` : `${one ? `${x.dogs[0].name} is` : 'Your dogs are'} ${x.dogs.some(isGrownDog) ? 'too hungry' : 'too small'} to chase the fox.`)
    setText(family, news(x))
    setText(bowl, `${Math.ceil(x.bowl)} of ${bowlSize(x)} bones in the bowl. A dog eats one a day`)
    setText(fill, `Fill the bowl (${count(x.stock.bones, 'bone')})`)
  }
  return {
    ...s,
    show() {
      s.show()
      holdTaps()
      s.el.scrollTop = 0
    },
    hide() {
      if (editing) on.editing(false)
      if (editing || asking) known = ''
      editing = asking = null
      s.hide()
    },
    update,
  }
}
