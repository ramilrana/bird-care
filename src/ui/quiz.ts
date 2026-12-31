import { CONFIG } from '../sim/config'
import { quizPays, type Question } from '../sim/quiz'
import type { GameState } from '../sim/types'
import { button, count, h, heading, rebuild, screen, setText } from './dom'
import { minutesLeft } from '../sim/words'

export interface QuizEvents {
  draw(): { question: Question; order: number[] }
  /** `choice` counts as in the question, where 0 is right. */
  answer(q: Question, choice: number): { right: boolean; coins: number }
  back(): void
  close(): void
}
export function createQuiz(root: HTMLElement, on: QuizEvents) {
  const s = screen(root, 'quiz', 'Bird quiz', on.close)
  const prize = h('p', { class: 'note' })
  const ask = h('p', { class: 'ask' })
  const answers = h('div', { class: 'answers' })
  const told = h('div', { class: 'told', role: 'status' })
  const next = button('Next question', () => draw(), 'main')
  s.el.append(heading('Bird quiz', on.close), prize, ask, answers, told, h('div', { class: 'choices' }, next, button('Back to the book', on.back, 'quiet')))
  let state: GameState | null = null
  let open: Question | null = null

  function sayPrize() {
    if (!state || !open) return
    const wait = CONFIG.quiz.everyDays - (state.day - (state.quiz.lastPaidDay ?? 0))
    setText(prize, quizPays(state) ? `Answer right to earn ${count(CONFIG.quiz.coins, 'coin')}` : `Practice. The next coins come in ${minutesLeft(wait)} of play`)
  }
  function draw() {
    const { question, order } = on.draw()
    open = question
    setText(ask, question.ask)
    next.hidden = true
    told.replaceChildren()
    rebuild(s.el, () => {
      const all = order.map((choice) =>
        button(question.answers[choice], () => {
          if (open !== question) return
          open = null
          const { right, coins } = on.answer(question, choice)
          all.forEach((b, i) => {
            b.disabled = true
            if (order[i] === 0) b.classList.add('right')
            else if (order[i] === choice) b.classList.add('wrong')
          })
          setText(prize, '')
          told.replaceChildren(
            h('p', { class: right ? 'good' : 'warning' }, right ? `Right!${coins ? ` You earned ${count(coins, 'coin')}.` : ''}` : `Not quite. The answer is: ${question.answers[0]}`),
            h('p', {}, question.why),
          )
          next.hidden = false
          next.focus({ preventScroll: true })
          next.scrollIntoView?.({ block: 'nearest' })
        }),
      )
      answers.replaceChildren(...all)
    })
    sayPrize()
  }
  return {
    ...s,
    show() {
      // An unanswered question waits, so closing the window is no way to skip it.
      if (!open) draw()
      sayPrize()
      s.show()
    },
    update(x: GameState) {
      state = x
      sayPrize()
    },
  }
}
