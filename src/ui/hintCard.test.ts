// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { hintsFor, type Hint } from '../sim/hints'
import { newGame } from '../sim/newGame'
import { BREED_IDS, ITEM_IDS, type GameState } from '../sim/types'
import { createCagePanel } from './cagePanel'
import { createDogPanel } from './dogPanel'
import { createHintCard } from './hintCard'
import { alertsFor, createHud } from './hud'
import { outline } from './outline'
import { createSelling } from './selling'
import { createSettings } from './settings'
import { createSupplies } from './supplies'
import { createUpgrades } from './upgrades'

let root: HTMLElement
let s: GameState
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
})
/** Listens to everything a window can ask for. */
const any = () => new Proxy({}, { get: () => () => {} }) as any
const named = (name: RegExp) => [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(b.textContent!))
const hint = (more: Partial<Hint> = {}): Hint => ({ key: 'sell', text: 'Sell them.', urgent: false, go: { panel: 'selling', step: 'sell' }, ...more })
const card = () => {
  const on = { go: vi.fn(), keep: vi.fn(), later: vi.fn() }
  return { on, card: createHintCard(root, on), el: root.querySelector<HTMLElement>('.hint')! }
}

test('the card says what to do, leads there, and can be put off', () => {
  const { on, card: c, el } = card()
  expect(el.hidden).toBe(true)
  const h = hint()
  c.update(h)
  expect(el.hidden).toBe(false)
  expect(el.textContent).toContain('Best thing to do now')
  expect(el.textContent).toContain('Sell them.')
  named(/^Show me$/)[0].click()
  expect(on.go).toHaveBeenCalledWith(h)
  named(/^Not now$/)[0].click()
  expect(on.later).toHaveBeenCalledWith('sell')
  c.update(null)
  expect(el.hidden).toBe(true)
})
test('what is urgent cannot be put off, a young bird can be kept, and waiting leads nowhere', () => {
  const { on, card: c } = card()
  c.update(hint({ urgent: true }))
  expect(named(/^Not now$|^Keep$/)).toEqual([])
  c.update(hint({ key: 'grown:bird-7', keep: 'bird-7' }))
  expect(named(/^Not now$/)).toEqual([])
  named(/^Keep$/)[0].click()
  expect(on.keep).toHaveBeenCalledWith('bird-7')
  c.update(hint({ key: 'wait', go: null }))
  expect(named(/^Show me$/)).toEqual([])
  expect(named(/^Not now$/)).toHaveLength(1)
})
test('only the button that is asked for is outlined, also after a list is made again', () => {
  const shop = createSupplies(root, any())
  shop.update(s)
  shop.show()
  outline(root, 'buy:food')
  expect(root.querySelectorAll('.hinted')).toHaveLength(1)
  expect(root.querySelector('.hinted')!.getAttribute('aria-label')).toBe('Buy 10 food for 20 coins')
  outline(root, 'mate:cage-1')
  expect(root.querySelectorAll('.hinted')).toHaveLength(0)
  s.cages[0].birds.pop()
  shop.update(s)
  outline(root, 'mate:cage-1')
  expect(root.querySelector('.hinted')!.getAttribute('aria-label')).toContain('mate for Pip')
  outline(root, null)
  expect(root.querySelectorAll('.hinted')).toHaveLength(0)
})

