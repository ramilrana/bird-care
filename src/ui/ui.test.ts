// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import { createAwaySummary } from './awaySummary'
import { createCagePanel } from './cagePanel'
import { createChoose } from './choose'
import { createGameOver } from './gameOver'
import { alertsFor, createHud } from './hud'
import { loadProblem } from './loadProblem'
import { createNotices } from './notices'
import { createSelling } from './selling'
import { createSettings } from './settings'
import { createSupplies } from './supplies'

let root: HTMLElement
const button = (name: RegExp) => {
  const all = [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const shown = () => [...root.querySelectorAll('button')].filter((b) => !b.closest('[hidden]')).map((b) => b.textContent)
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})

test('choosing a boy and first person starts that game', () => {
  const start = vi.fn()
  createChoose(root, { start, preview: vi.fn() }, 'Ana').show()
  button(/^Boy$/).click()
  button(/^1st person$/).click()
  button(/^Start/).click()
  expect(start).toHaveBeenCalledWith('boy', 'first', 'Ana')
  expect(button(/^Boy$/).getAttribute('aria-pressed')).toBe('true')
  expect(button(/^Girl$/).getAttribute('aria-pressed')).toBe('false')
})
test('the top bar shows coins and the day', () => {
  const hud = createHud(root, { openCage: vi.fn(), openNest: vi.fn(), openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  hud.update(newGame('girl'))
  hud.show()
  expect(root.textContent).toContain('500 coins')
  expect(root.textContent).toContain('Day 1')
})
test('alerts say what each cage needs, most urgent first', () => {
  const s = newGame('girl')
  expect(alertsFor(s)).toEqual([])
  s.cages[0].feeder = 1
  expect(alertsFor(s).map((a) => a.text)).toEqual(['Cage 1: food is running low'])
  s.cages[0].feeder = 0
  s.cages[0].bottle = 0.5
  s.cages[0].birds[1].health = 40
  s.cages[0].droppings = 6
  expect(alertsFor(s).map((a) => a.text)).toEqual(['Cage 1: Mango is unwell', 'Cage 1: food is empty', 'Cage 1: water is running low', 'Cage 1: needs cleaning'])
})
test('the Clean button counts the floor and the basket', () => {
  const s = newGame('girl')
  Object.assign(s.cages[0], { droppings: 4, basket: 8 })
  const on = new Proxy({}, { get: () => vi.fn() }) as Parameters<typeof createCagePanel>[1]
  const p = createCagePanel(root, on)
  p.open('cage-1')
  p.update(s)
  button(/^Clean \(12\)$/)
})
test('tapping an alert opens that cage', () => {
  const openCage = vi.fn()
  const hud = createHud(root, { openCage, openNest: vi.fn(), openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
  const s = newGame('girl')
  s.cages[0].feeder = 0
  hud.update(s)
  hud.show()
  button(/food is empty/).click()
  expect(openCage).toHaveBeenCalledWith('cage-1')
})
test('the cage panel shows both birds, then one after a death', () => {
  const panel = createCagePanel(root, { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() })
  const s = newGame('girl')
  Object.assign(s.cages[0].birds[0], { hunger: 81.4, thirst: 72, happiness: 63, health: 54 })
  panel.open('cage-1')
  panel.update(s)
  expect([...root.querySelectorAll('[data-bird="bird-1"] [role=meter]')].map((m) => [m.getAttribute('aria-label'), m.getAttribute('aria-valuenow')])).toEqual([
    ['Pip hunger', '81'],
    ['Pip thirst', '72'],
    ['Pip happiness', '63'],
    ['Pip health', '54'],
  ])
  expect(root.querySelectorAll('[data-bird]')).toHaveLength(2)
  s.cages[0].birds.pop()
  panel.update(s)
  expect(root.querySelectorAll('[data-bird]')).toHaveLength(1)
})
test('cage buttons call their actions and keep their place while values change', () => {
  const on = { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() }
  const panel = createCagePanel(root, on)
  const s = newGame('girl')
  panel.open('cage-1')
  panel.update(s)
  const feed = button(/^Feed/)
  feed.focus()
  s.cages[0].feeder = 2
  panel.update(s)
  expect(document.activeElement).toBe(feed)
  s.cages[0].birds[0].sickDays = 0
  panel.update(s)
  for (const n of [/^Feed/, /^Water/, /^Play/, /^Clean/, /^Medicine/, /^Nest/, /^Names/, /^Upgrades/, /^Pip is sick/, /^Pet Pip$/, /^Close/]) button(n).click()
  const { go, bringIn, shop, sellHome, ...here } = on
  for (const f of Object.values(here)) expect(f).toHaveBeenCalledTimes(1)
  // With one cage that has birds in it, nothing leads away.
  for (const f of [go, bringIn, shop, sellHome]) expect(f).not.toHaveBeenCalled()
  expect(on.feed).toHaveBeenCalledWith('cage-1')
})
test('a sick bird comes first in the alerts, and is named only once', () => {
  const s = newGame('girl')
  const [pip, mango] = s.cages[0].birds
  s.cages[0].feeder = 0
  Object.assign(pip, { sickDays: 0, health: 40 })
  expect(alertsFor(s).map((a) => a.text)).toEqual(['Cage 1: Pip is sick', 'Cage 1: food is empty'])
  mango.sickDays = 1
  expect(alertsFor(s)[0].text).toBe('Cage 1: 2 birds are sick')
})
test('only a sick bird can be given medicine, and the button goes when it is well', () => {
  const on = { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() }
  const panel = createCagePanel(root, on)
  const s = newGame('girl')
  const [pip] = s.cages[0].birds
  // A chick can be sick too.
  s.cages[0].birds.push({ ...pip, id: 'bird-3', name: 'Kiwi', grown: false, place: 'young', sickDays: 0 })
  panel.open('cage-1')
  panel.update(s)
  expect(shown().filter((t) => /medicine/.test(t))).toHaveLength(1)
  expect(root.querySelector('[data-bird="bird-3"] h3')!.textContent).toMatch(/sick/)
  expect(root.querySelector('[data-bird="bird-1"] h3')!.textContent).not.toMatch(/sick/)
  // The birds keep their places when one falls sick.
  expect([...root.querySelectorAll('[data-bird]')].map((e) => e.getAttribute('data-bird'))).toEqual(['bird-1', 'bird-2', 'bird-3'])
  const give = button(/^Kiwi is sick. Give medicine \(1\)$/)
  expect(give.textContent).toBe('Kiwi is sick. Give medicine (1)')
  // Above the birds, because the lower part of a phone's window is under the other buttons.
  expect(give.compareDocumentPosition(root.querySelector('[data-bird]')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  give.focus()
  give.click()
  expect(on.medicine).toHaveBeenCalledWith('bird-3')
  s.cages[0].birds[2].sickDays = null
  panel.update(s)
  expect(shown().join()).not.toMatch(/medicine/)
  expect(root.contains(document.activeElement)).toBe(true)
})
test('the cage window shows how much a second feeder holds', () => {
  const panel = createCagePanel(root, { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() })
  const s = newGame('girl')
  Object.assign(s.cages[0], { items: ['feeder2'], feeder: 8 })
  panel.open('cage-1')
  panel.update(s)
  expect(root.textContent).toContain('Feeder 8 of 8. Water 4 of 4.')
})
test('the shop sells medicine one at a time', () => {
  const buy = vi.fn()
  const shop = createSupplies(root, { buy, takeHelp: vi.fn(), takeMate: vi.fn(), buyDog: vi.fn(), buyCage: vi.fn(), buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() })
  shop.update(newGame('girl'))
  shop.show()
  expect(root.textContent).toContain('Cures one sick bird')
  button(/^Buy 1 medicine for 60 coins/).click()
  expect(buy).toHaveBeenCalledWith('medicine')
})
test('the return summary names sick birds', () => {
  const summary = createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() })
  summary.show({ realMs: 3_600_000, gameDays: 0.2, feederEmpty: false, bottleEmpty: false, hungry: [], thirsty: [], sick: ['Pip'], bowlEmpty: false, droppings: 0, hatched: [], hatchedIn: [], grown: [], stickers: [], dogsGrown: [], pupWaits: null })
  expect(root.textContent).toContain('Pip is sick.')
  expect(root.textContent).not.toContain('Your birds are fine')
  expect(button(/^Visit the birds/)).toBeTruthy()
})
test('nothing from later stages is offered yet', () => {
  const panel = createCagePanel(root, { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() })
  panel.open('cage-1')
  panel.update(newGame('girl'))
  expect(shown().join()).not.toMatch(/egg|incubator/i)
})
test('bird names are shown as text, never as page code', () => {
  const panel = createCagePanel(root, { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() })
  const s = newGame('girl')
  s.cages[0].birds[0].name = '<img src=x onerror=alert(1)>'
  panel.open('cage-1')
  panel.update(s)
  expect(root.querySelector('img')).toBeNull()
  expect(root.textContent).toContain('<img')
})
test("the shop sells supplies and shows the neighbor's help only when it is needed", () => {
  const buy = vi.fn()
  const takeHelp = vi.fn()
  const shop = createSupplies(root, { buy, takeHelp, takeMate: vi.fn(), buyDog: vi.fn(), buyCage: vi.fn(), buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() })
  const s = newGame('girl')
  shop.update(s)
  shop.show()
  button(/Buy 10 food for 20 coins/).click()
  expect(buy).toHaveBeenCalledWith('food')
  expect(shown().join()).not.toMatch(/neighbor/i)
  s.coins = 3
  Object.assign(s.stock, { food: 0, water: 0 })
  Object.assign(s.cages[0], { feeder: 0, bottle: 0 })
  shop.update(s)
  button(/neighbor/i).click()
  expect(takeHelp).toHaveBeenCalled()
})
test('the selling table shows what the droppings are worth', () => {
  const sell = vi.fn()
  const table = createSelling(root, { sellDroppings: sell, sellEgg: vi.fn(), sellBird: vi.fn(), keepBird: vi.fn(), close: vi.fn() })
  const s = newGame('girl')
  s.stock.droppings = 6
  table.update(s)
  table.show()
  button(/Sell 6 droppings for 60 coins/).click()
  expect(sell).toHaveBeenCalled()
})
test('the return summary tells you what ran out', () => {
  const goFeed = vi.fn()
  const away = createAwaySummary(root, { goFeed, close: vi.fn() })
  away.show({ realMs: 26 * 3_600_000, gameDays: 5, feederEmpty: true, bottleEmpty: false, hungry: ['Pip', 'Mango'], thirsty: [], sick: [], bowlEmpty: false, droppings: 7, hatched: [], hatchedIn: [], grown: [], stickers: [], dogsGrown: [], pupWaits: null })
  expect(root.textContent).toContain('You were away for 1 day 2 hours')
  expect(root.textContent).toContain('The feeder is empty. Pip and Mango are hungry.')
  expect(root.textContent).not.toContain('water')
  button(/feed/i).click()
  expect(goFeed).toHaveBeenCalled()
})
test('game over shows how the run went', () => {
  const restart = vi.fn()
  const over = createGameOver(root, { restart })
  over.update({ ...newGame('girl'), day: 34.6, coinsEarned: 1860, over: true })
  over.show()
  expect(root.textContent).toMatch(/Days survived\s*34/)
  expect(root.textContent).toMatch(/Coins earned\s*1,860/)
  button(/Start again/).click()
  expect(restart).toHaveBeenCalled()
})
test('starting over from settings asks first', () => {
  const restart = vi.fn()
  const quality = vi.fn()
  const settings = createSettings(root, { restart, quality, sound: vi.fn(), fullScreen: vi.fn(), credits: vi.fn(), news: vi.fn(), saveFile: vi.fn(), loadFile: vi.fn(), close: vi.fn() }, 'medium')
  settings.show()
  expect(button(/^Medium/).getAttribute('aria-pressed')).toBe('true')
  button(/^Low/).click()
  expect(quality).toHaveBeenCalledWith('low')
  button(/^Start over$/).click()
  expect(restart).not.toHaveBeenCalled()
  button(/^Yes, start over$/).click()
  expect(restart).toHaveBeenCalledTimes(1)
})
test('important notices stay until read, and none replaces another', () => {
  const notices = createNotices(root)
  notices.add('The game cannot save here.')
  notices.add('An older save was loaded.')
  notices.add('The game cannot save here.')
  expect([...root.querySelectorAll('.notice p')].map((p) => p.textContent)).toEqual(['The game cannot save here.', 'An older save was loaded.'])
  root.querySelector<HTMLButtonElement>('.notice button')!.click()
  expect([...root.querySelectorAll('.notice p')].map((p) => p.textContent)).toEqual(['An older save was loaded.'])
})
test('Escape closes an open window wherever the focus is, and only then', () => {
  const close = vi.fn()
  const table = createSelling(root, { sellDroppings: vi.fn(), sellEgg: vi.fn(), sellBird: vi.fn(), keepBird: vi.fn(), close })
  const escape = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  escape()
  expect(close).not.toHaveBeenCalled()
  table.show()
  ;(document.activeElement as HTMLElement).blur()
  escape()
  expect(close).toHaveBeenCalledTimes(1)
  table.hide()
  escape()
  expect(close).toHaveBeenCalledTimes(1)
})
test.each([
  [new Error('Error creating WebGL context.'), true, /3D/],
  [new TypeError('Failed to fetch'), true, /connection/],
  [new Error('boom'), false, /connection/],
  [new Error('models/girl.glb has no "walk" animation'), true, /went wrong/],
])('a loading problem is explained: %s', (e, online, says) => {
  expect(loadProblem(e, online)).toMatch(says)
})
test('the cage window always has a medicine button, and offers to buy some when a bird is sick and none is left', () => {
  const on = { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() }
  const panel = createCagePanel(root, on)
  const s = newGame('girl')
  panel.open('cage-1')
  panel.update(s)
  button(/^Medicine \(1\)$/).click()
  expect(on.treat).toHaveBeenCalledWith('cage-1')
  s.stock.medicine = 0
  panel.update(s)
  button(/^Medicine \(0\)$/)
  s.cages[0].birds[1].sickDays = 0
  panel.update(s)
  // The price is always shown before coins are spent.
  button(/^Mango is sick. Buy medicine, 60 coins$/).click()
  expect(on.medicine).toHaveBeenCalledWith('bird-2')
  button(/^Buy medicine, 60 coins$/)
})
test('the most urgent need comes first, whichever cage it is in', () => {
  const s = newGame('girl')
  const [first] = s.cages
  s.cages.push({ ...structuredClone(first), id: 'cage-3' }, { ...structuredClone(first), id: 'cage-4' })
  s.cages[0].droppings = 6
  s.cages[1].feeder = 0
  s.cages[1].birds[0].thirst = 30
  s.cages[2].birds[0].sickDays = 0
  s.cages[2].birds[0].name = 'Kiwi'
  expect(alertsFor(s).map((a) => [a.cageId, a.text])).toEqual([
    ['cage-4', 'Cage 4: Kiwi is sick'],
    ['cage-3', 'Cage 3: Pip is thirsty'],
    ['cage-3', 'Cage 3: food is empty'],
    ['cage-1', 'Cage 1: needs cleaning'],
  ])
})

test('without touch or mouse, each grown bird has a Pet button', () => {
  const pet = vi.fn()
  const on = new Proxy({ pet }, { get: (t, k) => (k === 'pet' ? t.pet : vi.fn()) }) as unknown as Parameters<typeof createCagePanel>[1]
  const s = newGame('girl')
  s.cages[0].birds[0].grown = false
  const p = createCagePanel(root, on)
  p.open('cage-1')
  p.update(s)
  expect(root.querySelectorAll('.button.keys')).toHaveLength(1)
  button(/^Pet Mango$/).click()
  expect(pet).toHaveBeenCalledWith('bird-2')
  // A chick that grew up gets one too.
  s.cages[0].birds[0].grown = true
  p.update(s)
  expect(root.querySelectorAll('.button.keys')).toHaveLength(2)
})
