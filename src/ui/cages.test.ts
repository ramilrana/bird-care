// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import type { Bird, GameState } from '../sim/types'
import { createAwaySummary } from './awaySummary'
import { createCagePanel } from './cagePanel'
import { createHud, whereIs } from './hud'
import { createIncubatorPanel } from './incubatorPanel'
import { createMovePanel } from './movePanel'
import { createNamesPanel } from './namesPanel'
import { createNestPanel } from './nestPanel'
import { createSelling } from './selling'
import { createSupplies } from './supplies'
import { createUpgrades } from './upgrades'

let root: HTMLElement
let s: GameState
const named = (name: RegExp) => [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
const button = (name: RegExp) => {
  const all = named(name)
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const text = () => root.textContent!
const bird = (over: Partial<Bird>): Bird => ({ ...newGame('girl').cages[0].birds[0], original: false, place: 'young', ...over })
/** Cage 1 with Pip and Mango, cage 2 with two budgies, and cage 3 empty. */
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
  const cage = (n: number, birds: Bird[]) => ({ ...structuredClone(s.cages[0]), id: `cage-${n}`, birds })
  const budgie = { breed: 'budgie', look: 'budgie-blue', place: 'parent' } as const
  s.cages.push(cage(2, [bird({ ...budgie, id: 'bird-10', name: 'Kiwi' }), bird({ ...budgie, id: 'bird-11', name: 'Sunny', sex: 'female' })]), cage(3, []))
})
const cagePanel = () => {
  const on = { feed: vi.fn(), water: vi.fn(), play: vi.fn(), clean: vi.fn(), nest: vi.fn(), names: vi.fn(), medicine: vi.fn(), treat: vi.fn(), pet: vi.fn(), upgrades: vi.fn(), go: vi.fn(), bringIn: vi.fn(), shop: vi.fn(), sellHome: vi.fn(), close: vi.fn() }
  return { on, panel: createCagePanel(root, on) }
}

test('arrows go round the cages, and every button acts on the one shown', () => {
  const { on, panel } = cagePanel()
  panel.open('cage-2')
  panel.update(s)
  expect(root.querySelector('h2')!.textContent).toBe('Cage 2: 2 of 6 budgies')
  expect(text()).toContain('Kiwi')
  expect(text()).not.toContain('Pip')
  button(/^Next home$/).click()
  expect(on.go).toHaveBeenLastCalledWith('cage-3')
  button(/^Home before$/).click()
  expect(on.go).toHaveBeenLastCalledWith('cage-1')
  button(/^Feed/).click()
  button(/^Medicine/).click()
  expect(on.feed).toHaveBeenCalledWith('cage-2')
  expect(on.treat).toHaveBeenCalledWith('cage-2')
  panel.open('cage-3')
  panel.update(s)
  button(/^Next home$/).click()
  expect(on.go).toHaveBeenLastCalledWith('cage-1')
})
test('with one cage there are no arrows', () => {
  const { panel } = cagePanel()
  s.cages.splice(1)
  panel.open('cage-1')
  panel.update(s)
  expect(named(/home/i)).toEqual([])
  expect(root.querySelector('h2')!.textContent).toContain('Cage 1')
})
test('an empty cage says what can be done with it', () => {
  const { on, panel } = cagePanel()
  panel.open('cage-3')
  panel.update(s)
  expect(text()).toContain('This cage is empty.')
  expect(named(/^(Play|Medicine|Nest|Names)/)).toEqual([])
  button(/^Move a bird in$/).click()
  expect(on.bringIn).toHaveBeenCalledWith('cage-3')
  button(/^Buy eggs at the shop$/).click()
  expect(on.shop).toHaveBeenCalled()
  // Birds come, and it is a cage like the others.
  s.cages[2].birds = [bird({ id: 'bird-20', name: 'Echo' })]
  panel.update(s)
  expect(named(/^Move a bird in$/)).toEqual([])
  button(/^Play/)
})
const warm = (progress = 0.2) => {
  const egg = (id: string, sex: 'male' | 'female') => ({ id, sex, look: 'cockatiel-grey', progress: 0 })
  s.incubator = { eggs: { breed: 'cockatiel', cageId: 'cage-3', progress, pair: [egg('egg-30', 'male'), egg('egg-31', 'female')] } }
}
test('a cage kept for chicks says so, and offers nothing else', () => {
  const { panel } = cagePanel()
  warm()
  panel.open('cage-3')
  panel.update(s)
  expect(text()).toContain('This cage waits for the two cockatiels in the incubator.')
  expect(named(/^(Move a bird in|Buy eggs)/)).toEqual([])
})

