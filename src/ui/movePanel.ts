import { BREEDS } from '../sim/breeds'
import { homeName, moveTargets } from '../sim/cages'
import type { Bird, Cage, GameState } from '../sim/types'
import { capital } from '../sim/words'
import { button, count, h, heading, rebuild, screen, setText } from './dom'

export interface MovePanelEvents {
  move(birdId: string, cageId: string): void
  back(): void
  close(): void
}
/** A bird looks for a cage, or an empty cage for a bird. */
export type MoveFor = { birdId: string } | { cageId: string }

const living = (c: Cage) => (!c.birds.length && c.eggs.length ? count(c.eggs.length, 'egg') : inhabitants(c))
const inhabitants = (c: Cage) => (c.birds.length ? `${c.birds.length} ${BREEDS[c.birds[0].breed][c.birds.length > 1 ? 'many' : 'one']}` : 'Empty')

export function createMovePanel(root: HTMLElement, on: MovePanelEvents) {
  let what: MoveFor = { birdId: '' }
  let known = ''
  const s = screen(root, 'move', 'Move a bird', on.close)
  const head = heading('', on.close)
  const title = head.querySelector('h2')!
  const rows = h('div', { class: 'rows' })
  s.el.append(head, rows, button('Back', on.back, 'quiet'))

  const row = (bird: Bird, cageId: string, name: string, about: string, reason: string) => {
    const go = reason ? [] : [button('Move', () => on.move(bird.id, cageId), 'main')]
    go[0]?.setAttribute('aria-label', `Move ${bird.name} to ${homeName(cageId)}`)
    return h('div', { class: 'item' }, h('div', {}, h('b', {}, name), h('span', { class: 'note' }, reason || about)), ...go)
  }
  return {
    ...s,
    open(next: MoveFor) {
      what = next
      known = ''
      s.show()
    },
    update(state: GameState) {
      const list: { bird: Bird; cageId: string; name: string; about: string; reason: string }[] = []
      const all = state.cages.flatMap((c) => c.birds.map((bird) => ({ c, bird })))
      let empty = ''
      if ('birdId' in what) {
        const { birdId } = what
        const bird = all.find((x) => x.bird.id === birdId)?.bird
        setText(title, bird ? `Where will ${bird.name} live?` : 'Move a bird')
        if (!bird) empty = 'That bird is no longer here.'
        else for (const t of moveTargets(state, birdId)) list.push({ bird, cageId: t.cageId, name: capital(homeName(t.cageId)), about: living(state.cages.find((c) => c.id === t.cageId)!), reason: t.reason })
      } else {
        const { cageId } = what
        setText(title, `Who moves to ${homeName(cageId)}?`)
        for (const { c, bird } of all) {
          if (c.id === cageId) continue
          const reason = moveTargets(state, bird.id).find((t) => t.cageId === cageId)?.reason ?? ''
          list.push({ bird, cageId, name: `${bird.name}, ${bird.sex}`, about: `${BREEDS[bird.breed].name}, ${homeName(c.id)}`, reason })
        }
        // Those who can move come first.
        list.sort((a, b) => Number(!!a.reason) - Number(!!b.reason))
      }
      const key = JSON.stringify([empty, list.map((r) => [r.bird.id, r.name, r.cageId, r.about, r.reason])])
      if (key === known) return
      known = key
      rebuild(s.el, () => rows.replaceChildren(...(empty ? [h('p', {}, empty)] : list.map((r) => row(r.bird, r.cageId, r.name, r.about, r.reason)))))
    },
  }
}
