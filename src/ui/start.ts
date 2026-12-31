import type { Install } from '../offline/install'
import type { GameState } from '../sim/types'
import { button, count, h, screen, setText } from './dom'
import { installButton } from './installButton'
import { nameInput } from './nameInput'

export interface StartEvents {
  play(name: string): void
}
/** The first window for someone who already has a game. Starting over is in the settings, where nobody taps it by mistake. */
export function createStart(root: HTMLElement, on: StartEvents, install?: Install) {
  const s = screen(root, 'start', 'Bird Care')
  const title = h('h1')
  const about = h('p', { class: 'note' })
  let known = ''
  const go = () => {
    const name = known || ask.take('Type your name first.')
    if (name) on.play(name)
  }
  const ask = nameInput('What is your name?', '', go)
  s.el.append(title, about, ask.el, h('div', { class: 'choices' }, button('Continue', go, 'main'), installButton(install)))
  return {
    ...s,
    update(state: GameState) {
      known = state.playerName
      ask.el.hidden = !!known
      setText(title, known ? `Welcome back, ${known}` : 'Welcome back')
      const birds = state.cages.reduce((n, c) => n + c.birds.length, 0)
      setText(about, `Day ${Math.floor(state.day) + 1}, ${count(birds, 'bird')}, ${count(Math.floor(state.coins), 'coin')}`)
    },
  }
}
