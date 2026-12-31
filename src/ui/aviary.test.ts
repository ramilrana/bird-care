// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import { createAwaySummary } from './awaySummary'
import { createCagePanel } from './cagePanel'
import { createFoxAlert } from './foxAlert'
import { alertsFor, createHud, whereIs } from './hud'
import { createIncubatorPanel } from './incubatorPanel'
import { createMovePanel } from './movePanel'
import { createNamesPanel } from './namesPanel'
import { createNestPanel } from './nestPanel'
import { createSelling } from './selling'
import { createSupplies } from './supplies'
import { createUpgrades } from './upgrades'

let root: HTMLElement
let s: GameState
const text = () => root.textContent!
const named = (name: RegExp) => [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
/** Cage 1 with the first pair, an aviary with two macaws, and an empty aviary. */
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
  const [first] = s.cages
  const rio = first.birds.map((b, i) => ({ ...b, id: `bird-${20 + i}`, name: ['Rio', 'Sol'][i], breed: 'macaw' as const, look: 'macaw-scarlet', original: false }))
  s.cages.push({ ...structuredClone(first), id: 'aviary-2', birds: rio }, { ...structuredClone(first), id: 'aviary-3', birds: [] })
})
/** The question that is asked now, if any. */
const asked = () => root.querySelector('.sure:not([hidden]) p')?.textContent ?? ''
const title = () => root.querySelector('h2')!.textContent
const cage = (id: string) => {
  const fn = () => vi.fn()
  const panel = createCagePanel(root, { feed: fn(), water: fn(), play: fn(), clean: fn(), nest: fn(), names: fn(), medicine: fn(), treat: fn(), pet: vi.fn(), upgrades: fn(), go: fn(), bringIn: fn(), shop: fn(), sellHome: fn(), close: fn() })
  panel.open(id)
  panel.update(s)
}

