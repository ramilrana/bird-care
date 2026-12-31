import { expect, test } from 'vitest'
import { newGame } from './newGame'
import { answerQuestion, drawQuestion, quizPays, type Question } from './quiz'

const bank: Question[] = Array.from({ length: 5 }, (_, i) => ({ id: `q-${i}`, topic: 'general', ask: `Question ${i}?`, answers: ['right', 'wrong', 'also wrong'], why: 'Because.', source: 'https://example.org' }))

test('a right answer pays 10 coins, once each game day', () => {
  const s = newGame('girl')
  expect(quizPays(s)).toBe(true)
  expect(answerQuestion(s, bank[0], 0)).toEqual({ right: true, coins: 10 })
  expect(s).toMatchObject({ coins: 510, coinsEarned: 10 })
  expect(quizPays(s)).toBe(false)
  expect(answerQuestion(s, bank[1], 0)).toEqual({ right: true, coins: 0 })
  expect(s.coins).toBe(510)
  s.day += 0.99
  expect(quizPays(s)).toBe(false)
  s.day += 0.01
  expect(quizPays(s)).toBe(true)
})
test('a wrong answer costs nothing, uses the paid turn, and comes back', () => {
  const s = newGame('girl')
  expect(answerQuestion(s, bank[0], 2)).toEqual({ right: false, coins: 0 })
  expect(s.coins).toBe(500)
  expect(quizPays(s)).toBe(false)
  for (const q of bank.slice(1)) answerQuestion(s, q, 0)
  expect(drawQuestion(s, bank).question.id).toBe('q-0')
  answerQuestion(s, bank[0], 0)
  expect(s.quiz.wrong).toEqual([])
})
test('new questions come before old ones, and all start over when every one is right', () => {
  const s = newGame('girl')
  const seen = new Set<string>()
  for (let i = 0; i < 5; i++) {
    const { question } = drawQuestion(s, bank)
    seen.add(question.id)
    answerQuestion(s, question, 0)
  }
  expect(seen.size).toBe(5)
  expect(bank).toContain(drawQuestion(s, bank).question)
  expect(s.quiz.right).toEqual([])
})
test('the right answer is not always in the same place', () => {
  const s = newGame('girl')
  const places = new Set(Array.from({ length: 60 }, () => drawQuestion(s, bank).order.indexOf(0)))
  expect(places).toEqual(new Set([0, 1, 2]))
  expect([...drawQuestion(s, bank).order].sort()).toEqual([0, 1, 2])
})