test('a bird can be moved from the names and the nest window, once there is another cage', () => {
  const move = vi.fn()
  const names = createNamesPanel(root, { rename: () => true, move, back: vi.fn(), close: vi.fn() })
  names.open('cage-1')
  names.update(s)
  button(/^Move Pip to another cage$/).click()
  expect(move).toHaveBeenCalledWith('bird-1')
  s.cages[0].birds[0].grown = false
  names.update(s)
  expect(named(/^Move Pip/)).toEqual([])
  s.cages.splice(1)
  names.update(s)
  expect(named(/^Move/)).toEqual([])
  names.hide()
  root.replaceChildren()
  const nest = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move, back: vi.fn(), close: vi.fn() })
  s = { ...s, cages: [...s.cages, { ...structuredClone(s.cages[0]), id: 'cage-2', birds: [] }] }
  s.cages[0].birds.push(bird({ id: 'bird-9', name: 'Echo' }))
  nest.open('cage-1')
  nest.update(s)
  button(/^Move Echo to another cage$/).click()
  expect(move).toHaveBeenLastCalledWith('bird-9')
})
test('choosing a cage for a bird shows why some cannot be chosen', () => {
  const move = vi.fn()
  const panel = createMovePanel(root, { move, back: vi.fn(), close: vi.fn() })
  panel.open({ birdId: 'bird-1' })
  panel.update(s)
  expect(root.querySelector('h2')!.textContent).toBe('Where will Pip live?')
  expect(text()).toContain('Only budgies live there.')
  expect(named(/^Move Pip to cage 2$/)).toEqual([])
  button(/^Move Pip to cage 3$/).click()
  expect(move).toHaveBeenCalledWith('bird-1', 'cage-3')
})
test('choosing a bird for an empty cage lists the birds of the others', () => {
  const move = vi.fn()
  const panel = createMovePanel(root, { move, back: vi.fn(), close: vi.fn() })
  s.cages[0].birds[1].sickDays = 0
  panel.open({ cageId: 'cage-3' })
  panel.update(s)
  expect(root.querySelector('h2')!.textContent).toBe('Who moves to cage 3?')
  expect(text()).toContain('Mango is sick. Give medicine first.')
  button(/^Move Kiwi to cage 3$/).click()
  expect(move).toHaveBeenCalledWith('bird-10', 'cage-3')
})
test('a bird that went away while its window was open leaves nothing to press', () => {
  const panel = createMovePanel(root, { move: vi.fn(), back: vi.fn(), close: vi.fn() })
  panel.open({ birdId: 'bird-1' })
  panel.update(s)
  s.cages[0].birds.shift()
  panel.update(s)
  expect(named(/^Move/)).toEqual([])
  expect(text()).toContain('That bird is no longer here.')
})

