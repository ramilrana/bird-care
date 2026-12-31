import { homeKind, homeName } from '../sim/cages'
import { itemRefund, ITEMS, owns, theItem } from '../sim/items'
import type { GameState, ItemId } from '../sim/types'
import { askSure, button, count, dropQuestion, h, heading, rebuild, screen, setText } from './dom'

export interface UpgradesEvents {
  buy(cageId: string, id: ItemId): void
  sell(cageId: string, id: ItemId): void
  back(): void
  close(): void
}
/** Things to buy for a cage, beside a view of the whole cage. */
export function createUpgrades(root: HTMLElement, on: UpgradesEvents) {
  let id = 'cage-1'
  const s = screen(root, 'upgrades', 'Upgrades', on.close)
  const coins = h('p', { class: 'coins' })
  const ask = (which: ItemId | null) => {
    for (const r of rows) r.sure.hidden = true
    const row = rows.find((r) => r.item.id === which)
    if (row) askSure(row.sure)
  }
  const rows = ITEMS.map((item) => {
    const buy = button(count(item.coins, 'coin'), () => on.buy(id, item.id), 'main')
    buy.setAttribute('aria-label', `Buy ${item.one} for ${count(item.coins, 'coin')}`)
    buy.dataset.step = `item:${item.id}`
    // Side by side with a way to sell it again, which asks first.
    const there = h('span', { class: 'good' }, 'Yours')
    const coins = count(itemRefund(item.id), 'coin')
    const sell = button('Sell', () => ask(item.id), 'quiet')
    sell.setAttribute('aria-label', `Sell ${theItem(item.id)} for ${coins}`)
    const have = h('span', { class: 'two' }, there, sell)
    const sure = h('div', { class: 'sure' }, h('p', { class: 'warning' }, `Sell ${theItem(item.id)} for ${coins}?`), h('div', { class: 'choices' }, button('Yes, sell', () => (dropQuestion(sure, sell), on.sell(id, item.id)), 'danger'), button('Keep it', () => dropQuestion(sure, sell))))
    sure.hidden = true
    have.hidden = true
    return { item, buy, have, sure, el: h('div', { class: 'item', 'data-item': item.id }, h('div', {}, h('b', {}, item.name), h('span', { class: 'note' }, item.effect)), buy, have) }
  })
  const head = heading('Upgrades', on.close)
  const back = button('', on.back, 'quiet')
  s.el.append(head, coins, ...rows.flatMap((r) => [r.el, r.sure]), back)
  return {
    ...s,
    open(cageId: string) {
      id = cageId
      ask(null)
      s.show()
      s.el.scrollTop = 0
    },
    update(state: GameState) {
      const cage = state.cages.find((c) => c.id === id)
      if (!cage) return
      setText(head.querySelector('h2')!, state.cages.length > 1 ? `Upgrades, ${homeName(id)}` : 'Upgrades')
      setText(coins, `You have ${count(state.coins, 'coin')}`)
      setText(back, `Back to the ${homeKind(id)}`)
      if (rows.every((r) => r.buy.hidden === owns(cage, r.item.id))) return
      rebuild(s.el, () => {
        for (const r of rows) {
          r.buy.hidden = owns(cage, r.item.id)
          r.have.hidden = !r.buy.hidden
        }
      })
    },
  }
}
