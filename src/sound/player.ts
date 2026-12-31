import { filesOf, GARDEN, SOUND_IDS, SOUNDS, type SoundId } from './sounds'

export interface SoundSetting {
  /** From 0 to 1. */
  volume: number
  muted: boolean
}
export function readSetting(text: string | null): SoundSetting {
  try {
    const x = JSON.parse(text ?? '')
    if (typeof x.volume === 'number' && x.volume >= 0 && x.volume <= 1) return { volume: x.volume, muted: x.muted === true }
  } catch {
    // Nothing useful was remembered.
  }
  return { volume: 0.7, muted: false }
}

export interface SoundDeps {
  /** Null when the browser has no Web Audio. */
  makeContext(): AudioContext | null
  fetchFile(file: string): Promise<ArrayBuffer>
  setting: SoundSetting
  random(): number
  /** A pause before a file that did not come is tried again. */
  wait(): Promise<void>
}
export interface Sound {
  /** Fetches the files. Without them the game is silent, and nothing else changes. */
  load(): Promise<void>
  /** Browsers allow sound only after a tap or a key, so every one is told here. */
  tapped(): void
  play(id: SoundId, volume?: number): void
  /** Done when the sound runs or rests as asked. */
  set(setting: SoundSetting): Promise<void>
  /** While the game is hidden or resting. */
  setQuiet(quiet: boolean): void
}
/** Seconds before the same sound may start again. */
const APART = 0.12
/** How often a file is asked for. */
const TRIES = 3

export function createSound(d: SoundDeps): Sound {
  let { setting } = d
  let allowed = false
  let quiet = false
  let context: AudioContext | null = null
  let master: GainNode | null = null
  let gardenOn = false
  const files = new Map<string, ArrayBuffer>()
  const ready = new Map<string, AudioBuffer>()
  const playedAt = new Map<SoundId, number>()

  const start = (buffer: AudioBuffer, volume: number, loop?: readonly [number, number]) => {
    const source = context!.createBufferSource()
    const gain = context!.createGain()
    source.buffer = buffer
    gain.gain.value = volume
    if (loop) {
      source.loop = true
      ;[source.loopStart, source.loopEnd] = loop
    }
    source.connect(gain)
    gain.connect(master!)
    source.start()
  }
  const decode = () => {
    if (!context) return
    for (const [file, bytes] of files) {
      files.delete(file)
      context.decodeAudioData(bytes).then(
        (buffer) => {
          ready.set(file, buffer)
          if (file !== GARDEN.file || gardenOn) return
          gardenOn = true
          start(buffer, GARDEN.volume, GARDEN.loop)
        },
        (e) => console.warn(`${file} cannot be played`, e),
      )
    }
  }
  /** Makes the sound system run or rest, as things are now. */
  const wanted = () => allowed && !quiet && !setting.muted && setting.volume > 0
  const settle = async () => {
    if (wanted() && !context) {
      context = d.makeContext()
      if (!context) return
      master = context.createGain()
      master.connect(context.destination)
      // Starting and stopping take a moment, and a phone call can do either. What is wanted may have changed by then.
      context.addEventListener('statechange', () => void settle())
      decode()
    }
    if (!context || !master) return
    // Ears hear half the strength as much more than half as loud.
    master.gain.value = setting.volume ** 2
    if (wanted() && context.state !== 'running') await context.resume().catch(() => {})
    else if (!wanted() && context.state === 'running') await context.suspend().catch(() => {})
  }
  return {
    async load() {
      await Promise.all(
        [...SOUND_IDS.flatMap(filesOf), GARDEN.file].map(async (file) => {
          for (let left = TRIES - 1; ; left--) {
            try {
              files.set(file, await d.fetchFile(file))
              return decode()
            } catch (e) {
              if (!left) return console.warn(`${file} could not be fetched`, e)
              await d.wait()
            }
          }
        }),
      )
    },
    tapped() {
      allowed = true
      void settle()
    },
    play(id, volume = 1) {
      if (context?.state !== 'running') return
      const now = context.currentTime
      if (now - (playedAt.get(id) ?? -Infinity) < APART) return
      const takes = filesOf(id).flatMap((f) => ready.get(f) ?? [])
      if (!takes.length) return
      playedAt.set(id, now)
      start(takes[Math.floor(d.random() * takes.length)], SOUNDS[id].volume * volume)
    },
    set(next) {
      setting = next
      return settle()
    },
    setQuiet(on) {
      quiet = on
      void settle()
    },
  }
}