test('the window of an aviary says so', () => {
  cage('aviary-2')
  expect(title()).toBe('Aviary 2: 2 of 6 macaws')
  root.replaceChildren()
  cage('aviary-3')
  expect(title()).toBe('Aviary 3: empty')
  expect(text()).toContain('This aviary is empty.')
})
test('every other window names the aviary too', () => {
  const back = vi.fn()
  const close = vi.fn()
  const names = createNamesPanel(root, { rename: () => true, move: vi.fn(), back, close })
  names.open('aviary-2')
  names.update(s)
  expect(title()).toBe('Birds, aviary 2')
  expect(named(/^Back to the aviary$/)).toHaveLength(1)
  root.replaceChildren()
  const nest = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back, close })
  s.cages[1].droppings = 7
  nest.open('aviary-2')
  nest.update(s)
  expect(title()).toBe('Nest box, aviary 2')
  expect(text()).toContain('The aviary needs cleaning before the pair will lay.')
  root.replaceChildren()
  const up = createUpgrades(root, { buy: vi.fn(), sell: vi.fn(), back, close })
  s.cages[1].items = ['swing']
  up.open('aviary-2')
  up.update(s)
  expect(title()).toBe('Upgrades, aviary 2')
  expect(text()).toContain('Yours')
  root.replaceChildren()
  const move = createMovePanel(root, { move: vi.fn(), back, close })
  move.open({ birdId: 'bird-20' })
  move.update(s)
  expect(text()).toContain('Macaws need an aviary.')
  expect(named(/^Move Rio to aviary 3$/)).toHaveLength(1)
  root.replaceChildren()
  const selling = createSelling(root, { sellDroppings: vi.fn(), sellEgg: vi.fn(), sellBird: vi.fn(), keepBird: vi.fn(), close })
  selling.update(s)
  expect(text()).toContain('Aviary 2. Scarlet macaw')
})
test('news and warnings name it', () => {
  s.cages[1].feeder = 0
  expect(alertsFor(s, ['cage-1', 'aviary-2']).map((a) => a.text)).toEqual(['Aviary 2: food is empty', 'New chicks in cage 1 and aviary 2!'])
  expect(alertsFor(s, ['aviary-2', 'aviary-3']).at(-1)!.text).toBe('New chicks in aviaries 2 and 3!')
  expect(alertsFor(s, ['aviary-2']).at(-1)).toMatchObject({ cageId: 'aviary-2', text: 'New chicks in aviary 2! Look in the nest' })
  expect(whereIs(s, 'bird-20', 'Rio')).toBe('Rio (aviary 2)')
  createFoxAlert(root, { go: vi.fn(), shoot: vi.fn() }).update({ cageId: 'aviary-2', left: 0.68, hits: 0, guarded: 0, out: 0 }, 0, true)
  expect(text()).toContain('Fox at aviary 2! 1:42')
  createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() }).show({ realMs: 1e6, gameDays: 1, feederEmpty: true, bottleEmpty: false, feederCages: ['cage-1', 'aviary-2'], hungry: [], thirsty: [], sick: [], bowlEmpty: false, droppings: 0, hatched: [], hatchedIn: [], grown: [], stickers: [], dogsGrown: [], pupWaits: null })
  expect(text()).toContain('The feeder is empty in cage 1 and aviary 2.')
  const hud = createHud(root, { openCage: vi.fn(), openNest: vi.fn(), openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  hud.setSpot('aviary-2')
  expect(text()).toContain('Open aviary')
})
test('the shop sells aviaries, and says what to do when every place is taken', () => {
  const buyCage = vi.fn()
  const shop = createSupplies(root, { buy: vi.fn(), takeHelp: vi.fn(), takeMate: vi.fn(), buyDog: vi.fn(), buyCage, buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() })
  shop.show()
  shop.update(s)
  named(/^Buy aviary 4 for 3,500 coins$/)[0].click()
  expect(buyCage).toHaveBeenCalledWith('aviary')
  named(/^Buy cage 4 for 1,000 coins$/)[0].click()
  expect(buyCage).toHaveBeenLastCalledWith('cage')
  expect(text()).toContain('Two African grey eggs')
  for (const n of [4, 5, 6]) s.cages.push({ ...structuredClone(s.cages[2]), id: `cage-${n}` })
  shop.update(s)
  expect(named(/^Buy (aviary|cage)/)).toEqual([])
  expect(text()).toContain('There is no free place. Sell an empty one first.')
})
test('an upgrade is sold only after a question', () => {
  const sell = vi.fn()
  const up = createUpgrades(root, { buy: vi.fn(), sell, back: vi.fn(), close: vi.fn() })
  s.cages[0].items = ['swing', 'covers']
  up.open('cage-1')
  up.update(s)
  expect(named(/^Sell the /)).toHaveLength(2)
  named(/^Sell the swing for 75 coins$/)[0].click()
  expect(sell).not.toHaveBeenCalled()
  expect(asked()).toBe('Sell the swing for 75 coins?')
  // The keyboard is on the safe answer.
  expect(document.activeElement!.textContent).toBe('Keep it')
  named(/^Keep it$/)[0].click()
  expect(asked()).toBe('')
  named(/^Sell the rain covers for 150 coins$/)[0].click()
  named(/^Yes, sell$/)[0].click()
  expect(sell).toHaveBeenCalledWith('cage-1', 'covers')
  // Another cage starts without a question.
  named(/^Sell the swing/)[0].click()
  up.open('aviary-2')
  up.update(s)
  expect(asked()).toBe('')
})
test('an empty home can be sold from its window, after a question, but not the first cage', () => {
  const sellHome = vi.fn()
  const fn = () => vi.fn()
  const panel = createCagePanel(root, { feed: fn(), water: fn(), play: fn(), clean: fn(), nest: fn(), names: fn(), medicine: fn(), treat: fn(), pet: vi.fn(), upgrades: fn(), go: fn(), bringIn: fn(), shop: fn(), sellHome, close: fn() })
  panel.open('aviary-3')
  panel.update(s)
  named(/^Sell it for 1,750 coins$/)[0].click()
  expect(sellHome).not.toHaveBeenCalled()
  expect(asked()).toBe('Sell aviary 3 for 1,750 coins?')
  named(/^Yes, sell$/)[0].click()
  expect(sellHome).toHaveBeenCalledWith('aviary-3')
  panel.open('aviary-2')
  panel.update(s)
  expect(named(/^Sell it/)).toEqual([])
  s.cages[0].birds = []
  panel.open('cage-1')
  panel.update(s)
  expect(named(/^Sell it/)).toEqual([])
})

