export interface Install {
  /** Whether the browser can be asked, the player does it by hand (iPhone and iPad), or there is nothing to offer. */
  how(): 'ask' | 'by hand' | 'none'
  ask(): Promise<void>
  /** Called when the answer of `how` may have changed. */
  onChange(f: () => void): void
}
type Offer = Event & { prompt(): Promise<unknown> }

/** Putting the game on the home screen. */
export function createInstall(page: EventTarget, device: { agent: string; installed: boolean; touchPoints: number; apps?: () => Promise<unknown[]> }): Install {
  let offer: Offer | null = null
  const told: (() => void)[] = []
  const set = (now: Offer | null) => {
    offer = now
    told.forEach((f) => f())
  }
  page.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    set(e as Offer)
  })
  page.addEventListener('appinstalled', () => set(null))
  /** The Android app is on this phone. */
  let hasApp = false
  device.apps?.().then(
    (found) => {
      hasApp = found.length > 0
      if (hasApp) set(null)
    },
    // This browser does not say.
    () => {},
  )
  // An iPad says it is a Mac, but no Mac has a touch screen.
  const apple = /iPhone|iPad|iPod/.test(device.agent) || (/Macintosh/.test(device.agent) && device.touchPoints > 1)
  return {
    onChange: (f) => void told.push(f),
    how: () => (device.installed || hasApp ? 'none' : offer ? 'ask' : apple ? 'by hand' : 'none'),
    async ask() {
      const now = offer
      set(null)
      await now?.prompt().catch(() => {})
    },
  }
}
