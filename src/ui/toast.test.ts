// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { createToast } from './toast'

let toast: ReturnType<typeof createToast>
beforeEach(() => {
  vi.useFakeTimers()
  document.body.innerHTML = '<div id="ui"></div>'
  toast = createToast(document.querySelector('#ui')!)
})
afterEach(() => void vi.useRealTimers())
const shown = () => (document.querySelector('.toast.on')?.textContent ?? '')

test('news that came just before reading waits until the book is closed', () => {
  toast.show('Kiwi has died.', true, 6000)
  vi.advanceTimersByTime(300)
  toast.hold(true)
  expect(shown()).toBe('')
  vi.advanceTimersByTime(60_000)
  toast.hold(false)
  expect(shown()).toBe('Kiwi has died.')
  vi.advanceTimersByTime(7000)
  expect(shown()).toBe('')
})
test('news that waited behind other news is kept too', () => {
  toast.show('Pip is grown up.', false, 6000)
  toast.show('Kiwi has died.', true, 6000)
  toast.hold(true)
  toast.hold(false)
  expect(shown()).toBe('Pip is grown up.')
  vi.advanceTimersByTime(3000)
  expect(shown()).toBe('Kiwi has died.')
})
test('news already read, and small messages, do not come back', () => {
  toast.show('Kiwi has died.', true, 6000)
  vi.advanceTimersByTime(4000)
  toast.hold(true)
  toast.hold(false)
  expect(shown()).toBe('')
  toast.show('Added 2 bones.')
  toast.hold(true)
  toast.hold(false)
  expect(shown()).toBe('')
})
test('a message that comes while reading is shown afterwards', () => {
  toast.hold(true)
  toast.show('Saved.')
  expect(shown()).toBe('')
  toast.hold(false)
  expect(shown()).toBe('Saved.')
})
