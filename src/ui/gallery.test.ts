// @vitest-environment jsdom
import { existsSync } from 'node:fs'
import { beforeEach, expect, test, vi } from 'vitest'
import { BREEDS } from '../sim/breeds'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import type { Fact } from '../book/book'
import { createGallery, portraitOf } from './gallery'

let root: HTMLElement
let s: GameState
const fact = (topic: Fact['topic'], n: number): Fact => ({ topic, title: `${topic} ${n}`, text: `About ${topic} ${n}.`, source: 'https://www.example.org/x' })
const facts = [fact('lovebird', 1), fact('lovebird', 2), fact('budgie', 1), fact('general', 1)]
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
  s.playerName = 'Ana'
})
const seen = () => [...root.querySelectorAll<HTMLElement>('*')].filter((e) => !e.closest('[hidden]') && !e.children.length).map((e) => e.textContent).join(' ')
const button = (name: RegExp) => {
  const all = [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]') && name.test(b.getAttribute('aria-label') ?? b.textContent ?? ''))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const setUp = () => {
  const on = { book: vi.fn(), close: vi.fn() }
  const g = createGallery(root, on, facts, () => 0)
  g.update(s)
  g.show()
  return { on, g }
}

test('every bird is shown with its picture, name and species, under the name of the player', () => {
  s.cages.push({ ...s.cages[0], id: 'cage-2', birds: [{ ...s.cages[0].birds[0], id: 'bird-7', name: 'Sky', breed: 'budgie', look: 'budgie-blue', grown: false }] })
  setUp()
  expect(seen()).toContain("Ana's birds")
  const cards = [...root.querySelectorAll('.card')]
  expect(cards).toHaveLength(3)
  expect(cards[0].textContent).toContain('Pip')
  expect(cards[0].textContent).toMatch(/lovebird/)
  expect(cards[2].textContent).toContain('Sky')
  expect(cards[2].textContent).toContain('Blue budgie')
  expect(cards[2].textContent).toMatch(/Chick.*cage 2/i)
  expect(cards[2].querySelector('img')!.getAttribute('src')).toBe('birds/budgie-blue.webp')
})
test('the trivia button tells about that species, one fact after another, and where it was learned', () => {
  setUp()
  button(/^Trivia about Pip$/).click()
  expect(seen()).toContain('About lovebird 1.')
  expect(seen()).toContain('example.org')
  expect(root.querySelector('.cards')!.closest('[hidden]')).not.toBeNull()
  button(/^Another one$/).click()
  expect(seen()).toContain('About lovebird 2.')
  button(/^Another one$/).click()
  expect(seen()).toContain('About lovebird 1.')
  button(/^Back to my birds$/).click()
  expect(root.querySelectorAll('.card')).toHaveLength(2)
  expect(document.activeElement).toBe(button(/^Trivia about Pip$/))
})
test('a bird is told about its own kind, not about another one', () => {
  const own = { ...fact('lovebird', 3), looks: ['lovebird-masked-blue'] }
  const g = createGallery(root, { book: vi.fn(), close: vi.fn() }, [own, ...facts], () => 0)
  s.cages[0].birds[0].look = 'lovebird-masked-blue'
  s.cages[0].birds[1].look = 'lovebird-green'
  g.update(s)
  g.show()
  button(/^Trivia about Pip$/).click()
  expect(seen()).toContain('About lovebird 3.')
  button(/^Back/).click()
  button(/^Trivia about Mango$/).click()
  expect(seen()).toContain('About lovebird 1.')
})
test('the next fact starts at its top', () => {
  setUp()
  button(/^Trivia about Pip$/).click()
  const el = root.querySelector('.gallery')!
  el.scrollTop = 80
  button(/^Another one$/).click()
  expect(el.scrollTop).toBe(0)
})
test('it opens on the birds, also when trivia was left open', () => {
  const { g } = setUp()
  button(/^Trivia about Pip$/).click()
  g.hide()
  g.show()
  expect(seen()).toContain("Ana's birds")
  expect(seen()).not.toContain('About lovebird')
})
test('the cards are made again only when the birds change', () => {
  const { g } = setUp()
  const first = root.querySelector('.card')
  s.cages[0].birds[0].hunger = 3
  g.update(s)
  expect(root.querySelector('.card')).toBe(first)
  s.cages[0].birds[0].name = 'Rio'
  g.update(s)
  expect(seen()).toContain('Rio')
})
test('a player without birds is told so, and a name is never page code', () => {
  s.playerName = '<b>x</b>'
  s.cages[0].birds = []
  setUp()
  expect(seen()).toContain('You have no birds now')
  expect(root.querySelector('h2 b')).toBeNull()
})
test('there is a picture of every color of every species', () => {
  for (const { colors } of Object.values(BREEDS)) for (const { look } of colors) expect(existsSync(`public/${portraitOf(look)}`), look).toBe(true)
  expect(portraitOf('nonsense')).toBe('birds/lovebird-green.webp')
})