/** Opens the window a hint leads to, and gives the button it is about. */
function follow(key: string, newChicks: string[] = []) {
  root.replaceChildren()
  const h = hintsFor(s, { newChicks, near: 'cage-1' }).find((x) => x.key === key)
  if (!h?.go) throw new Error(`no way for ${key}: ${hintsFor(s, { newChicks, near: 'cage-1' }).map((x) => x.key)}`)
  const { panel, cageId = 'cage-1', step } = h.go
  if (panel === 'cage') {
    const p = createCagePanel(root, any())
    p.open(cageId)
    p.update(s)
  } else if (panel === 'upgrades') {
    const p = createUpgrades(root, any())
    p.open(cageId)
    p.update(s)
  } else {
    const p = (panel === 'shop' ? createSupplies : panel === 'dog' ? createDogPanel : createSelling)(root, any())
    p.update(s)
    p.show()
    p.update(s)
  }
  outline(root, step!)
  const found = [...root.querySelectorAll('.hinted')].filter((b) => !b.closest('[hidden]'))
  expect(found, key).toHaveLength(1)
  return found[0].getAttribute('aria-label') ?? found[0].textContent
}
test('every hint finds its button in the window it leads to', () => {
  const [c] = s.cages
  Object.assign(c, { feeder: 0, bottle: 0, droppings: 6 })
  c.birds[0].sickDays = 0
  c.birds[1].happiness = 10
  expect(follow('medicine:cage-1')).toMatch(/Medicine/)
  expect(follow('feed:cage-1')).toMatch(/^Feed/)
  expect(follow('water:cage-1')).toMatch(/^Water/)
  expect(follow('clean:cage-1')).toMatch(/^Clean/)
  expect(follow('play:cage-1')).toMatch(/^Play/)
  s.stock.food = 0
  expect(follow('feed:cage-1')).toBe('Buy 10 food for 20 coins')
  s.coins = 0
  s.stock.droppings = 12
  expect(follow('feed:cage-1')).toMatch(/^Sell 12 droppings/)
  expect(follow('sell')).toMatch(/^Sell 12 droppings/)
  s.stock.droppings = 0
  expect(follow('feed:cage-1')).toMatch(/^Clean/)
  c.droppings = 0
  expect(follow('feed:cage-1')).toMatch(/neighbor/)
  Object.assign(s, { dogs: [{ id: 'dog-90', name: 'Buddy', sex: 'male', born: false, ageDays: 24, food: 5, kept: false }], bowl: 0 })
  s.stock.bones = 3
  expect(follow('dog')).toMatch(/^Fill the bowl/)
  const kiwi = { ...c.birds[1], id: 'bird-9', name: 'Kiwi', original: false, place: 'young' as const }
  c.birds.push(kiwi)
  expect(follow('grown:bird-9')).toBe('Sell Kiwi for 300 coins')
})
test('so does every hint about buying', () => {
  s.coins = 1e6
  expect(follow('buy:cage')).toBe('Buy cage 2 for 1,000 coins')
  expect(follow('buy:incubator')).toMatch(/incubator/)
  expect(follow('buy:dog')).toMatch(/dog/)
  for (const id of ITEM_IDS) expect(follow(`buy:item:${id}:cage-1`)).toMatch(/^Buy /)
  s.cages.push({ ...structuredClone(s.cages[0]), id: 'cage-2', birds: [] }, { ...structuredClone(s.cages[0]), id: 'aviary-3', birds: [] })
  s.incubator = { eggs: null }
  s.raised = ['lovebird']
  for (const breed of BREED_IDS.slice(1)) {
    expect(follow(`buy:eggs:${breed}`)).toMatch(/^Buy two .* eggs/)
    s.raised.push(breed)
  }
  s.raised = ['lovebird', 'budgie', 'cockatiel', 'conure']
  s.cages.pop()
  expect(follow('buy:aviary')).toBe('Buy aviary 3 for 3,500 coins')
  s.cages[0].birds.pop()
  expect(follow('mate:cage-1')).toMatch(/mate for Pip/)
  s.coins = 0
  s.cages.pop()
  expect(follow('mate:cage-1')).toMatch(/free/)
})
test('the warnings leave out what the card says, and are two at most beside it', () => {
  const [c] = s.cages
  Object.assign(c, { feeder: 0, bottle: 0, droppings: 6 })
  c.birds[0].sickDays = 0
  expect(alertsFor(s).map((a) => a.hint)).toEqual(['medicine:cage-1', 'feed:cage-1', 'water:cage-1', 'clean:cage-1'])
  const hud = createHud(root, any())
  const shown = () => [...root.querySelectorAll('.alerts button')].map((b) => b.textContent)
  hud.update(s)
  expect(shown()).toHaveLength(3)
  hud.update(s, [], 'medicine:cage-1')
  expect(shown()).toEqual(['Cage 1: food is empty', 'Cage 1: water is empty'])
})
test('hints can be turned off in the settings', () => {
  const set = vi.fn()
  createSettings(root, any(), 'low', undefined, false, undefined, { on: true, set }).show()
  const [b] = named(/^Hints are on$/)
  expect(b.getAttribute('aria-pressed')).toBe('true')
  b.click()
  expect(set).toHaveBeenLastCalledWith(false)
  expect(named(/^Hints are off$/)).toHaveLength(1)
  b.click()
  expect(set).toHaveBeenLastCalledWith(true)
})

// --- From the review
const tap = (b: HTMLElement) => b.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
test('a double tap does not answer the next question too', () => {
  vi.useFakeTimers()
  const { on, card: c } = card()
  c.update(hint({ key: 'grown:bird-7', keep: 'bird-7' }))
  vi.advanceTimersByTime(600)
  tap(named(/^Keep$/)[0])
  c.update(hint({ key: 'grown:bird-8', keep: 'bird-8' }))
  vi.advanceTimersByTime(200)
  tap(named(/^Keep$/)[0])
  expect(on.keep.mock.calls).toEqual([['bird-7']])
  vi.advanceTimersByTime(400)
  c.update(hint({ key: 'grown:bird-8', keep: 'bird-8', text: 'newer words' }))
  tap(named(/^Keep$/)[0])
  expect(on.keep.mock.calls).toEqual([['bird-7'], ['bird-8']])
  vi.useRealTimers()
})
test('a window scrolls to its button only when the card led there, never by itself', () => {
  const scroll = vi.fn()
  HTMLElement.prototype.scrollIntoView = scroll
  for (const id of ['bird-8', 'bird-9']) s.cages[0].birds.push({ ...s.cages[0].birds[0], id, name: id, original: false, place: 'young' })
  const table = createSelling(root, any())
  table.update(s)
  table.show()
  outline(root, 'bird:bird-8')
  table.update({ ...s, cages: [{ ...s.cages[0], birds: s.cages[0].birds.slice(0, 3) }] })
  outline(root, 'bird:bird-8')
  expect(root.querySelectorAll('.hinted')).toHaveLength(1)
  expect(scroll).not.toHaveBeenCalled()
  outline(root, 'bird:bird-8', true)
  expect(scroll).toHaveBeenCalledOnce()
})
test('keeping a bird at the selling table is remembered too', () => {
  s.cages[0].birds.push({ ...s.cages[0].birds[0], id: 'bird-9', name: 'Kiwi', original: false, place: 'young' })
  const keep = vi.fn()
  const table = createSelling(root, { sellDroppings: vi.fn(), sellEgg: vi.fn(), sellBird: vi.fn(), keepBird: keep, close: vi.fn() })
  table.update(s)
  table.show()
  root.querySelector<HTMLElement>('[data-step="bird:bird-9"]')!.click()
  named(/^Keep Kiwi$/)[0].click()
  expect(keep).toHaveBeenCalledWith('bird-9')
})
test('the way to make room ends at the button that sells the empty home', () => {
  s.incubator = { eggs: null }
  s.raised = ['lovebird', 'budgie', 'cockatiel', 'conure']
  while (s.cages.length < 6) s.cages.push({ ...structuredClone(s.cages[0]), id: `cage-${s.cages.length + 1}` })
  s.cages[3].birds = []
  expect(follow('room:africanGrey')).toMatch(/^Sell it for/)
})
