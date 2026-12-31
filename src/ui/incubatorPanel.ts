import { BREEDS } from '../sim/breeds'
import { homeName } from '../sim/cages'
import { CONFIG } from '../sim/config'
import { emptyCage, unlocked } from '../sim/incubator'
import { capital } from '../sim/words'
import type { GameState } from '../sim/types'
import { button, h, heading, screen, setText } from './dom'
import { minutesLeft } from '../sim/words'

export function createIncubatorPanel(root: HTMLElement, on: { shop(): void; close(): void }) {
  const s = screen(root, 'incubator', 'Incubator', on.close)
  const what = h('p')
  const when = h('p', { class: 'note' })
  const shop = button('Buy eggs at the shop', on.shop, 'main')
  s.el.append(heading('Incubator', on.close), what, when, shop)
  return {
    ...s,
    update(state: GameState) {
      const eggs = state.incubator?.eggs
      shop.hidden = !!eggs
      setText(what, eggs ? `Two ${BREEDS[eggs.breed].one} eggs are warm in here.` : 'It is empty. It keeps two bought eggs warm until they hatch.')
      setText(when, eggs ? `They hatch in ${minutesLeft((1 - eggs.progress) * CONFIG.breeding.hatchDays)}. ${capital(homeName(eggs.cageId))} waits for the chicks.` : [emptyCage(state, 'cage') ? '' : 'You also need an empty cage for the chicks.', unlocked(state, 'africanGrey') && !emptyCage(state, 'aviary') ? 'Big parrots need an empty aviary.' : ''].filter(Boolean).join(' '))
      when.hidden = !when.textContent
    },
  }
}
