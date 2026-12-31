import { GUIDE_STEPS, type GuideStep } from '../sim/guide'
import type { GameState } from '../sim/types'
import { button, h, setText } from './dom'

/** The windows in which the guide has something to say. */
const HERE = ['cage', 'selling', 'nest', 'names', 'upgrades', 'shop']
const PRESS: Partial<Record<GuideStep, string>> = {
  feed: 'Press Feed to fill the feeder. The birds eat by themselves.',
  water: 'Now press Water, so they can drink.',
  play: 'Birds need company too. Press Play to give them a treat.',
  clean: 'Press Clean to collect the droppings. A clean cage keeps birds well.',
}
/** The nearest home with birds, or the first cage when there is none. `x` is where the player stands. */
export function homeToVisit(s: GameState, x: number, placeOf: (id: string) => number): string {
  const lived = s.cages.filter((c) => c.birds.length)
  const far = (id: string) => Math.abs(placeOf(id) - x)
  return lived.sort((a, b) => far(a.id) - far(b.id))[0]?.id ?? s.cages[0].id
}

/** What to do now, and whether the way there is shown. */
function guideText(step: GuideStep, panel: string | null, touch: boolean, empty: boolean): { text: string; walk: 'cage' | 'selling' | null } {
  const use = (what: string) => (touch ? `press "${what}"` : 'press E')
  if (step === 'end') return { text: 'Well done! Happy birds lay eggs. Sell or keep the young. The shop has food and cages, and Upgrades has toys.', walk: null }
  if (step === 'sell') {
    if (panel === 'selling') return { text: 'Droppings make good fertilizer. Press the green button to sell them.', walk: null }
    return panel ? { text: 'Press Close, and take the droppings to the selling table.', walk: null } : { text: `Walk to the selling table, past the shop, and ${use('Sell')}.`, walk: 'selling' }
  }
  if (panel === 'cage' && step === 'play' && empty) return { text: 'Nobody lives here. Go to a cage with birds, and play with them.', walk: null }
  if (panel === 'cage') return { text: PRESS[step] ?? '', walk: null }
  if (panel) return { text: 'Go back to the cage.', walk: null }
  return { text: step === 'open' ? `Walk to the cage and ${use('Open cage')}.` : 'Open the cage again.', walk: 'cage' }
}

/** One card with the next thing to learn. The style sheet outlines the button it is about. */
export function createGuide(root: HTMLElement, on: { skip(): void; done(): void }, touch: boolean) {
  const arrow = h('i', { class: 'arrow', 'aria-hidden': 'true' })
  const count = h('span', { class: 'note' })
  const text = h('p', { role: 'status' })
  const skip = button('Skip tips', on.skip, 'quiet')
  const done = button('Got it', on.done, 'main')
  const el = h('div', { class: 'guide' }, arrow, h('div', {}, count, text), skip, done)
  el.hidden = true
  root.dataset.guide = ''
  root.append(el)
  let walk: 'cage' | 'selling' | null = null
  return {
    /** Where the arrow should point, or null for nowhere. */
    get walk() {
      return el.hidden ? null : walk
    },
    /** `panel` is the open window. `angle` is that of the place in `walk`, to the right of straight ahead. `cageId` is what the windows are about. */
    update(s: GameState | null, panel: string | null, angle: number, cageId = 'cage-1') {
      const step = s && !s.over && !s.fox.visit && (!panel || HERE.includes(panel)) ? s.guide?.[0] : undefined
      el.hidden = !step
      const empty = !s?.cages.find((c) => c.id === cageId)?.birds.length
      const outline = (step && ((panel === 'cage' && PRESS[step] && !(step === 'play' && empty)) || (panel === 'selling' && step === 'sell'))) ? step : ''
      if (root.dataset.guide !== outline) root.dataset.guide = outline
      if (!step) return
      const now = guideText(step, panel, touch, empty)
      walk = now.walk
      setText(text, now.text)
      const steps = GUIDE_STEPS.length - 1
      setText(count, step === 'end' ? '' : `Tip ${GUIDE_STEPS.indexOf(step) + 1} of ${steps}`)
      skip.hidden = step === 'end'
      done.hidden = !skip.hidden
      arrow.hidden = !walk
      arrow.style.transform = `rotate(${Math.round((angle * 180) / Math.PI)}deg)`
    },
  }
}
