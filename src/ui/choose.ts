import type { Install } from '../offline/install'
import type { Gender } from '../sim/types'
import type { View } from '../world/cameraRig'
import { button, h, screen } from './dom'
import { installButton } from './installButton'
import { nameInput } from './nameInput'

export interface ChooseEvents {
  start(gender: Gender, view: View, name: string): void
  /** The player picked someone but has not started yet. */
  preview(gender: Gender): void
}
export function createChoose(root: HTMLElement, on: ChooseEvents, name = '', install?: Install, account?: () => void) {
  let gender: Gender = 'girl'
  let view: View = 'third'
  const s = screen(root, 'choose', 'Choose your character')
  const pick = <T extends string>(options: [T, string][], get: () => T, set: (v: T) => void) => {
    const all = options.map(([v, label]) => button(label, () => (set(v), mark()), 'choice'))
    const mark = () => all.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === get())))
    mark()
    return h('div', { class: 'choices' }, ...all)
  }
  const start = () => {
    const typed = who.take('Type your name first.')
    if (typed) on.start(gender, view, typed)
  }
  const who = nameInput('Your name', name, start)
  s.el.append(
    h('h1', {}, 'Who will care for the birds?'),
    who.el,
    pick([['girl', 'Girl'], ['boy', 'Boy']], () => gender, (v) => ((gender = v), on.preview(v))),
    pick([['third', '3rd person'], ['first', '1st person']], () => view, (v) => (view = v)),
    button('Start with 500 coins', start, 'main'),
    ...(account ? [button('I have an account', account, 'quiet')] : []),
    installButton(install),
  )
  return s
}
