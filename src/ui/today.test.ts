// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { ALL_LOOKS } from '../sim/album'
import { did, swapGoal, takeGoal } from '../sim/goals'
import { takeGift } from '../sim/gift'
import { newGame } from '../sim/newGame'
import { createHud } from './hud'
import { createToday } from './today'

const DAY = 20_000
let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent ?? ''
const all = (name: RegExp) => [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(nameOf(b)))
const button = (name: RegExp) => {
  const found = all(name)
  if (found.length !== 1) throw new Error(`${found.length} buttons match ${name}`)
  return found[0]
}
const setUp = () => {
  const s = newGame('girl')
  const on = { gift: vi.fn(), take: vi.fn(), swap: vi.fn(), close: vi.fn() }
  const p = createToday(root, on)
  p.show()
  p.update(s, DAY)
  return { s, on, p }
}

test('the gift can be taken, and then the next one is named', () => {
  const { s, on, p } = setUp()
  button(/^Take your gift: 50 coins$/).click()
  expect(on.gift).toHaveBeenCalledTimes(1)
  takeGift(s, DAY)
  p.update(s, DAY)
  expect(all(/gift/)).toEqual([])
  expect(root.textContent).toContain('Come back tomorrow for 10 food')
  // Midnight comes while the window is open.
  p.update(s, DAY + 1)
  button(/^Take your gift: 10 food$/)
})
test('three goals show how far they are, and can be swapped', () => {
  const { s, on, p } = setUp()
  did(s, 'pet', 3)
  p.update(s, DAY)
  const rows = [...root.querySelectorAll('.goal')]
  expect(rows).toHaveLength(3)
  expect(rows[1].textContent).toContain('Pet a bird 5 times')
  expect(rows[1].textContent).toContain('3 of 5')
  expect(rows[1].textContent).toContain('+50 coins')
  expect(rows[1].querySelector<HTMLElement>('.meter i')!.style.width).toBe('60%')
  button(/^Another goal instead of: Clean 3 times$/).click()
  expect(on.swap).toHaveBeenCalledWith('clean3')
})
test('a finished goal offers its coins instead', () => {
  const { s, on, p } = setUp()
  did(s, 'feed', 5)
  p.update(s, DAY)
  expect(all(/instead of: Fill a feeder/)).toEqual([])
  button(/^Take 50 coins for: Fill a feeder 5 times$/).click()
  expect(on.take).toHaveBeenCalledWith('feed5')
})
test('the album shows every color by species, found or not', () => {
  const { s, p } = setUp()
  expect(root.textContent).toContain('Sticker album, 2 of 18')
  expect(root.querySelectorAll('.sticker')).toHaveLength(18)
  expect(root.querySelectorAll('.sticker.found')).toHaveLength(2)
  expect([...root.querySelectorAll('.today h4')].map((x) => x.textContent)).toEqual(['Lovebirds', 'Budgies', 'Cockatiels', 'Conures', 'African greys', 'Macaws'])
  const violet = [...root.querySelectorAll('.sticker')].find((x) => x.textContent!.startsWith('Violet'))!
  expect(violet.querySelector('img')!.alt).toBe('Not found yet')
  s.album.push('lovebird-violet')
  p.update(s, DAY)
  expect(root.textContent).toContain('Sticker album, 3 of 18')
  expect(root.querySelectorAll('.sticker.found')).toHaveLength(3)
  s.album = [...ALL_LOOKS]
  p.update(s, DAY)
  expect(root.textContent).toContain('Sticker album is full!')
})
test('nothing is made again when nothing changed, and the keyboard keeps its place', () => {
  const { s, p } = setUp()
  const swap = button(/instead of: Clean/)
  swap.focus()
  const before = [...root.querySelectorAll('.today *')]
  did(s, 'pet')
  p.update(s, DAY)
  expect([...root.querySelectorAll('.today *')]).toEqual(before)
  did(s, 'feed', 5)
  p.update(s, DAY)
  expect(nameOf(document.activeElement!)).toMatch(/instead of: Clean/)
})
test('the top bar begins with Today, and counts what waits', () => {
  const openToday = vi.fn()
  const hud = createHud(root, new Proxy({ openToday }, { get: (t, k) => (k === 'openToday' ? t.openToday : vi.fn()) }) as unknown as Parameters<typeof createHud>[1])
  const s = newGame('girl')
  hud.show()
  hud.update(s, [], undefined, 2)
  expect(nameOf(root.querySelector('.status button')!)).toBe('Today (2)')
  const today = button(/^Today/)
  expect(today.classList.contains('waiting')).toBe(true)
  today.click()
  expect(openToday).toHaveBeenCalledTimes(1)
  hud.update(s, [], undefined, 0)
  expect(nameOf(today)).toBe('Today')
  expect(today.classList.contains('waiting')).toBe(false)
})

test('after a press the keyboard is on the goal that came, not on Close', () => {
  const { s, on, p } = setUp()
  on.swap.mockImplementation((id) => (swapGoal(s, id), p.update(s, DAY)))
  on.take.mockImplementation((id) => (takeGoal(s, id), p.update(s, DAY)))
  on.gift.mockImplementation(() => (takeGift(s, DAY), p.update(s, DAY)))
  const row = () => [...root.querySelectorAll('.goal')].indexOf(document.activeElement!.closest('.goal')!)
  const press = (b: HTMLElement) => (b.focus(), b.click())
  press(button(/instead of: Clean/))
  expect(row()).toBe(2)
  did(s, 'pet', 5)
  p.update(s, DAY)
  press(button(/^Take 50 coins for: Pet/))
  expect(row()).toBe(1)
  press(button(/^Take your gift/))
  expect(row()).toBe(0)
})
