// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newBird } from '../sim/breeding'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import { createCagePanel } from './cagePanel'
import { createNamesPanel } from './namesPanel'
import { createNestPanel } from './nestPanel'
import { createSelling } from './selling'

/** The fox can take a bird while any window is open. */
let root: HTMLElement
let s: GameState
let kiwi: ReturnType<typeof newBird>
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
  kiwi = newBird(s, { sex: 'male', look: 'lovebird-green', place: 'young', grown: true, gifted: false, ageDays: 5 })
  kiwi.name = 'Kiwi'
  s.cages[0].birds.push(kiwi)
})
const take = (id: string) => (s.cages[0].birds = s.cages[0].birds.filter((b) => b.id !== id))
const button = (name: RegExp) => {
  const b = [...root.querySelectorAll<HTMLButtonElement>('button')].find((x) => !x.closest('[hidden]') && name.test(x.getAttribute('aria-label') ?? x.textContent ?? ''))
  if (!b) throw new Error(`No button ${name}`)
  return b
}
const stillInside = () => {
  expect(document.activeElement?.closest('.panel')).toBeTruthy()
  expect(document.activeElement?.closest('[hidden]')).toBeNull()
}

test('while it is being renamed', () => {
  const rename = vi.fn()
  const panel = createNamesPanel(root, { rename, move: vi.fn(), back: vi.fn(), close: vi.fn() })
  panel.update(s)
  panel.open('cage-1')
  button(/^Rename Kiwi/).click()
  expect(root.querySelector('input')).toBeTruthy()
  take(kiwi.id)
  panel.update(s)
  expect(root.querySelector('input')).toBeNull()
  expect(root.textContent).not.toContain('Kiwi')
  expect(rename).not.toHaveBeenCalled()
  stillInside()
})
test('while the question to sell it is open', () => {
  const sellBird = vi.fn()
  const panel = createSelling(root, { sellDroppings: vi.fn(), sellEgg: vi.fn(), sellBird, keepBird: vi.fn(), close: vi.fn() })
  panel.update(s)
  panel.show()
  button(/^Sell Kiwi/).click()
  expect(root.textContent).toContain('You cannot undo this')
  take(kiwi.id)
  panel.update(s)
  expect(root.textContent).not.toContain('Kiwi')
  expect(root.textContent).not.toContain('You cannot undo this')
  stillInside()
})
test('while its medicine button has the keyboard', () => {
  const panel = createCagePanel(root, { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() })
  kiwi.sickDays = 0
  panel.update(s)
  panel.open('cage-1')
  panel.update(s)
  button(/^Kiwi is sick/).focus()
  take(kiwi.id)
  panel.update(s)
  expect(root.textContent).not.toContain('Kiwi')
  stillInside()
})
test('when it was the mother, the nest box says what to do', () => {
  const panel = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() })
  s.cages[0].eggs = (['male', 'female'] as const).map((sex, i) => ({ id: `egg-${i + 40}`, sex, look: 'lovebird-green', progress: 0.5 }))
  panel.update(s)
  panel.open('cage-1')
  take('bird-2')
  panel.update(s)
  expect(root.textContent).toContain('Pip needs a mate.')
  expect(root.textContent).toContain('Egg 1')
  stillInside()
})
