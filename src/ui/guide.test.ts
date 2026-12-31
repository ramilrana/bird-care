// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { startGuide } from '../sim/guide'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import { createGuide, homeToVisit } from './guide'

let root: HTMLElement
let s: GameState
const setUp = (touch = true) => {
  const on = { skip: vi.fn(), done: vi.fn() }
  return { on, guide: createGuide(root, on, touch) }
}
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
  startGuide(s)
})
const card = () => root.querySelector<HTMLElement>('.guide')!
const text = () => card().textContent!
const button = (name: RegExp) => [...card().querySelectorAll('button')].find((b) => !b.hidden && name.test(b.textContent!))

test('it tells where to go, with an arrow, and what to press there', () => {
  const { guide } = setUp()
  guide.update(s, null, Math.PI / 2)
  expect(text()).toContain('Walk to the cage and press "Open cage".')
  expect(card().querySelector<HTMLElement>('.arrow')!.style.transform).toBe('rotate(90deg)')
  s.guide!.shift()
  guide.update(s, 'cage', 0)
  expect(text()).toContain('Press Feed')
  expect(card().querySelector<HTMLElement>('.arrow')!.hidden).toBe(true)
  // The button itself is outlined, by the style sheet.
  expect(root.dataset.guide).toBe('feed')
  guide.update(s, null, 0)
  expect(text()).toContain('Open the cage again')
  expect(root.dataset.guide).toBe('')
})
test('selling sends the player out of the cage window and to the table', () => {
  const { guide } = setUp()
  s.guide = ['sell', 'end']
  guide.update(s, 'cage', 0)
  expect(text()).toContain('Press Close')
  guide.update(s, null, 0.3)
  expect(text()).toContain('Walk to the selling table')
  guide.update(s, 'selling', 0)
  expect(text()).toContain('green button')
})
test('in an empty cage it does not ask for a button that is not there', () => {
  const { guide } = setUp()
  s.guide = ['play', 'end']
  s.cages.push({ ...s.cages[0], id: 'cage-2' })
  s.cages[0] = { ...s.cages[0], birds: [] }
  guide.update(s, 'cage', 0, 'cage-1')
  expect(text()).toContain('Go to a cage with birds')
  expect(root.dataset.guide).toBe('')
  guide.update(s, 'cage', 0, 'cage-2')
  expect(text()).toContain('Press Play')
})
test('the arrow leads to the nearest home with birds', () => {
  const at = (id: string) => ({ 'cage-1': 0, 'cage-2': -3, 'cage-3': -6 })[id]!
  s.cages.push({ ...s.cages[0], id: 'cage-2' }, { ...s.cages[0], id: 'cage-3' })
  expect(homeToVisit(s, 0.9, at)).toBe('cage-1')
  s.cages[0] = { ...s.cages[0], birds: [] }
  expect(homeToVisit(s, 0.9, at)).toBe('cage-2')
  expect(homeToVisit({ ...s, cages: s.cages.slice(0, 1) }, 0.9, at)).toBe('cage-1')
})
test('a laptop is told about its keys', () => {
  const { guide } = setUp(false)
  guide.update(s, null, 0)
  expect(text()).toContain('Walk to the cage and press E.')
})
test('it can be skipped, and the last card is closed with a button', () => {
  const { guide, on } = setUp()
  guide.update(s, null, 0)
  button(/^Skip tips$/)!.click()
  expect(on.skip).toHaveBeenCalledOnce()
  s.guide = ['end']
  guide.update(s, null, 0)
  expect(text()).toContain('lay eggs')
  expect(button(/^Skip tips$/)).toBeUndefined()
  button(/^Got it$/)!.click()
  expect(on.done).toHaveBeenCalledOnce()
})
test('it is out of the way when it is done, for the fox, after the game, and in other windows', () => {
  const { guide } = setUp()
  const hidden = () => card().hidden
  guide.update(s, 'book', 0)
  expect(hidden()).toBe(true)
  guide.update(s, null, 0)
  expect(hidden()).toBe(false)
  guide.update({ ...s, fox: { comesOn: 1, visit: { cageId: 'cage-1', left: null, hits: 0, guarded: 0, out: 0 } } }, null, 0)
  expect(hidden()).toBe(true)
  guide.update({ ...s, over: true }, null, 0)
  expect(hidden()).toBe(true)
  guide.update({ ...s, guide: null }, 'cage', 0)
  expect(hidden()).toBe(true)
  expect(root.dataset.guide).toBe('')
  guide.update(null, null, 0)
  expect(hidden()).toBe(true)
})
