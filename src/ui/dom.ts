type Child = Node | string
/** Builds an element. Text is always added as text, never as page code. */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, string> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v)
  el.append(...children)
  return el
}
/** Buttons move under a finger when a window opens or a list changes, so taps are ignored for a moment. */
const QUIET_MS = 500
let quietUntil = 0
export const holdTaps = () => void (quietUntil = Date.now() + QUIET_MS)

export function button(label: string, act: () => void, kind = ''): HTMLButtonElement {
  const b = h('button', { type: 'button', class: `button ${kind}`.trim() }, label)
  b.addEventListener('click', (e) => {
    // A click with no taps counted came from the keyboard, which cannot land on the wrong button.
    if (e.detail > 0 && Date.now() < quietUntil) return
    act()
  })
  return b
}
/** The site a fact was learned from. */
export const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, '')
/** Writes text only when it changed, so screen readers and focus are left in peace. */
export function setText(el: Element, text: string) {
  if (el.textContent !== text) el.textContent = text
}
export const count = (n: number, one: string) => `${n.toLocaleString('en-US')} ${one}${n === 1 ? '' : 's'}`
export { and as list } from '../sim/words'

const nameOf = (el: Element) => el.getAttribute('aria-label') ?? el.textContent
/** Rebuilds part of a window. The keyboard stays on the same button, or goes to Close if that is gone. */
export function rebuild(panel: HTMLElement, build: () => void) {
  const active = panel.contains(document.activeElement) ? document.activeElement! : null
  const name = active && nameOf(active)
  build()
  holdTaps()
  if (!active || (active.isConnected && !active.closest('[hidden]'))) return
  const all = [...panel.querySelectorAll<HTMLElement>('button')].filter((b) => !b.closest('[hidden]'))
  ;(all.find((b) => nameOf(b) === name) ?? all[0])?.focus({ preventScroll: true })
}

/** Takes a question away again, and puts the keyboard back on the button that asked it. */
export function dropQuestion(el: HTMLElement, asker: HTMLElement) {
  el.hidden = true
  holdTaps()
  asker.focus({ preventScroll: true })
}
/** Shows a question, scrolls to it, and puts the keyboard on its safe answer, which comes last. */
export function askSure(el: HTMLElement) {
  el.hidden = false
  holdTaps()
  el.scrollIntoView?.({ block: 'nearest' })
  ;[...el.querySelectorAll('button')].at(-1)?.focus({ preventScroll: true })
}

export interface Screen {
  el: HTMLElement
  show(): void
  hide(): void
}
/** A window over the game. Escape closes it when it can be closed. */
export function screen(root: HTMLElement, name: string, title: string, close?: () => void): Screen {
  const el = h('section', { class: `panel ${name}`, role: 'dialog', 'aria-label': title })
  el.hidden = true
  if (close)
    window.addEventListener('keydown', (e) => {
      // One press closes one window, also when another opens in its place.
      if (e.key !== 'Escape' || e.repeat || e.defaultPrevented || el.hidden || !el.isConnected) return
      e.preventDefault()
      close()
    })
  root.append(el)
  return {
    el,
    show() {
      el.hidden = false
      holdTaps()
      el.querySelector<HTMLElement>('button:not([hidden])')?.focus({ preventScroll: true })
    },
    hide() {
      el.hidden = true
    },
  }
}
export const heading = (title: string, close?: () => void) => h('header', {}, h('h2', {}, title), ...(close ? [button('Close', close, 'quiet')] : []))
