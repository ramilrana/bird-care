import { CONFIG } from './config'
import { did } from './goals'
import { chance, pick } from './random'
import type { GameState } from './types'

export type Topic = 'general' | 'lovebird' | 'budgie' | 'cockatiel' | 'conure' | 'africanGrey' | 'macaw'
export interface Question {
  id: string
  topic: Topic
  ask: string
  /** The first is the right one. They are mixed when shown. */
  answers: [string, string, string]
  why: string
  source: string
}

/** One answer each game day can earn coins. The rest are for practice. */
export const quizPays = (s: GameState) => s.quiz.lastPaidDay === null || s.day - s.quiz.lastPaidDay >= CONFIG.quiz.everyDays - 1e-9

/** A question not yet answered, then the ones answered wrongly, then all of them again. */
export function drawQuestion(s: GameState, bank: Question[]): { question: Question; order: number[] } {
  const { right, wrong } = s.quiz
  const fresh = bank.filter((q) => !right.includes(q.id) && !wrong.includes(q.id))
  const again = bank.filter((q) => wrong.includes(q.id))
  if (!fresh.length && !again.length) right.length = 0
  const question = pick(s, fresh.length ? fresh : again.length ? again : bank)
  const order = [0, 1, 2]
  for (let i = 2; i > 0; i--) {
    const j = Math.floor(chance(s) * (i + 1))
    ;[order[i], order[j]] = [order[j], order[i]]
  }
  return { question, order }
}

export function answerQuestion(s: GameState, q: Question, choice: number): { right: boolean; coins: number } {
  const right = choice === 0
  const pays = quizPays(s) && !s.over
  const { quiz } = s
  quiz.right = quiz.right.filter((id) => id !== q.id)
  quiz.wrong = quiz.wrong.filter((id) => id !== q.id)
  ;(right ? quiz.right : quiz.wrong).push(q.id)
  if (pays) quiz.lastPaidDay = s.day
  if (right) did(s, 'quiz')
  const coins = right && pays ? CONFIG.quiz.coins : 0
  s.coins += coins
  s.coinsEarned += coins
  return { right, coins }
}
