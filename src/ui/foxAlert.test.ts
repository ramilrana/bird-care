// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { createFoxAlert } from './foxAlert'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const setUp = () => {
  const on = { go: vi.fn(), shoot: vi.fn() }
  return { on, alert: createFoxAlert(root, on) }
}
const visit = (left: number | null, hits = 0) => ({ cageId: 'cage-1', left, hits, guarded: 0, out: 0 })
const bar = () => root.querySelector<HTMLElement>('.fox button.alert')!

test('nothing shows without a fox', () => {
  const { alert } = setUp()
  alert.update(null, 0, true)
  expect(root.querySelector('.fox')!.hasAttribute('hidden')).toBe(true)
})
test('it says the fox is coming, then counts down', () => {
  const { alert } = setUp()
  alert.update(visit(null), 0, true)
  expect(bar().textContent).toContain('The fox is coming to cage 1!')
  alert.update(visit(0.68), 0, true)
  expect(bar().textContent).toContain('Fox at cage 1! 1:42')
  alert.update(visit(0.0066), 0, true)
  expect(bar().textContent).toContain('0:01')
  alert.update(null, 0, true)
  expect(root.querySelector('.fox')!.hasAttribute('hidden')).toBe(true)
})
test('the arrow points to the fox', () => {
  const { alert } = setUp()
  const turn = () => root.querySelector<HTMLElement>('.fox .arrow')!.style.transform
  alert.update(visit(0.5), Math.PI / 2, true)
  expect(turn()).toBe('rotate(90deg)')
  alert.update(visit(0.5), -Math.PI / 4, true)
  expect(turn()).toBe('rotate(-45deg)')
})
test('tapping it closes the window, and the Shoot button is only there without one', () => {
  const { alert, on } = setUp()
  alert.update(visit(0.5), 0, false)
  bar().click()
  expect(on.go).toHaveBeenCalledOnce()
  const shoot = root.querySelector<HTMLElement>('.shoot')!
  expect(shoot.hidden).toBe(true)
  expect(root.querySelector<HTMLElement>('.aim')!.hidden).toBe(true)
  alert.update(visit(0.5), 0, true)
  expect(shoot.hidden).toBe(false)
  shoot.dispatchEvent(new Event('pointerdown', { bubbles: true }))
  expect(on.shoot).toHaveBeenCalledOnce()
})
test('the countdown is not read out every second', () => {
  const { alert } = setUp()
  alert.update(visit(0.5), 0, true)
  expect(bar().closest('[aria-live]')).toBeNull()
  expect(bar().getAttribute('aria-label')).toBe('Fox at cage 1! Go to it')
  alert.update(visit(null), 0, true)
  expect(bar().getAttribute('aria-label')).toBe('The fox is coming to cage 1! Go to it')
})
test('it names the cage the fox is at', () => {
  const { alert } = setUp()
  alert.update({ ...visit(0.68), cageId: 'cage-3' }, 0, true)
  expect(bar().textContent).toContain('Fox at cage 3! 1:42')
  expect(bar().getAttribute('aria-label')).toBe('Fox at cage 3! Go to it')
})