// --- From the review
const emptyWindow = (id: string) => {
  const fn = () => vi.fn()
  const panel = createCagePanel(root, { feed: fn(), water: fn(), play: fn(), clean: fn(), nest: fn(), names: fn(), medicine: fn(), treat: fn(), pet: vi.fn(), upgrades: fn(), go: fn(), bringIn: fn(), shop: fn(), sellHome: fn(), close: fn() })
  panel.open(id)
  panel.update(s)
  return panel
}
test('while a home is being sold, only the question can be tapped', () => {
  emptyWindow('aviary-3')
  const labels = () => named(/./).filter((b) => !b.closest('.aside')).map((b) => b.textContent).filter((t) => !/Close|‹|›/.test(t!))
  named(/^Sell it/)[0].click()
  expect(labels()).toEqual(['Yes, sell', 'Keep it'])
  named(/^Keep it$/)[0].click()
  expect(labels()).toContain('Feed (10)')
  expect(document.activeElement!.textContent).toMatch(/^Sell it/)
})
test('a home that cannot be sold says why', () => {
  s.fox.visit = { cageId: 'aviary-3', left: 0.5, hits: 0, guarded: 0, out: 0.1 }
  emptyWindow('aviary-3')
  expect(text()).toContain('Chase the fox away first.')
  expect(named(/^Sell it/)).toEqual([])
})
test('a bird is asked in only when one can come', () => {
  emptyWindow('aviary-3')
  expect(named(/^Move a bird in$/)).toHaveLength(1)
  root.replaceChildren()
  s.cages[1].birds = []
  emptyWindow('aviary-3')
  expect(named(/^Move a bird in$/)).toEqual([])
})
test('the nest gives only advice that can be followed', () => {
  s.cages.splice(2)
  s.cages.push({ ...structuredClone(s.cages[0]), id: 'cage-3', birds: [] })
  const rio = s.cages[1].birds[0]
  for (let i = 0; i < 4; i++) s.cages[1].birds.push({ ...rio, id: `bird-3${i}`, name: `M${i}`, place: 'young', grown: i === 0 })
  const nest = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() })
  nest.open('aviary-2')
  nest.update(s)
  expect(text()).not.toContain('Move two')
  expect(text()).toContain('There is no room for two eggs. Sell the young as they grow up to make room.')
  expect(named(/^Move M0 to another aviary$/)).toHaveLength(1)
})
test('the shop writes big prices with a comma, and a grey has no "common color"', () => {
  s.cages[1].birds = [{ ...s.cages[1].birds[0], breed: 'africanGrey', look: 'african-grey' }]
  const shop = createSupplies(root, { buy: vi.fn(), takeHelp: vi.fn(), takeMate: vi.fn(), buyDog: vi.fn(), buyCage: vi.fn(), buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() })
  s.incubator = { eggs: null }
  s.raised = ['conure']
  shop.update(s)
  expect(text()).toContain('each sells for 1,900 coins')
  expect(text()).toContain('A grown African grey')
  expect(text()).not.toContain('African grey in a common color')
})
test('the incubator says which kind of home is still needed', () => {
  s.incubator = { eggs: null }
  const panel = createIncubatorPanel(root, { shop: vi.fn(), close: vi.fn() })
  panel.update(s)
  expect(text()).toContain('You also need an empty cage for the chicks.')
  s.cages.push({ ...structuredClone(s.cages[2]), id: 'cage-4' })
  panel.update(s)
  expect(text()).not.toContain('need')
  s.raised = ['conure']
  s.cages.splice(2, 1)
  panel.update(s)
  expect(text()).toContain('Big parrots need an empty aviary.')
})
