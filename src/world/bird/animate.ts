export type BirdMood = 'idle' | 'hop' | 'eat' | 'drink' | 'sleep' | 'sick' | 'treat'
export const MOODS: BirdMood[] = ['idle', 'hop', 'eat', 'drink', 'sleep', 'sick', 'treat']

/** Angles in radians, lift in meters. Pitch is positive when the head or body tips forward and down. */
export interface BirdPose {
  bodyPitch: number
  bodyLift: number
  headYaw: number
  headPitch: number
  headRoll: number
  /** 0 is folded. */
  wing: number
  /** 0 is open, 1 is closed. */
  eyelid: number
  /** 0 is sleek, 1 is fully puffed. */
  puff: number
}

const smooth = (x: number) => {
  const t = Math.min(1, Math.max(0, x))
  return t * t * (3 - 2 * t)
}
/** A repeatable number from -1 to 1. */
const chance = (n: number, seed: number) => {
  const s = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453
  return (s - Math.floor(s)) * 2 - 1
}
/** Birds look around in quick turns with still pauses between them. */
const glance = (t: number, seed: number, every: number, turn = 0.16) => {
  const n = Math.floor(t / every)
  const into = t - n * every
  const from = chance(n - 1, seed)
  return from + (chance(n, seed) - from) * smooth(into / turn)
}
const blink = (t: number, seed: number) => {
  const every = 3.1 + chance(1, seed) * 0.6
  const into = (t + seed) % every
  return into < 0.18 ? Math.sin((into / 0.18) * Math.PI) : 0
}
const wave = (t: number, hz: number, shift = 0) => Math.sin(t * hz * Math.PI * 2 + shift)

export function poseFor(mood: BirdMood, t: number, seed: number): BirdPose {
  const breath = wave(t, 0.9, seed)
  const idle: BirdPose = {
    bodyPitch: 0.03 * wave(t, 0.13, seed),
    bodyLift: 0.0004 * breath,
    headYaw: 0.75 * glance(t, seed, 1.7),
    headPitch: 0.16 * glance(t, seed + 5, 2.3),
    headRoll: 0.2 * glance(t, seed + 9, 3.1, 0.3),
    wing: 0,
    eyelid: blink(t, seed),
    puff: 0.06 + 0.03 * breath,
  }
  switch (mood) {
    case 'idle':
      return idle
    case 'hop': {
      const up = Math.abs(wave(t, 1.1, seed))
      return { ...idle, bodyLift: 0.022 * up, bodyPitch: 0.12 * up, wing: 0.18 * up, headYaw: idle.headYaw * 0.4 }
    }
    case 'eat': {
      // Dip to the food, peck, then lift the head to crack the seed.
      const phase = (t * 0.45 + seed * 0.37) % 1
      const dip = smooth(phase / 0.12) * (1 - smooth((phase - 0.45) / 0.14))
      return {
        ...idle,
        bodyPitch: 0.62 * dip,
        headPitch: 0.62 * dip + 0.1 * dip * wave(t, 3.2) + (1 - dip) * 0.05 * wave(t, 4),
        headYaw: idle.headYaw * 0.25 * (1 - dip),
        headRoll: idle.headRoll * 0.3,
      }
    }
    case 'drink': {
      // Tip down to sip, then tip back to swallow.
      const phase = (t * 0.4 + seed * 0.29) % 1
      const dip = smooth(phase / 0.15) * (1 - smooth((phase - 0.4) / 0.15))
      const back = smooth((phase - 0.5) / 0.12) * (1 - smooth((phase - 0.8) / 0.15))
      return { ...idle, bodyPitch: 0.35 * dip - 0.06 * back, headPitch: 0.6 * dip - 0.4 * back, headYaw: 0, headRoll: 0 }
    }
    case 'sleep': {
      const slow = wave(t, 0.35, seed)
      return { bodyPitch: 0.05, bodyLift: -0.004, headYaw: 0.35 * Math.sign(chance(2, seed) || 1), headPitch: 0.34 + 0.02 * slow, headRoll: 0.12, wing: 0, eyelid: 1, puff: 0.6 + 0.06 * slow }
    }
    case 'sick': {
      const slow = wave(t, 0.5, seed)
      return {
        bodyPitch: 0.16 + 0.02 * slow,
        bodyLift: -0.004,
        headYaw: 0.18 * glance(t, seed, 4.5, 0.7),
        headPitch: 0.26,
        headRoll: 0.06,
        wing: 0.09,
        eyelid: 0.55 + 0.12 * slow,
        puff: 0.85 + 0.05 * wave(t, 1.6),
      }
    }
    case 'treat': {
      const up = Math.abs(wave(t, 1.5, seed))
      return { ...idle, bodyLift: 0.014 * up, bodyPitch: -0.06, headPitch: -0.22 + 0.12 * wave(t, 1.5), headYaw: 0.25 * wave(t, 0.5, seed), wing: 0.3 + 0.16 * wave(t, 6), eyelid: 0 }
    }
  }
}

export function blendPose(a: BirdPose, b: BirdPose, k: number): BirdPose {
  if (k <= 0) return a
  if (k >= 1) return b
  const out = { ...a }
  for (const key of Object.keys(a) as (keyof BirdPose)[]) out[key] = a[key] + (b[key] - a[key]) * k
  return out
}
