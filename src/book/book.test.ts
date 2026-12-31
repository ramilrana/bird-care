import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { BREEDS } from '../sim/breeds'
import { FACTS, QUESTIONS, TOPICS } from './book'

test('there are enough facts and questions for every kind of bird', () => {
  expect(QUESTIONS.length).toBeGreaterThanOrEqual(100)
  for (const { id, picture } of TOPICS) {
    expect(QUESTIONS.filter((q) => q.topic === id).length, id).toBeGreaterThanOrEqual(14)
    expect(FACTS.filter((f) => f.topic === id).length, id).toBeGreaterThanOrEqual(10)
    expect(existsSync(`public/${picture}`), picture).toBe(true)
  }
})
test('every question is clear and has one right answer', () => {
  expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length)
  expect(new Set(QUESTIONS.map((q) => q.ask.toLowerCase())).size).toBe(QUESTIONS.length)
  for (const q of QUESTIONS) {
    expect(q.answers, q.id).toHaveLength(3)
    expect(new Set(q.answers.map((a) => a.toLowerCase())).size, q.id).toBe(3)
    expect(q.ask.length, q.id).toBeLessThanOrEqual(95)
    expect(q.why.length, q.id).toBeLessThanOrEqual(150)
    for (const a of q.answers) expect(a.length, q.id).toBeLessThanOrEqual(42)
    expect(TOPICS.map((t) => t.id)).toContain(q.topic)
  }
})
test('every fact and question names the page it came from', () => {
  for (const x of [...FACTS, ...QUESTIONS]) expect(x.source).toMatch(/^https:\/\/[^\s]+\.[^\s]+$/)
  for (const f of FACTS) expect(f.text.length, f.title).toBeLessThanOrEqual(170)
})
test('a fact about one kind says which looks it is for, and every look has enough of them', () => {
  const kinds: [RegExp, RegExp][] = [
    [/^(?!.*green-cheeked).*sun conure/i, /^conure-sun$/],
    [/^(?!.*\bsun\b).*green-cheeked/i, /^conure-green-cheeked$/],
    [/^(?!.*any color).*scarlet macaw/i, /^macaw-scarlet$/],
    [/peach-faced/i, /^lovebird-(green|lutino|dutch-blue|violet)$/],
  ]
  for (const f of FACTS) {
    const kind = kinds.find(([text]) => text.test(f.text))
    if (kind) expect(f.looks?.length && f.looks.every((l) => kind[1].test(l)), f.title).toBe(true)
    else expect(f.looks, f.title).toBeUndefined()
  }
  for (const [id, { colors }] of Object.entries(BREEDS)) for (const { look } of colors) expect(FACTS.filter((f) => f.topic === id && (f.looks?.includes(look) ?? true)).length, look).toBeGreaterThanOrEqual(5)
})
test('the longest answer is not a clue', () => {
  const longest = QUESTIONS.filter((q) => q.answers[0].length > Math.max(q.answers[1].length, q.answers[2].length)).length
  expect(longest / QUESTIONS.length).toBeLessThan(0.5)
})
test('the book says that the two conures of the game are different species in real life', () => {
  expect(FACTS.some((f) => f.topic === 'conure' && /two different species/.test(f.text))).toBe(true)
})
test('and that the macaws are too', () => {
  expect(FACTS.some((f) => f.topic === 'macaw' && /different species/.test(f.text))).toBe(true)
})
