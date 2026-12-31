import { ALL_LOOKS } from '../sim/album'
import { BREEDS } from '../sim/breeds'
import { giftReady, giftText } from '../sim/gift'
import { GOALS } from '../sim/goals'
import { BREED_IDS, type GameState, type GoalId } from '../sim/types'
import { capital } from '../sim/words'
import { button, count, h, heading, rebuild, screen, setText } from './dom'
import { portraitOf } from './gallery'

export interface TodayEvents {
  gift(): void
  /** Take the coins of a finished goal. */
  take(id: GoalId): void
  /** Another goal in place of this one. */
  swap(id: GoalId): void
  close(): void
}

/** The gift of the day and the goals on the left, the sticker album on the right. */
export function createToday(root: HTMLElement, on: TodayEvents) {
  const s = screen(root, 'today', 'Today', on.close)
  const take = button('', on.gift, 'main')
  const later = h('p')
  const gift = h('div', { class: 'gift' }, take, later)
  const goals = h('div', { class: 'goals' })
  const title = h('h3')
  const album = h('div', { class: 'stickers' })
  s.el.append(heading('Today', on.close), h('div', { class: 'halves' }, h('div', { class: 'side' }, gift, h('h3', {}, 'Goals'), goals), h('div', { class: 'side' }, title, album)))

  /** Writes how far a goal is. */
  let rows: ((n: number) => void)[] = []
  const goalRow = (id: GoalId, done: boolean) => {
    const { text, need, coins } = GOALS[id]
    if (done) {
      const b = button(`Take ${count(coins, 'coin')}`, () => on.take(id), 'main')
      b.setAttribute('aria-label', `Take ${count(coins, 'coin')} for: ${text}`)
      return { el: h('div', { class: 'goal done' }, h('div', {}, h('p', {}, text), h('p', { class: 'good' }, 'Done!')), b), write: () => {} }
    }
    const fill = h('i')
    const far = h('span', { class: 'note' })
    const b = button('Another one', () => on.swap(id), 'quiet')
    b.setAttribute('aria-label', `Another goal instead of: ${text}`)
    return {
      el: h('div', { class: 'goal' }, h('div', {}, h('p', {}, text), h('div', { class: 'meter', 'aria-hidden': 'true' }, fill), far), b),
      write(n: number) {
        fill.style.width = `${Math.round((n / need) * 100)}%`
        setText(far, `${n} of ${need}, +${count(coins, 'coin')}`)
      },
    }
  }
  const sticker = (look: string, name: string, found: boolean) =>
    h('div', { class: `sticker${found ? ' found' : ''}` }, h('img', { src: portraitOf(look), alt: found ? 'Found' : 'Not found yet', width: '320', height: '240', loading: 'lazy' }), h('span', {}, name || 'Grey'))

  let asked = ''
  let known = -1
  return {
    ...s,
    show() {
      s.show()
      s.el.scrollTop = 0
    },
    /** `today` is the calendar day of the device. */
    update(state: GameState, today: number) {
      const at = document.activeElement
      /** The goal that the keyboard was on. After the gift it goes to the first. */
      const row = at === take ? 0 : [...goals.children].findIndex((g) => g.contains(at))
      const ready = giftReady(state, today)
      if (take.hidden === ready || !later.textContent) rebuild(s.el, () => {
        take.hidden = !ready
        later.hidden = ready
      })
      setText(take, `Take your gift: ${giftText(state)}`)
      setText(later, `Come back tomorrow for ${giftText(state)}`)

      const { now } = state.goals
      const done = (g: { id: GoalId; count: number }) => g.count >= GOALS[g.id].need
      const key = now.map((g) => g.id + done(g)).join()
      if (key !== asked) {
        asked = key
        rebuild(s.el, () => {
          const made = now.map((g) => goalRow(g.id, done(g)))
          rows = made.map((r) => r.write)
          goals.replaceChildren(...made.map((r) => r.el))
        })
      }
      now.forEach((g, i) => rows[i](g.count))
      // A button that is gone took the keyboard with it, which must not land on Close.
      if (row >= 0 && (!at!.isConnected || at!.closest('[hidden]'))) goals.children[row]?.querySelector('button')?.focus({ preventScroll: true })

      if (state.album.length === known) return
      known = state.album.length
      setText(title, known >= ALL_LOOKS.length ? 'Sticker album is full!' : `Sticker album, ${known} of ${ALL_LOOKS.length}`)
      album.replaceChildren(...BREED_IDS.map((id) => h('div', {}, h('h4', {}, capital(BREEDS[id].many)), h('div', { class: 'places' }, ...BREEDS[id].colors.map((c) => sticker(c.look, c.name, state.album.includes(c.look)))))))
    },
  }
}
