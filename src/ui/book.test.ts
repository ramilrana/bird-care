// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import { answerQuestion, drawQuestion, type Question } from '../sim/quiz'
import type { GameState } from '../sim/types'
import { createBook } from './book'
import { createQuiz } from './quiz'

let root: HTMLElement
let s: GameState
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
  s = newGame('girl')
})
const buttons = () => [...root.querySelectorAll<HTMLButtonElement>('button')].filter((b) => !b.closest('[hidden]'))
const button = (name: RegExp) => {
  const all = buttons().filter((b) => name.test(b.textContent ?? ''))
  if (all.length !== 1) throw new Error(`${all.length} buttons match ${name}`)
  return all[0]
}
const topics = [
  { id: 'general' as const, name: 'All birds', picture: 'book/general.webp' },
  { id: 'macaw' as const, name: 'Macaws', picture: 'book/macaw.webp' },
]
const facts = [
  { topic: 'general' as const, title: 'Air', text: 'Birds need clean air.', source: 'https://www.example.org/a' },
  { topic: 'macaw' as const, title: 'Beak', text: 'Macaws have strong beaks.', source: 'https://example.com/b' },
]
const bank: Question[] = ['a', 'b'].map((id) => ({ id, topic: 'general', ask: `Ask ${id}?`, answers: [`Good ${id}`, `Bad ${id}`, `Poor ${id}`], why: `Why ${id}.`, source: 'https://example.org/q' }))

test('the book shows one kind of bird at a time, and where each fact comes from', () => {
  createBook(root, { quiz: vi.fn(), close: vi.fn() }, topics, facts).show()
  expect(root.textContent).toContain('Birds need clean air.')
  expect(root.textContent).toContain('example.org')
  expect(root.textContent).not.toContain('strong beaks')
  button(/^Macaws$/).click()
  expect(root.textContent).toContain('Macaws have strong beaks.')
  expect(root.textContent).not.toContain('clean air')
  expect(button(/^Macaws$/).getAttribute('aria-pressed')).toBe('true')
})
test('the book reminds readers that real birds need an adult and a vet', () => {
  createBook(root, { quiz: vi.fn(), close: vi.fn() }, topics, facts).show()
  expect(root.textContent).toMatch(/adult/)
  expect(root.textContent).toMatch(/vet/)
})
const quiz = () => {
  const on = { draw: () => drawQuestion(s, bank), answer: vi.fn((q: Question, choice: number) => answerQuestion(s, q, choice)), back: vi.fn(), close: vi.fn() }
  const panel = createQuiz(root, on)
  panel.update(s)
  panel.show()
  return { on, panel }
}
test('a right answer is praised, explained and paid', () => {
  quiz()
  expect(root.textContent).toContain('Answer right to earn 10 coins')
  button(/^Good/).click()
  expect(root.textContent).toMatch(/Right! You earned 10 coins\./)
  expect(root.textContent).toMatch(/Why [ab]\./)
  expect(s.coins).toBe(510)
})
test('a wrong answer shows the right one and why, without blame', () => {
  quiz()
  button(/^Bad/).click()
  expect(root.textContent).toMatch(/Not quite\. The answer is: Good [ab]/)
  expect(root.textContent).toMatch(/Why [ab]\./)
  expect(s.coins).toBe(500)
})
test('one question is answered once, then the next is for practice', () => {
  const { on } = quiz()
  button(/^Good/).click()
  for (const b of buttons().filter((x) => /^(Good|Bad|Poor)/.test(x.textContent!))) b.click()
  expect(on.answer).toHaveBeenCalledTimes(1)
  button(/^Next question$/).click()
  expect(root.textContent).toContain('Practice. The next coins come in about 3 minutes of play')
  button(/^Good/).click()
  expect(root.textContent).toMatch(/Right!/)
  expect(root.textContent).not.toContain('You earned')
  expect(s.coins).toBe(510)
})
test('opening the quiz again keeps the same unanswered question', () => {
  const { panel } = quiz()
  const ask = root.querySelector('.ask')!.textContent
  panel.hide()
  panel.show()
  expect(root.querySelector('.ask')!.textContent).toBe(ask)
})
