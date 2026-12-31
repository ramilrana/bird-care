// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { createSettings } from './settings'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const events = () => ({ quality: vi.fn(), restart: vi.fn(), sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile: vi.fn(), close: vi.fn() })
const slider = () => root.querySelector<HTMLInputElement>('input[type=range]')!
const toggle = () => [...root.querySelectorAll('button')].find((b) => /^Sound is/.test(b.textContent!))!

test('settings show the volume, and changing it is told at once', () => {
  const on = events()
  createSettings(root, on, 'low', { volume: 0.4, muted: false }).show()
  expect(slider().value).toBe('40')
  expect(slider().getAttribute('aria-label')).toBe('Volume')
  slider().value = '80'
  slider().dispatchEvent(new Event('input'))
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.8, muted: false }, false)
  // Letting go lets the player hear how loud it is.
  slider().dispatchEvent(new Event('change'))
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.8, muted: false }, true)
})
test('one button turns the sound off and on, and keeps the volume', () => {
  const on = events()
  createSettings(root, on, 'low', { volume: 0.4, muted: false }).show()
  expect(toggle().textContent).toBe('Sound is on')
  toggle().click()
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.4, muted: true }, true)
  expect(toggle().textContent).toBe('Sound is off')
  toggle().click()
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.4, muted: false }, true)
})
test('volume zero is off, and turning it on again brings the last volume back', () => {
  const on = events()
  createSettings(root, on, 'low', { volume: 0.4, muted: false }).show()
  // The slider passes everything in between on its way down.
  for (const v of ['20', '5', '0']) {
    slider().value = v
    slider().dispatchEvent(new Event('input'))
  }
  slider().dispatchEvent(new Event('change'))
  expect(toggle().textContent).toBe('Sound is off')
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.4, muted: true }, true)
  toggle().click()
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.4, muted: false }, true)
  expect(slider().value).toBe('40')
})
test('a remembered volume of zero is shown as off', () => {
  const on = events()
  createSettings(root, on, 'low', { volume: 0, muted: false }).show()
  expect(toggle().textContent).toBe('Sound is off')
  toggle().click()
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.7, muted: false }, true)
})
test('on an iPhone the player is told how to bring the game along', () => {
  createSettings(root, events(), 'low', undefined, false, { how: () => 'by hand', ask: async () => {}, onChange: () => {} }).show()
  const hint = [...root.querySelectorAll<HTMLElement>('.note')].find((p) => /Add to Home Screen/.test(p.textContent!))!
  expect(hint.hidden).toBe(false)
  expect(hint.textContent).toMatch(/Save to a file.*Load from a file/)
})
test('moving the slider turns the sound back on', () => {
  const on = events()
  createSettings(root, on, 'low', { volume: 0.4, muted: true }).show()
  slider().value = '50'
  slider().dispatchEvent(new Event('input'))
  expect(on.sound).toHaveBeenLastCalledWith({ volume: 0.5, muted: false }, false)
  expect(toggle().textContent).toBe('Sound is on')
})