const shop = () => {
  const on = { buy: vi.fn(), takeHelp: vi.fn(), takeMate: vi.fn(), buyDog: vi.fn(), buyCage: vi.fn(), buyIncubator: vi.fn(), buyEggs: vi.fn(), close: vi.fn() }
  const panel = createSupplies(root, on)
  panel.show()
  panel.update(s)
  return { on, panel }
}
test('the shop sells the next cage and an incubator', () => {
  const { on, panel } = shop()
  button(/^Buy cage 4 for 2,500 coins$/).click()
  expect(on.buyCage).toHaveBeenCalledWith('cage')
  button(/^Buy an incubator for 800 coins$/).click()
  expect(on.buyIncubator).toHaveBeenCalled()
  s.incubator = { eggs: null }
  for (const n of [4, 5, 6]) s.cages.push({ ...structuredClone(s.cages[2]), id: `cage-${n}` })
  panel.update(s)
  expect(named(/^Buy (cage|an incubator)/)).toEqual([])
})
test('eggs are sold once they can be warmed, and locked ones say what opens them', () => {
  const { on, panel } = shop()
  expect(text()).toContain('You need an incubator first.')
  expect(text()).toContain('Raise a budgie first.')
  expect(text()).toContain('Raise a cockatiel first.')
  expect(named(/eggs for/)).toEqual([])
  s.incubator = { eggs: null }
  s.raised = ['budgie']
  panel.update(s)
  // Too dear for now, but the price can be seen.
  button(/^Buy two cockatiel eggs for 850 coins$/)
  button(/^Buy two budgie eggs for 500 coins$/).click()
  expect(on.buyEggs).toHaveBeenCalledWith('budgie')
  warm()
  panel.update(s)
  expect(named(/eggs for/)).toEqual([])
  expect(text()).toContain('The incubator is in use.')
})
test('a mate is named after its species', () => {
  s.cages[1].birds.pop()
  shop()
  expect(text()).toContain('A grown budgie in a common color')
  button(/^Find a mate for Kiwi for 600 coins$/)
})
test('the incubator says what is in it, how long it takes and which cage waits', () => {
  const on = { shop: vi.fn(), close: vi.fn() }
  const panel = createIncubatorPanel(root, on)
  s.incubator = { eggs: null }
  panel.show()
  panel.update(s)
  expect(text()).toContain('It is empty.')
  button(/^Buy eggs at the shop$/).click()
  expect(on.shop).toHaveBeenCalled()
  warm(0.2)
  panel.update(s)
  expect(text()).toContain('Two cockatiel eggs')
  expect(text()).toContain('They hatch in about 2 minutes')
  expect(text()).toContain('Cage 3 waits for the chicks.')
  expect(named(/shop/)).toEqual([])
})
test('chicks without parents are growing up, not looking for a mate', () => {
  const panel = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() })
  for (const b of s.cages[1].birds) Object.assign(b, { grown: false, ageDays: 0.5 })
  panel.open('cage-2')
  panel.update(s)
  expect(text()).toContain('Kiwi and Sunny are growing up. Then they will be the pair.')
  expect(text()).not.toContain('needs a mate')
  expect(text()).toContain('Grown in about 4 minutes')
})
test('the selling table says which cage each bird is in', () => {
  const panel = createSelling(root, { sellDroppings: vi.fn(), sellEgg: vi.fn(), sellBird: vi.fn(), keepBird: vi.fn(), close: vi.fn() })
  panel.show()
  panel.update(s)
  expect(button(/^Sell Kiwi for 450 coins$/).closest('.item')!.textContent).toContain('Cage 2')
  s.cages.splice(1)
  panel.update(s)
  expect(text()).not.toContain('Cage 1')
})
test('upgrades and names say which cage they are about', () => {
  const up = createUpgrades(root, { buy: vi.fn(), sell: vi.fn(), back: vi.fn(), close: vi.fn() })
  up.open('cage-2')
  up.update(s)
  expect(root.querySelector('.upgrades h2')!.textContent).toBe('Upgrades, cage 2')
  const names = createNamesPanel(root, { rename: () => true, move: vi.fn(), back: vi.fn(), close: vi.fn() })
  names.open('cage-2')
  names.update(s)
  expect(root.querySelector('.names h2')!.textContent).toBe('Birds, cage 2')
})

