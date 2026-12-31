import { beforeEach, expect, test, vi } from 'vitest'
import { createSound, readSetting } from './player'
import { GARDEN, SOUNDS } from './sounds'

/** Stands in for the browser's Web Audio, and notes what is played. */
class Context extends EventTarget {
  #state = 'suspended'
  get state() {
    return this.#state
  }
  set state(s) {
    if (s === this.#state) return
    this.#state = s
    this.dispatchEvent(new Event('statechange'))
  }
  currentTime = 0
  destination = {}
  gains: { gain: { value: number }; connect: (to: unknown) => void; to?: unknown }[] = []
  started: { file: string; loop: boolean; loopStart: number; loopEnd: number; gain: number }[] = []
  // As in a browser, neither is done at once.
  resume = vi.fn(async () => {
    await Promise.resolve()
    this.state = 'running'
  })
  suspend = vi.fn(async () => {
    await Promise.resolve()
    this.state = 'suspended'
  })
  createGain() {
    const g = { gain: { value: 1 }, to: undefined as unknown, connect: (to: unknown) => void (g.to = to) }
    this.gains.push(g)
    return g
  }
  createBufferSource() {
    let through: { gain: { value: number } }
    const s = {
      buffer: null as { file: string } | null,
      loop: false,
      loopStart: 0,
      loopEnd: 0,
      connect: (g: typeof through) => void (through = g),
      start: () => void this.started.push({ file: s.buffer!.file, loop: s.loop, loopStart: s.loopStart, loopEnd: s.loopEnd, gain: through.gain.value }),
    }
    return s
  }
  async decodeAudioData(bytes: { file: string }) {
    if (bytes.file.startsWith('broken')) throw new Error('damaged')
    return { file: bytes.file }
  }
}
let ctx: Context
let made: number
let waits: number
const setUp = (o: { missing?: string[]; failsOnce?: string[]; muted?: boolean; volume?: number } = {}) => {
  ctx = new Context()
  made = 0
  waits = 0
  const failed = new Set<string>()
  return createSound({
    wait: async () => void waits++,
    makeContext: () => (made++, ctx as unknown as AudioContext),
    fetchFile: async (file) => {
      if (o.missing?.includes(file)) throw new Error('not there')
      if (o.failsOnce?.includes(file) && !failed.has(file)) {
        failed.add(file)
        throw new Error('no network')
      }
      return { file } as unknown as ArrayBuffer
    },
    setting: { volume: o.volume ?? 1, muted: o.muted ?? false },
    random: () => 0,
  })
}
const settle = () => new Promise((r) => setTimeout(r))
const effects = () => ctx.started.filter((s) => s.file !== GARDEN.file)
const ready = async (o = {}) => {
  const s = setUp(o)
  await s.load()
  s.tapped()
  await settle()
  return s
}
beforeEach(() => vi.restoreAllMocks())

test('nothing plays, and no sound system is made, before the first tap', async () => {
  const s = setUp()
  await s.load()
  s.play('coins')
  expect(made).toBe(0)
})
test('after a tap sounds play, over a quiet garden that never ends', async () => {
  const s = await ready()
  s.play('coins')
  expect(effects()).toMatchObject([{ file: 'coins.mp3', loop: false, gain: SOUNDS.coins.volume }])
  expect(ctx.started.filter((x) => x.loop)).toMatchObject([{ file: GARDEN.file, loopStart: GARDEN.loop[0], loopEnd: GARDEN.loop[1] }])
})
test('a tap before the files have come is not wasted', async () => {
  const s = setUp()
  s.tapped()
  await settle()
  s.play('coins')
  expect(effects()).toHaveLength(0)
  await s.load()
  await settle()
  s.play('coins')
  expect(effects()).toHaveLength(1)
  expect(made).toBe(1)
})
test('a sound can be played softer, as from farther away', async () => {
  const s = await ready()
  s.play('fox', 0.5)
  expect(effects()[0].gain).toBeCloseTo(SOUNDS.fox.volume / 2)
})
test('the same sound is not stacked on itself', async () => {
  const s = await ready()
  s.play('coins')
  s.play('coins')
  expect(effects()).toHaveLength(1)
  ctx.currentTime = 0.5
  s.play('coins')
  expect(effects()).toHaveLength(2)
})
test('the volume turns everything down, and mute stops it', async () => {
  const s = await ready()
  s.set({ volume: 0.5, muted: false })
  expect(ctx.gains.find((g) => g.to === ctx.destination)!.gain.value).toBeCloseTo(0.25)
  s.set({ volume: 0.5, muted: true })
  await settle()
  expect(ctx.state).toBe('suspended')
  s.play('coins')
  expect(effects()).toHaveLength(0)
  s.set({ volume: 0.5, muted: false })
  await settle()
  s.play('coins')
  expect(effects()).toHaveLength(1)
})
test('a muted game makes no sound system until it is wanted', async () => {
  const s = await ready({ muted: true })
  expect(made).toBe(0)
  s.set({ volume: 1, muted: false })
  await settle()
  s.play('coins')
  expect(effects()).toHaveLength(1)
})
test('turning the sound back on can be heard as soon as it runs', async () => {
  const s = await ready()
  await s.set({ volume: 1, muted: true })
  await s.set({ volume: 1, muted: false })
  s.play('coins')
  expect(effects()).toHaveLength(1)
})
test('muting or hiding while the sound is still starting wins', async () => {
  const s = setUp()
  await s.load()
  s.tapped()
  void s.set({ volume: 1, muted: true })
  await settle()
  expect(ctx.state).toBe('suspended')
  void s.set({ volume: 1, muted: false })
  s.setQuiet(true)
  s.setQuiet(false)
  await settle()
  expect(ctx.state).toBe('running')
})
test('hidden and shown again in a blink, the sound still runs', async () => {
  const s = await ready()
  s.setQuiet(true)
  s.setQuiet(false)
  await settle()
  expect(ctx.state).toBe('running')
})
test('after a phone call interrupted it, the sound follows what is wanted now', async () => {
  const s = await ready()
  ctx.state = 'interrupted'
  void s.set({ volume: 1, muted: true })
  // The phone gives the sound back by itself.
  ctx.state = 'running'
  await settle()
  expect(ctx.state).toBe('suspended')
})
test('a phone that refuses to give the sound back is not asked forever', async () => {
  await ready()
  ctx.resume.mockClear()
  ctx.resume.mockRejectedValue(new Error('not now'))
  ctx.state = 'interrupted'
  await settle()
  expect(ctx.resume.mock.calls.length).toBeLessThan(3)
})
test('a file lost to a bad moment of the network is fetched again', async () => {
  const s = await ready({ failsOnce: ['coins.mp3'] })
  s.play('coins')
  expect(effects()).toHaveLength(1)
  expect(waits).toBe(1)
})
test('volume zero is as good as mute', async () => {
  await ready({ volume: 0 })
  expect(made).toBe(0)
})
test('the sound rests while the game is hidden, also when tapped, and comes back', async () => {
  const s = await ready()
  s.setQuiet(true)
  await settle()
  s.tapped()
  await settle()
  expect(ctx.state).toBe('suspended')
  s.setQuiet(false)
  await settle()
  expect(ctx.state).toBe('running')
  expect(ctx.started.filter((x) => x.loop)).toHaveLength(1)
})
test('hidden and shown again before any tap still makes nothing', async () => {
  const s = setUp()
  s.setQuiet(true)
  s.setQuiet(false)
  expect(made).toBe(0)
})
test('a missing file leaves only that sound out', async () => {
  const s = await ready({ missing: ['coins.mp3', GARDEN.file] })
  s.play('coins')
  s.play('fox')
  expect(ctx.started.map((x) => x.file)).toEqual(['fox.mp3'])
})
test('a browser without sound plays on in silence', async () => {
  const s = createSound({ wait: async () => {}, makeContext: () => null, fetchFile: async () => new ArrayBuffer(0), setting: { volume: 1, muted: false }, random: () => 0 })
  await s.load()
  expect(() => (s.tapped(), s.play('coins'), s.setQuiet(true))).not.toThrow()
})
test('what was remembered is read back, and nonsense is not', () => {
  expect(readSetting('{"volume":0.3,"muted":true}')).toEqual({ volume: 0.3, muted: true })
  for (const bad of [null, '', 'x', 'null', '{"volume":7,"muted":false}', '{"volume":"1"}']) expect(readSetting(bad)).toEqual({ volume: 0.7, muted: false })
})
