/**
 * Changes to a newer game that was fetched during the last one. True when the page is opening again for it.
 * A busy phone may need some seconds for that. If it takes longer, this game opens, and the newer one comes next time.
 */
export async function useNewest(workers: ServiceWorkerContainer | undefined, reload: () => void, patience = 8000): Promise<boolean> {
  try {
    const waiting = (await workers?.getRegistration())?.waiting
    if (!workers?.controller || !waiting) return false
    const changed = await new Promise<boolean>((done) => {
      workers.addEventListener('controllerchange', () => done(true), { once: true })
      setTimeout(() => done(false), patience)
      waiting.postMessage('use now')
    })
    if (changed) reload()
    return changed
  } catch {
    return false
  }
}
/** Keeps the game on the device for playing without internet, and looks for a newer one. */
export async function keepOffline(workers: ServiceWorkerContainer | undefined) {
  try {
    await workers?.register('sw.js')
  } catch (e) {
    console.warn('The game cannot be kept for playing without internet', e)
  }
}
