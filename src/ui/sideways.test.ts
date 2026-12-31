// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { createSideways, needsTurning } from './sideways'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
test.each([
  ['a phone held upright', { touch: true, width: 360, height: 590 }, true],
  ['a phone held sideways', { touch: true, width: 780, height: 300 }, false],
  ['a tall, narrow laptop window', { touch: false, width: 500, height: 900 }, false],
  ['an upright tablet', { touch: true, width: 800, height: 1200 }, false],
])('%s', (_, device, turn) => expect(needsTurning(device)).toBe(turn))
test('it asks to turn the phone, and offers to do it where the phone can', () => {
  const turn = vi.fn()
  const s = createSideways(root, { canTurn: true, turn })
  expect(s.el.hidden).toBe(true)
  s.show()
  expect(s.el.hidden).toBe(false)
  expect(root.textContent).toContain('Turn your phone sideways')
  expect(root.textContent).toContain('Your birds are safe')
  root.querySelector('button')!.click()
  expect(turn).toHaveBeenCalledTimes(1)
  s.hide()
  expect(s.el.hidden).toBe(true)
})
test('there is no button on a phone that cannot turn the screen itself', () => {
  createSideways(root, { canTurn: false, turn: vi.fn() }).show()
  expect(root.querySelector('button')).toBeNull()
})