// --- From the review
const hud = () => createHud(root, { openCage: vi.fn(), openNest: vi.fn(), openDog: vi.fn(), openSettings: vi.fn(), openBook: vi.fn(), openToday: vi.fn(), openGallery: vi.fn(), interact: vi.fn(), toggleView: vi.fn() })
const alerts = () => [...root.querySelectorAll('.alerts button')].map((b) => b.textContent)
test('news of chicks is one button, after what is urgent, and there are never more than three', () => {
  const bar = hud()
  bar.update(s, ['cage-1', 'cage-2', 'cage-3'])
  expect(alerts()).toEqual(['New chicks in cages 1, 2 and 3!'])
  s.cages[0].birds[0].sickDays = 0
  bar.update(s, ['cage-2'])
  expect(alerts()).toEqual(['Cage 1: Pip is sick', 'New chicks in cage 2! Look in the nest'])
  s.cages[0].feeder = 0
  s.cages[1].feeder = 0
  s.cages[1].bottle = 0
  bar.update(s, ['cage-2'])
  expect(alerts()).toHaveLength(3)
  expect(alerts()[0]).toBe('Cage 1: Pip is sick')
})
test('every lonely bird is offered a mate of its own', () => {
  s.cages[0].birds.pop()
  s.cages[1].birds.pop()
  s.coins = 2000
  const { on } = shop()
  expect(text()).toContain('A mate for Pip, cage 1')
  button(/^Find a mate for Kiwi for 600 coins$/).click()
  expect(on.takeMate).toHaveBeenCalledWith('cage-2')
  button(/^Find a mate for Pip for 400 coins$/).click()
  expect(on.takeMate).toHaveBeenLastCalledWith('cage-1')
})
test('a cage with only eggs is not called empty', () => {
  const { panel } = cagePanel()
  s.cages[2].eggs = [{ id: 'egg-1', sex: 'male', look: 'budgie-blue', progress: 0 }]
  panel.open('cage-3')
  panel.update(s)
  expect(text()).toContain('Only eggs live here now. They will hatch by themselves.')
  expect(named(/^(Move a bird in|Buy eggs)/)).toEqual([])
  button(/^Nest \(1 egg\)$/)
  root.replaceChildren()
  const nest = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() })
  nest.open('cage-3')
  nest.update(s)
  expect(text()).toContain('The eggs will hatch by themselves.')
  root.replaceChildren()
  const move = createMovePanel(root, { move: vi.fn(), back: vi.fn(), close: vi.fn() })
  move.open({ birdId: 'bird-10' })
  move.update(s)
  expect(text()).toContain('1 egg')
})
test('coming back to many birds is told in a few words, with the cages', () => {
  const away = createAwaySummary(root, { goFeed: vi.fn(), close: vi.fn() })
  const names = Array.from({ length: 12 }, (_, i) => `Bird${i}`)
  away.show({ realMs: 3_600_000, gameDays: 1, feederEmpty: true, bottleEmpty: true, feederCages: ['cage-2', 'cage-4'], bottleCages: ['cage-3'], hungry: names, thirsty: ['Pip'], sick: names.slice(0, 4), bowlEmpty: false, droppings: 0, hatched: [], hatchedIn: [], grown: names, stickers: [], dogsGrown: [], pupWaits: null })
  expect(text()).toContain('The feeder is empty in cages 2 and 4. 12 birds are hungry.')
  expect(text()).toContain('The water bottle is empty in cage 3. Pip is thirsty.')
  expect(text()).toContain('4 birds are sick.')
  expect(text()).toContain('12 birds are grown up')
  expect(text()).not.toContain('Bird7')
})
test('the arrow that was pressed keeps the keyboard', () => {
  const { on, panel } = cagePanel()
  on.go.mockImplementation((id: string) => {
    panel.hide()
    panel.open(id)
    panel.update(s)
  })
  panel.open('cage-1')
  panel.update(s)
  button(/^Next home$/).click()
  expect(document.activeElement).toBe(button(/^Next home$/))
  expect(root.querySelector('h2')!.textContent).toContain('Cage 2')
})
test('a first bird in the way of a mate can be moved, not sold', () => {
  const nest = createNestPanel(root, { sell: vi.fn(), shop: vi.fn(), moveIn: vi.fn(), move: vi.fn(), back: vi.fn(), close: vi.fn() })
  Object.assign(s.cages[0].birds[1], { sex: 'male', place: 'young' })
  nest.open('cage-1')
  nest.update(s)
  expect(text()).toContain('Pip needs a mate. Move Mango to another cage first, then the shop can find one.')
  // A full cage of birds that cannot be sold.
  s.cages[0].birds[1].place = 'parent'
  s.cages[0].birds[1].sex = 'female'
  for (let i = 0; i < 4; i++) s.cages[0].birds.push(bird({ id: `bird-3${i}`, name: `G${i}`, gifted: true }))
  nest.update(s)
  expect(text()).toContain('Move two of the young to another cage to make room for more eggs.')
})
test('the species is named beside the color, and in the cage window', () => {
  const selling = createSelling(root, { sellDroppings: vi.fn(), sellEgg: vi.fn(), sellBird: vi.fn(), keepBird: vi.fn(), close: vi.fn() })
  selling.update(s)
  selling.show()
  expect(text()).toContain('Blue budgie')
  const { panel } = cagePanel()
  panel.open('cage-2')
  panel.update(s)
  expect(root.querySelector('.cage h2')!.textContent).toBe('Cage 2: 2 of 6 budgies')
})
test('the incubator asks for an empty cage only when there is none', () => {
  const panel = createIncubatorPanel(root, { shop: vi.fn(), close: vi.fn() })
  s.incubator = { eggs: null }
  panel.show()
  panel.update(s)
  expect(text()).not.toContain('You also need an empty cage')
  s.cages.pop()
  panel.update(s)
  expect(text()).toContain('You also need an empty cage')
})
test('a bird is named with its cage once there are several', () => {
  expect(whereIs(s, 'bird-10', 'Kiwi')).toBe('Kiwi (cage 2)')
  expect(whereIs(s, 'bird-99', 'Gone')).toBe('Gone')
  s.cages.splice(1)
  expect(whereIs(s, 'bird-1', 'Pip')).toBe('Pip')
})
