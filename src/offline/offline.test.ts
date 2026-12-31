import { expect, test, vi } from 'vitest'
import { keepOffline, useNewest } from './offline'

const workers = (o: { waiting?: boolean; controlled?: boolean; obeys?: boolean } = {}) => {
  const t = new EventTarget()
  const waiting = o.waiting ? { postMessage: vi.fn(() => void (o.obeys !== false && t.dispatchEvent(new Event('controllerchange')))) } : null
  return Object.assign(t, { controller: o.controlled === false ? null : {}, getRegistration: async () => ({ waiting }), register: vi.fn(async () => ({})), waiting }) as unknown as ServiceWorkerContainer & { waiting: { postMessage: ReturnType<typeof vi.fn> } }
}
test('a newer game that is ready is used at the start', async () => {
  const w = workers({ waiting: true })
  const reload = vi.fn()
  expect(await useNewest(w, reload)).toBe(true)
  expect(w.waiting.postMessage).toHaveBeenCalledWith('use now')
  expect(reload).toHaveBeenCalledOnce()
})
test('without one, or when it does not answer, the game just opens', async () => {
  const reload = vi.fn()
  expect(await useNewest(workers(), reload)).toBe(false)
  expect(await useNewest(workers({ waiting: true, controlled: false }), reload)).toBe(false)
  expect(await useNewest(workers({ waiting: true, obeys: false }), reload, 5)).toBe(false)
  expect(await useNewest(undefined, reload)).toBe(false)
  expect(reload).not.toHaveBeenCalled()
})
test('a browser that will not keep files does no harm', async () => {
  const w = workers()
  await keepOffline(w)
  expect(w.register).toHaveBeenCalledWith('sw.js')
  const no = Object.assign(new EventTarget(), { getRegistration: () => Promise.reject(new Error('no')), register: () => Promise.reject(new Error('no')) }) as unknown as ServiceWorkerContainer
  await expect(keepOffline(no)).resolves.toBeUndefined()
  expect(await useNewest(no, vi.fn())).toBe(false)
})
