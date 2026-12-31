import { expect, test, vi } from 'vitest'
import { createInstall } from './install'

const page = () => new EventTarget()
const ask = () => Object.assign(new Event('beforeinstallprompt', { cancelable: true }), { prompt: vi.fn(async () => ({ outcome: 'accepted' })) })

test('the browser is kept from asking by itself, and asked when the player wants', async () => {
  const w = page()
  const i = createInstall(w, { agent: 'Android', installed: false, touchPoints: 5 })
  expect(i.how()).toBe('none')
  const e = ask()
  w.dispatchEvent(e)
  expect(e.defaultPrevented).toBe(true)
  expect(i.how()).toBe('ask')
  await i.ask()
  expect(e.prompt).toHaveBeenCalledOnce()
  // One offer can be used once.
  expect(i.how()).toBe('none')
})
test('on an iPhone or iPad the player does it by hand', () => {
  expect(createInstall(page(), { agent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0)', installed: false, touchPoints: 5 }).how()).toBe('by hand')
  expect(createInstall(page(), { agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', installed: false, touchPoints: 5 }).how()).toBe('by hand')
  expect(createInstall(page(), { agent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', installed: false, touchPoints: 0 }).how()).toBe('none')
})
test('nothing is offered once it is on the home screen', () => {
  const w = page()
  expect(createInstall(w, { agent: 'iPhone', installed: true, touchPoints: 5 }).how()).toBe('none')
  const i = createInstall(w, { agent: 'Android', installed: false, touchPoints: 5 })
  w.dispatchEvent(ask())
  w.dispatchEvent(new Event('appinstalled'))
  expect(i.how()).toBe('none')
})

test('it tells when the offer comes, is used, and is gone', async () => {
  const w = page()
  const i = createInstall(w, { agent: 'Android', installed: false, touchPoints: 5 })
  const seen: string[] = []
  i.onChange(() => seen.push(i.how()))
  w.dispatchEvent(ask())
  await i.ask()
  w.dispatchEvent(ask())
  w.dispatchEvent(new Event('appinstalled'))
  expect(seen).toEqual(['ask', 'none', 'ask', 'none'])
})

test('nothing is offered to someone who already has the Android app', async () => {
  const w = page()
  const i = createInstall(w, { agent: 'Android', installed: false, touchPoints: 5, apps: async () => [{ platform: 'play', id: 'dev.pages.birdcaregarden' }] })
  const changed = vi.fn()
  i.onChange(changed)
  w.dispatchEvent(ask())
  await new Promise((r) => setTimeout(r))
  expect(changed).toHaveBeenCalled()
  expect(i.how()).toBe('none')
})
test('a browser that cannot say which apps there are still offers it', async () => {
  const w = page()
  const i = createInstall(w, { agent: 'Android', installed: false, touchPoints: 5, apps: () => Promise.reject(new Error('no')) })
  w.dispatchEvent(ask())
  await new Promise((r) => setTimeout(r))
  expect(i.how()).toBe('ask')
})
