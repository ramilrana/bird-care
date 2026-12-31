import type { GameState } from '../sim/types'
import { button, h, screen, setText } from './dom'

export function createGameOver(root: HTMLElement, on: { restart(): void }) {
  const s = screen(root, 'over', 'Game over')
  const days = h('b')
  const raised = h('b')
  const coins = h('b')
  s.el.append(
    h('h2', {}, 'The garden is quiet'),
    h('p', { class: 'note' }, 'All of your birds have died.'),
    h('div', { class: 'item' }, h('span', {}, 'Days survived '), days),
    h('div', { class: 'item' }, h('span', {}, 'Birds raised '), raised),
    h('div', { class: 'item' }, h('span', {}, 'Coins earned '), coins),
    button('Start again', on.restart, 'main'),
  )
  return {
    ...s,
    update(state: GameState) {
      setText(days, Math.floor(state.day).toLocaleString('en-US'))
      setText(raised, state.birdsRaised.toLocaleString('en-US'))
      setText(coins, state.coinsEarned.toLocaleString('en-US'))
    },
  }
}
