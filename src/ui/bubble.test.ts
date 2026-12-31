// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createBubble } from './bubble'

let root: HTMLElement
const FREE = { left: 12, right: 768, top: 12, bottom: 288 }
const [WIDE, HIGH] = [240, 40]
beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  // jsdom lays nothing out, so the size is given.
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(WIDE)
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HIGH)
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})
const el = () => root.querySelector<HTMLElement>('.bubble')!
const box = () => {
  const [left, top] = el().style.transform.match(/-?[\d.]+/g)!.map(Number)
  return { left, top, right: left + WIDE, bottom: top + HIGH }
}

test('it stands over the head, and goes after 4 seconds', () => {
  const b = createBubble(root)
  expect(el().hidden).toBe(true)
  b.say('Hello, Ana!')
  b.place({ x: 400, y: 200 }, FREE)
  expect(el().hidden).toBe(false)
  expect(b.showing).toBe(true)
  expect(el().textContent).toBe('Hello, Ana!')
  expect((box().left + box().right) / 2).toBe(400)
  expect(box().bottom).toBeLessThan(200)
  vi.advanceTimersByTime(3999)
  expect(b.showing).toBe(true)
  vi.advanceTimersByTime(1)
  b.place({ x: 400, y: 200 }, FREE)
  expect(el().hidden).toBe(true)
  expect(b.showing).toBe(false)
})
test('it stays in the free part of the screen, and never on the head itself', () => {
  const b = createBubble(root)
  b.say('👩‍👩‍👧‍👧'.repeat(12))
  for (const x of [0, 12, 390, 768, 780])
    for (const y of [0, 12, 40, 150, 288, 300]) {
      b.place({ x, y }, FREE)
      const { left, right, top, bottom } = box()
      expect(left >= FREE.left && right <= FREE.right && top >= FREE.top && bottom <= FREE.bottom, `${x},${y}`).toBe(true)
      if (x >= FREE.left && x <= FREE.right) expect(x > left && x < right && y > top && y < bottom, `on the head at ${x},${y}`).toBe(false)
    }
})
test('with the bird out of sight it hides, and comes back with it', () => {
  const b = createBubble(root)
  b.say('Hi!')
  b.place(null, FREE)
  expect(el().hidden).toBe(true)
  b.place({ x: 300, y: 150 }, FREE)
  expect(el().hidden).toBe(false)
  b.hide()
  b.place({ x: 300, y: 150 }, FREE)
  expect(el().hidden).toBe(true)
})
test('a typed name is text, never page code', () => {
  createBubble(root).say('Hi, <b>x</b>!')
  expect(el().querySelector('b')).toBeNull()
  expect(el().textContent).toBe('Hi, <b>x</b>!')
})
