import { homeKind, homeName } from '../sim/cages'
import type { GameState } from '../sim/types'
import { button, h, heading, rebuild, screen, setText } from './dom'
import { nameInput } from './nameInput'

export interface NamesPanelEvents {
  /** True when the name was accepted. */
  rename(birdId: string, name: string): boolean
  /** Choose another cage for a bird. */
  move(birdId: string): void
  back(): void
  close(): void
}
export function createNamesPanel(root: HTMLElement, on: NamesPanelEvents) {
  let id = 'cage-1'
  let editing: string | null = null
  let state: GameState | null = null
  let known = ''
  const s = screen(root, 'names', 'Bird names', on.close)
  const rows = h('div', { class: 'rows' })
  const head = heading('Bird names', on.close)
  const back = button('', on.back, 'quiet')
  s.el.append(head, rows, back)

  const edit = (birdId: string | null) => {
    editing = birdId
    if (state) update(state)
  }
  function update(next: GameState) {
    state = next
    const many = next.cages.length > 1
    setText(head.querySelector('h2')!, many ? `Birds, ${homeName(id)}` : 'Bird names')
    setText(back, `Back to the ${homeKind(id)}`)
    const birds = next.cages.find((c) => c.id === id)?.birds ?? []
    if (!birds.some((b) => b.id === editing)) editing = null
    const key = JSON.stringify([editing, many, birds.map((b) => [b.id, b.name, b.grown])])
    if (key === known) return
    known = key
    let box: HTMLInputElement | null = null
    rebuild(s.el, () =>
      rows.replaceChildren(
        ...birds.map((b) => {
          if (b.id !== editing) {
            const go = button('Rename', () => edit(b.id))
            go.setAttribute('aria-label', `Rename ${b.name}`)
            const away = many && b.grown ? [button('Move', () => on.move(b.id))] : []
            away[0]?.setAttribute('aria-label', `Move ${b.name} to another ${homeKind(id)}`)
            return h('div', { class: 'item' }, h('div', {}, h('b', {}, b.name), h('span', { class: 'note' }, b.sex)), h('span', { class: 'two' }, ...away, go))
          }
          const save = () => {
            const name = field.take('Type a name first.')
            if (name && on.rename(b.id, name)) edit(null)
          }
          const field = nameInput(`New name for ${b.name}`, b.name, save)
          box = field.box
          return h('div', { class: 'sure' }, field.el, h('div', { class: 'choices' }, button('Save', save, 'main'), button('Cancel', () => edit(null))))
        }),
      ),
    )
    if (box) {
      const field = box as HTMLInputElement
      field.focus()
      field.select()
    }
  }
  return {
    ...s,
    open(cageId: string) {
      id = cageId
      editing = null
      s.show()
    },
    update,
  }
}
