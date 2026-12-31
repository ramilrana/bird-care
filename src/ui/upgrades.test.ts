// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { buyItem, ITEMS } from '../sim/items'
import { newGame } from '../sim/newGame'
import { ITEM_IDS } from '../sim/types'
import { createUpgrades } from './upgrades'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const label = (b: Element) => b.getAttribute('aria-label') ?? b.textContent ?? ''
const button = (name: RegExp) => {
  const all = [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(label(b)))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const setUp = () => {
  const on = { buy: vi.fn(), sell: vi.fn(), back: vi.fn(), close: vi.fn() }
  const panel = createUpgrades(root, on)
  const s = newGame('girl')
  panel.update(s)
  panel.open('cage-1')
  return { on, panel, s }
}
const rows = () => [...root.querySelectorAll<HTMLElement>('[data-item]')]

test('every item is listed in order with what it does and its price', () => {
  setUp()
  expect(rows().map((r) => r.dataset.item)).toEqual([...ITEM_IDS])
  ITEMS.forEach((item, i) => {
    expect(rows()[i].textContent).toContain(item.name)
    expect(rows()[i].textContent).toContain(item.effect)
    expect(rows()[i].textContent).toContain(`${item.coins} coins`)
  })
  expect(root.textContent).toContain('You have 500 coins')
})
test('a price button buys that item for this cage', () => {
  const { on } = setUp()
  button(/^Buy a swing for 150 coins$/).click()
  expect(on.buy).toHaveBeenCalledExactlyOnceWith('cage-1', 'swing')
})
test('a bought item says so, cannot be bought again, and the keyboard stays in the window', () => {
  const { panel, s } = setUp()
  const buy = button(/^Buy a ladder/)
  buy.focus()
  buyItem(s, 'cage-1', 'ladder')
  panel.update(s)
  const row = root.querySelector('[data-item="ladder"]')!
  expect(row.textContent).toContain('Yours')
  expect([...row.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')).map((b) => b.getAttribute('aria-label'))).toEqual(['Sell the ladder for 50 coins'])
  expect(root.textContent).toContain('You have 400 coins')
  expect(document.activeElement?.closest('.upgrades')).toBeTruthy()
  expect(document.activeElement?.closest('[hidden]')).toBeNull()
})
test('the window goes back to the cage, and Escape closes it', () => {
  const { on } = setUp()
  button(/^Back to the cage/).click()
  expect(on.back).toHaveBeenCalledOnce()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  expect(on.close).toHaveBeenCalledOnce()
})
