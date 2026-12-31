/** Outlines the one button in the open windows that a hint is about, and no other. Lists are made again while they are open, so call it often. `reveal` scrolls to it: only right after the card led there, or a list would move under a finger. True when the button was there. */
export function outline(root: HTMLElement, step: string | null, reveal = false): boolean {
  const wanted = step === null ? [] : [...root.querySelectorAll<HTMLElement>('[data-step]')].filter((b) => b.dataset.step === step && !b.closest('[hidden]'))
  for (const b of root.querySelectorAll('.hinted')) if (!wanted.includes(b as HTMLElement)) b.classList.remove('hinted')
  for (const b of wanted) b.classList.add('hinted')
  if (reveal) wanted[0]?.scrollIntoView?.({ block: 'nearest' })
  return wanted.length > 0
}
