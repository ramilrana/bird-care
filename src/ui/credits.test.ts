// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import type { Credit } from '../credits/credits'
import { createCredits } from './credits'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const list: Credit[] = [
  { group: 'Animals', what: 'Fox', title: 'Fox one', by: 'Maker <b>x</b>', url: 'https://example.org/fox', license: 'CC BY 4.0', licenseUrl: 'https://example.org/by', changed: 'Made smaller.' },
  { group: 'Sounds', what: 'Coins', by: 'Someone', license: 'CC0' },
]
test('every maker is named with the work, the license and what was changed', () => {
  createCredits(root, { back: vi.fn(), close: vi.fn() }, list).show()
  expect(root.textContent).toContain('Maker <b>x</b>')
  expect(root.textContent).toContain('Made smaller.')
  const links = [...root.querySelectorAll('a')]
  expect(links.map((a) => a.getAttribute('href'))).toEqual(['https://example.org/fox', 'https://example.org/by'])
  // The game stays open behind them.
  for (const a of links) expect([a.target, a.rel]).toEqual(['_blank', 'noopener'])
  expect([...root.querySelectorAll('h3')].map((x) => x.textContent)).toEqual(['For parents', 'Animals', 'Sounds'])
})
test('parents read what the game does not do', () => {
  createCredits(root, { back: vi.fn(), close: vi.fn() }, list).show()
  expect(root.textContent).toMatch(/no advertisements/i)
  expect(root.textContent).toMatch(/collects nothing/i)
  expect(root.textContent).toMatch(/stays on this device/i)
})
test('it goes back to the settings', () => {
  const back = vi.fn()
  createCredits(root, { back, close: vi.fn() }, list).show()
  ;[...root.querySelectorAll('button')].find((b) => b.textContent === 'Back')!.click()
  expect(back).toHaveBeenCalledOnce()
})
