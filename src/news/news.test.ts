// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { screen } from '../ui/dom'
import { createNews } from '../ui/news'
import { createSettings } from '../ui/settings'
import { afterStart, NEWS, newsFor } from './news'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const press = (name: RegExp) => [...root.querySelectorAll('button')].find((b) => !b.closest('[hidden]') && name.test(b.textContent!))!.click()

test('someone with an older game sees the news once', () => {
  expect(newsFor(null, true)).toEqual(NEWS.lines)
  expect(newsFor('some earlier version', true)).toEqual(NEWS.lines)
  expect(newsFor(NEWS.id, true)).toBeNull()
})
test('to someone new nothing is new', () => expect(newsFor(null, false)).toBeNull())
test('the news is short', () => {
  expect(NEWS.lines.length).toBeGreaterThanOrEqual(1)
  expect(NEWS.lines.length).toBeLessThanOrEqual(5)
  for (const l of NEWS.lines) expect(l.length, l).toBeLessThanOrEqual(60)
})
test('after Continue comes the news, then what happened while away, then the garden', () => {
  const none = { over: false, news: false, away: false }
  expect(afterStart({ ...none, news: true, away: true })).toBe('news')
  expect(afterStart({ ...none, away: true })).toBe('away')
  expect(afterStart(none)).toBeNull()
  expect(afterStart({ over: true, news: true, away: true })).toBe('over')
})
test('the window shows every line, and goes on with one button', () => {
  const on = { close: vi.fn() }
  createNews(root, on, NEWS.lines).show()
  for (const l of NEWS.lines) expect(root.textContent).toContain(l)
  press(/^Let's go$/)
  expect(on.close).toHaveBeenCalledOnce()
})
test('the settings can open it again', () => {
  const news = vi.fn()
  createSettings(root, new Proxy({ news }, { get: (t, k) => (k in t ? t[k as 'news'] : () => {}) }) as any, 'low').show()
  press(/^What's new$/)
  expect(news).toHaveBeenCalledOnce()
})
test('one press of Escape closes one window', () => {
  const away = vi.fn()
  const news = createNews(root, { close: () => (news.hide(), next.show()) }, NEWS.lines)
  const next = screen(root, 'away', 'Away', away)
  news.show()
  const press = (repeat = false) => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', repeat, cancelable: true }))
  press()
  expect(news.el.hidden).toBe(true)
  // Nor does a key that is held down.
  press(true)
  expect(away).not.toHaveBeenCalled()
  press()
  expect(away).toHaveBeenCalledOnce()
})
