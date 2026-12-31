import { eggPrice, isRare, lookName } from '../sim/breeds'
import { homeName } from '../sim/cages'
import { CONFIG } from '../sim/config'
import { canSell } from '../sim/trade'
import { capital } from '../sim/words'
import type { Bird, GameState } from '../sim/types'
import { button, count, h, heading, rebuild, screen, setText } from './dom'

export interface SellingEvents {
  sellDroppings(): void
  sellEgg(eggId: string): void
  sellBird(birdId: string): void
  /** The player was asked, and keeps this young bird. */
  keepBird(birdId: string): void
  close(): void
}

export function createSelling(root: HTMLElement, on: SellingEvents) {
  const s = screen(root, 'selling', 'Selling table', on.close)
  const { dropping } = CONFIG.prices
  const note = h('span', { class: 'note' })
  const sell = button('', on.sellDroppings, 'main')
  sell.dataset.step = 'sell'
  const table = h('div', { class: 'rows' })
  s.el.append(heading('Selling table', on.close), h('div', { class: 'item' }, h('div', {}, h('b', {}, `Droppings, ${dropping} coins each `), note), sell), table)

  let known = ''
  let asking: string | null = null
  let state: GameState | null = null

  const askRow = (b: Bird, coins: number) => {
    const done = (act: () => void) => () => {
      asking = null
      act()
      if (state) draw(state)
    }
    return h(
      'div',
      { class: 'sure' },
      h('p', { class: 'warning' }, `Sell ${b.name} for ${count(coins, 'coin')}? You cannot undo this.`),
      h('div', { class: 'choices' }, button(`Yes, sell ${b.name}`, done(() => on.sellBird(b.id)), 'danger'), button(`Keep ${b.name}`, done(() => b.place === 'young' && !b.kept && on.keepBird(b.id)))),
    )
  }
  /** Said only when there is more than one cage. */
  const where = (x: GameState, thing: { id: string }) => {
    const cage = x.cages.find((c) => [...c.birds, ...c.eggs].some((t) => t.id === thing.id))
    return x.cages.length > 1 && cage ? `${capital(homeName(cage.id))}. ` : ''
  }
  const birdRow = (x: GameState, b: Bird) => {
    const sale = canSell(x, b.id)
    if (sale.ok && asking === b.id) return askRow(b, sale.coins)
    const about = h('div', {}, h('b', {}, `${b.name}, ${b.sex}`), h('span', { class: 'note' }, sale.ok ? ` ${where(x, b)}${lookName(b.look)}${isRare(b.look) ? ', a rare color' : ''}` : ` ${sale.reason}`))
    if (!sale.ok) return h('div', { class: 'item' }, about)
    const go = button(
      count(sale.coins, 'coin'),
      () => {
        asking = b.id
        if (state) draw(state)
        table.querySelector<HTMLElement>('.sure .button:last-child')?.focus({ preventScroll: true })
      },
      'main',
    )
    go.dataset.step = `bird:${b.id}`
    go.setAttribute('aria-label', `Sell ${b.name} for ${count(sale.coins, 'coin')}`)
    return h('div', { class: 'item' }, about, go)
  }
  function draw(x: GameState) {
    const eggs = x.cages.flatMap((c) => c.eggs)
    const birds = x.cages.flatMap((c) => c.birds)
    // What can be sold comes first.
    const order = [...birds].sort((a, b) => Number(canSell(x, b.id).ok) - Number(canSell(x, a.id).ok))
    const key = JSON.stringify([asking, eggs.map((e) => e.id), order.map((b) => [b.id, b.name, where(x, b), canSell(x, b.id)])])
    if (key === known) return
    known = key
    const rows = [
      ...eggs.map((e, i) => {
        const go = button(count(eggPrice(e.look), 'coin'), () => on.sellEgg(e.id), 'main')
        go.setAttribute('aria-label', `Sell egg ${i + 1} for ${count(eggPrice(e.look), 'coin')}`)
        return h('div', { class: 'item' }, h('div', {}, h('b', {}, `Egg ${i + 1}`), h('span', { class: 'note' }, ` ${where(x, e)}It will not hatch if you sell it`)), go)
      }),
      ...order.map((b) => birdRow(x, b)),
    ]
    rebuild(s.el, () => table.replaceChildren(...rows))
  }
  return {
    ...s,
    show() {
      asking = null
      if (state) draw(state)
      s.show()
    },
    update(x: GameState) {
      state = x
      const n = x.stock.droppings
      sell.hidden = n === 0
      setText(note, n ? `You have ${n}` : 'Clean up after the birds to collect some')
      setText(sell, count(n * dropping, 'coin'))
      sell.setAttribute('aria-label', `Sell ${count(n, 'dropping')} for ${count(n * dropping, 'coin')}`)
      draw(x)
    },
  }
}
