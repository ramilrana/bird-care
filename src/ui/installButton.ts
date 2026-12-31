import type { Install } from '../offline/install'
import { button, holdTaps } from './dom'

/** Puts the game on the phone. It is there only while the browser can be asked. */
export function installButton(install?: Install): HTMLButtonElement {
  const b = button('Install the game', () => void install?.ask(), 'quiet install')
  const fit = () => {
    const hide = install?.how() !== 'ask'
    if (hide === b.hidden) return
    // The main button beside it takes the keyboard back.
    if (hide && document.activeElement === b) (b.previousElementSibling as HTMLElement | null)?.focus({ preventScroll: true })
    b.hidden = hide
    // It pushes that button aside, perhaps just under a finger.
    if (!hide && b.isConnected && !b.closest('[hidden]')) holdTaps()
  }
  b.hidden = true
  install?.onChange(fit)
  fit()
  return b
}
