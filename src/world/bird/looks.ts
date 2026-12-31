import * as THREE from 'three'

/** Body proportions compared with a lovebird, which is 1 everywhere. */
export interface Shape {
  label: string
  size: number
  /** Height of the trunk, and how wide it is. */
  stretch: number
  width: number
  head: number
  /** How far the body narrows toward the head. */
  neck: number
  beak: number
  wing: number
  tail: number
  /** 0 is a fan of equal feathers, 1 tapers to a point. */
  taper: number
  /** Length of the crest compared with the head. */
  crest: number
  foot: number
}

export type SpeciesId = 'lovebird' | 'budgie' | 'cockatiel' | 'conure' | 'africanGrey' | 'macaw'
export const SPECIES: Record<SpeciesId, Shape> = {
  lovebird: { label: 'Lovebird', size: 1, stretch: 1, width: 1, head: 1, neck: 0.95, beak: 1, wing: 1, tail: 1, taper: 0.3, crest: 0, foot: 1 },
  budgie: { label: 'Budgie', size: 0.82, stretch: 1.1, width: 0.88, head: 0.95, neck: 0.9, beak: 0.62, wing: 1.12, tail: 2, taper: 0.8, crest: 0, foot: 0.95 },
  cockatiel: { label: 'Cockatiel', size: 1.32, stretch: 1.14, width: 0.93, head: 0.84, neck: 0.86, beak: 0.76, wing: 1.25, tail: 2.3, taper: 0.7, crest: 1, foot: 0.85 },
  conure: { label: 'Conure', size: 1.22, stretch: 1.12, width: 0.92, head: 0.94, neck: 0.88, beak: 1.02, wing: 1.15, tail: 2.1, taper: 0.75, crest: 0, foot: 0.95 },
  africanGrey: { label: 'African grey', size: 2, stretch: 1.1, width: 1, head: 0.9, neck: 0.88, beak: 1.22, wing: 1.2, tail: 1.05, taper: 0.1, crest: 0, foot: 0.85 },
  macaw: { label: 'Macaw', size: 2.75, stretch: 1.22, width: 0.9, head: 0.92, neck: 0.88, beak: 1.5, wing: 1.35, tail: 3.6, taper: 0.8, crest: 0, foot: 0.85 },
}

export type Edging = 'none' | 'pale' | 'bold'
export interface BirdLook {
  id: string
  species: SpeciesId
  label: string
  /** `t` runs from the tail (0) to the neck (1); `front` from the back (-1) to the belly (1). */
  body(t: number, front: number): THREE.Color
  /** `t` runs from the wing tip (0) to the shoulder (1); `front` from the rear edge (-1) to the leading edge (1). */
  wing(t: number, front: number): THREE.Color
  /** Long flight feathers, from the innermost (0) to the longest (1). */
  quill(k: number): THREE.Color
  /** From the middle feathers (0) to the outer ones (1). */
  tail(k: number): THREE.Color
  /** `n` points out from the head: x to the side, y up, z to the beak. Null leaves bare skin. */
  head(n: THREE.Vector3): THREE.Color | null
  /** Feathers with a light rim, as on a budgie's wings or an African grey's neck. */
  edging: { body: Edging; wing: Edging; head: Edging }
  under: { body: string; wing: string; head: string }
  beak: [string, string]
  /** The soft skin above the beak. */
  cere: string
  iris: string
  eyeRing: { color: string; size: number }
  foot: string
  crest?: string
}

const cache = new Map<string, THREE.Color>()
const hex = (h: string) => {
  if (!cache.has(h)) cache.set(h, new THREE.Color(h))
  return cache.get(h)!
}
const step = THREE.MathUtils.smoothstep
const solid = (h: string) => hex(h).clone()
/** Starts with a color and lays others over it by strength. */
const layers = (base: string, ...over: [string, number][]) => {
  const c = solid(base)
  for (const [h, k] of over) c.lerp(hex(h), THREE.MathUtils.clamp(k, 0, 1))
  return c
}
const none = { body: 'none', wing: 'none', head: 'none' } as const
/** 1 inside a round spot on the side of the head, 0 outside. */
const spot = (n: THREE.Vector3, y: number, z: number, r: number) => 1 - step(Math.hypot(n.y - y, n.z - z) + (Math.abs(n.x) < 0.45 ? 1 : 0), r * 0.75, r)

// --- Lovebirds

function peachFaced(o: { id: string; label: string; body: string; belly: string; back: string; wing: string; quill: string; rump: string; tail: string; tailTip: string; face: string; brow: string; cheek: string; beak?: [string, string]; foot?: string }): BirdLook {
  return {
    id: o.id,
    species: 'lovebird',
    label: o.label,
    body: (t, f) =>
      t < 0.24 && f < 0.1
        ? solid(o.rump)
        : layers(o.back, [o.belly, step(f, -0.4, 0.7)], [o.cheek, 0.5 * step(t + f * 0.14, 0.8, 0.9)], [o.face, step(t + f * 0.16, 0.85, 0.99)]),
    wing: (t) => layers(o.wing, [o.body, 0.7 * step(t, 0.3, 1)]),
    quill: (k) => layers(o.quill, [o.wing, 0.45 * (1 - k)]),
    tail: (k) => layers(o.tail, [o.tailTip, 0.5 * k]),
    head: (n) => {
      const mask = step(n.z * 0.95 - n.y * 0.22, -0.18, 0.12)
      return layers(o.back, [o.cheek, 0.75 * step(n.z * 0.95 - n.y * 0.22, -0.45, -0.1) * step(-n.y, -0.35, 0.2)], [o.face, mask], [o.brow, mask * step(n.y + n.z * 0.8, 0.82, 1.15)])
    },
    edging: none,
    under: { body: o.belly, wing: o.wing, head: o.brow },
    beak: o.beak ?? ['#e3cba4', '#c4a678'],
    cere: '#d9b79f',
    iris: '#2a160c',
    eyeRing: { color: '#d8d3c8', size: 0.85 },
    foot: o.foot ?? '#a39a92',
  }
}

const maskedBlue: BirdLook = {
  id: 'lovebird-masked-blue',
  species: 'lovebird',
  label: 'Blue masked lovebird',
  body: (t, f) =>
    t < 0.22 && f < 0.1 ? solid('#6f8fc4') : layers('#2f86a8', ['#6cc0d8', step(f, -0.3, 0.6)], ['#f3f2ee', step(t + f * 0.1, 0.62, 0.76)], ['#5d5652', step(t, 0.93, 1.02)]),
  wing: (t) => layers('#1f7896', ['#3a9ab4', 0.7 * step(t, 0.3, 1)]),
  quill: (k) => layers('#15212c', ['#1f7896', 0.4 * (1 - k)]),
  tail: (k) => layers('#2b83a6', ['#23405a', 0.5 * k]),
  head: (n) => layers('#241f1e', ['#6b625d', 0.75 * step(-n.z - n.y * 0.3, 0.3, 0.9)]),
  edging: none,
  under: { body: '#7cc3d6', wing: '#1f7896', head: '#2b2523' },
  beak: ['#efc3bd', '#dba9a2'],
  cere: '#f2e4de',
  iris: '#241510',
  eyeRing: { color: '#f8f7f3', size: 1.9 },
  foot: '#8f9196',
}

// --- Budgies

function budgie(id: string, label: string, body: string, dark: string, face: string, mark: string | null, cere: string, tail: string): BirdLook {
  return {
    id,
    species: 'budgie',
    label,
    body: (t, f) => {
      const back = 1 - step(f, -0.45, -0.1)
      const bars = mark && t > 0.62 ? back * step(Math.sin(t * 95), -0.1, 0.35) : 0
      return layers(dark, [body, step(f, -0.5, 0.2)], [face, back * step(t, 0.55, 0.7)], [mark ?? face, bars], [face, step(t + f * 0.12, 0.93, 1.02)])
    },
    wing: () => solid(face),
    quill: (k) => layers(mark ? '#38424a' : '#f3efd6', [dark, 0.35 * (1 - k)]),
    tail: (k) => layers(tail, [body, 0.55 * k]),
    head: (n) => {
      const behind = step(-n.z + n.y * 0.25, 0.05, 0.3)
      const bars = mark ? behind * step(Math.sin((n.z * 0.8 - n.y * 0.5) * 34), 0, 0.4) : 0
      const cheek = spot(n, -0.42, 0.28, 0.27)
      const dots = mark && n.y < -0.4 && n.y > -0.62 && n.z > 0.25 ? step(Math.cos(Math.atan2(n.x, n.z) * 7), 0.55, 0.8) : 0
      return layers(face, [mark ?? face, bars], [mark ? '#6a63c9' : face, cheek], [mark ?? face, dots])
    },
    edging: { body: 'none', wing: mark ? 'bold' : 'none', head: 'none' },
    under: { body, wing: mark ?? face, head: face },
    beak: ['#d9c08a', '#bfa36e'],
    cere,
    iris: mark ? '#e9e4d8' : '#7a2323',
    eyeRing: { color: '#cfd3d2', size: 0.7 },
    foot: '#a7a3ad',
  }
}

// --- Cockatiels

function cockatiel(o: { id: string; label: string; body: string; belly: string; wing: string; flash: string; quill: string; tail: string; face: string; cheek: string | null; crest: string; pearl?: boolean; beak?: [string, string]; iris?: string; foot?: string }): BirdLook {
  return {
    id: o.id,
    species: 'cockatiel',
    label: o.label,
    body: (_t, f) => layers(o.body, [o.belly, step(f, -0.2, 0.8)]),
    wing: (t, f) => layers(o.wing, [o.flash, step(f, 0.05, 0.4) * step(t, 0.08, 0.2) * (1 - step(t, 0.8, 0.95))]),
    quill: (k) => layers(o.quill, [o.wing, 0.4 * (1 - k)]),
    tail: (k) => layers(o.tail, [o.quill, 0.4 * k]),
    head: (n) => {
      // The throat keeps the body color, so the head flows into the neck.
      const mask = step(n.z * 0.9 + n.y * 0.1, -0.12, 0.3) * step(n.y, -0.85, -0.45)
      return layers(o.body, [o.face, mask], ...(o.cheek ? ([[o.cheek, spot(n, -0.2, 0.12, 0.4)]] as [string, number][]) : []))
    },
    edging: { body: 'none', wing: o.pearl ? 'pale' : 'none', head: 'none' },
    under: { body: o.belly, wing: o.wing, head: o.face },
    beak: o.beak ?? ['#8f8785', '#77706e'],
    cere: '#a9a09c',
    iris: o.iris ?? '#22130d',
    eyeRing: { color: '#bcb8b2', size: 0.6 },
    foot: o.foot ?? '#8f8583',
    crest: o.crest,
  }
}

// --- Parrots

const greenCheek: BirdLook = {
  id: 'conure-green-cheeked',
  species: 'conure',
  label: 'Green-cheeked conure',
  body: (t, f) => layers('#3c8a35', ['#5c9a3a', step(f, -0.2, 0.3)], ['#8d3a2c', 0.75 * step(f, 0.45, 0.85) * step(t, 0.12, 0.25) * (1 - step(t, 0.42, 0.58))], ['#b3a282', step(t + f * 0.12, 0.66, 0.82)], ['#836f59', step(t, 0.92, 1)]),
  wing: (t) => layers('#2f7d33', ['#4a9a3e', 0.6 * step(t, 0.3, 1)]),
  quill: (k) => layers('#225a93', ['#2f7d33', 0.7 * (1 - k)]),
  tail: (k) => layers('#7d2b26', ['#5a2320', 0.5 * k]),
  head: (n) => layers('#4b3a30', ['#5f9b42', spot(n, -0.25, 0.1, 0.55)], ['#7a4a35', 0.6 * step(n.z, 0.75, 0.95)], ['#6e5d4c', step(-n.y, 0.6, 0.9)]),
  edging: { body: 'pale', wing: 'none', head: 'none' },
  under: { body: '#5c9a3a', wing: '#2f7d33', head: '#4b3a30' },
  beak: ['#4c4745', '#3a3533'],
  cere: '#d9d2c6',
  iris: '#3a2114',
  eyeRing: { color: '#f1ede4', size: 1.7 },
  foot: '#6d6664',
}
const sunConure: BirdLook = {
  id: 'conure-sun',
  species: 'conure',
  label: 'Sun conure',
  body: (t, f) => layers('#f6b51c', ['#f08a1c', step(f, 0, 0.7) * step(t, 0.1, 0.3) * (1 - step(t, 0.7, 0.95))], ['#f59a1f', 0.6 * step(t, 0.85, 1)]),
  wing: (t) => layers('#2f8a3c', ['#f5bd22', step(t, 0.38, 0.58)]),
  quill: (k) => layers('#1f4c86', ['#2c8a3e', 0.85 * (1 - k)]),
  tail: (k) => layers('#6f8a2c', ['#24508a', 0.6 * k]),
  head: (n) => layers('#f6a81d', ['#ee5a22', step(n.z * 0.9 + Math.abs(n.x) * 0.25, 0.1, 0.55)], ['#f5a51e', 0.6 * step(n.y, 0.75, 0.95)]),
  edging: none,
  under: { body: '#f3a01d', wing: '#2f8a3c', head: '#f08a22' },
  beak: ['#38322f', '#2b2624'],
  cere: '#e8dfd2',
  iris: '#3b2013',
  eyeRing: { color: '#f3efe6', size: 1.5 },
  foot: '#6f6867',
}
const africanGrey: BirdLook = {
  id: 'african-grey',
  species: 'africanGrey',
  label: 'African grey parrot',
  body: (t, f) => (t < 0.13 ? solid('#c9242b') : layers('#a0a5ab', ['#bdc1c5', step(f, 0, 0.8) * (1 - step(t, 0.55, 0.9))], ['#c3c7cb', 0.6 * (1 - step(t, 0.13, 0.3))])),
  wing: (t) => layers('#7d838a', ['#949aa0', step(t, 0.3, 1)]),
  quill: (k) => layers('#33373d', ['#5f656d', 0.5 * (1 - k)]),
  tail: () => solid('#c41f28'),
  head: (n) => layers('#b0b5ba', ['#ffffff', step(n.z * 0.95 + Math.abs(n.x) * 0.3 - n.y * 0.35, 0.12, 0.45)]),
  edging: { body: 'pale', wing: 'pale', head: 'pale' },
  under: { body: '#8a9097', wing: '#5f656d', head: '#dcdcd8' },
  beak: ['#24221f', '#1b1917'],
  cere: '#dedcd6',
  iris: '#ead98a',
  eyeRing: { color: '#e9e8e3', size: 0.9 },
  foot: '#5c5b5d',
}

/** A macaw's cheek is bare skin crossed by thin rows of tiny feathers. */
function macaw(o: { id: string; label: string; back: string; front: string; throat: string; wing: [string, string, string]; quill: string; tail: string; tailSide: string; crown: string; brow: string; line: string; beak: [string, string] }): BirdLook {
  return {
    id: o.id,
    species: 'macaw',
    label: o.label,
    body: (t, f) => (t < 0.16 && f < 0 ? solid(o.quill) : layers(o.back, [o.front, step(f, -0.25, 0.1)])),
    wing: (t) => layers(o.wing[2], [o.wing[1], step(t, 0.34, 0.44)], [o.wing[0], step(t, 0.6, 0.7)]),
    quill: (k) => layers(o.quill, [o.wing[2], 0.5 * (1 - k)]),
    tail: (k) => layers(o.tail, [o.tailSide, step(k, 0.4, 0.8)]),
    head: (n) => {
      const bare = Math.abs(n.x) > 0.3 && n.z > -0.05 && n.y < 0.5 && n.y > -0.62
      if (bare) return Math.sin((n.y * 1.0 - n.z * 0.35) * 26) > 0.86 && n.z < 0.78 ? solid(o.line) : null
      if (n.y < -0.45 && n.z > -0.1) return solid(o.throat)
      return layers(o.crown, [o.brow, step(n.z + n.y * 0.4, 0.72, 0.95)], [o.front, step(-n.y, 0.1, 0.45) * step(n.z, -0.5, -0.2)])
    },
    edging: none,
    under: { body: o.front, wing: o.wing[1], head: '#efe6df' },
    beak: o.beak,
    cere: '#e9dfd8',
    iris: '#e8dfae',
    eyeRing: { color: '#f0e8e2', size: 0.6 },
    foot: '#4b494a',
  }
}

const all: BirdLook[] = [
  peachFaced({ id: 'lovebird-green', label: 'Green peach-faced lovebird', body: '#63b52c', belly: '#86c93a', back: '#5caa30', wing: '#2f8a34', quill: '#1d2b22', rump: '#2f8fc4', tail: '#3f9a4a', tailTip: '#2fa3a0', face: '#f4744f', brow: '#e2301c', cheek: '#cfd2a8' }),
  peachFaced({ id: 'lovebird-lutino', label: 'Yellow lutino lovebird', body: '#ffc60a', belly: '#ffcb1c', back: '#ffc814', wing: '#fbb908', quill: '#f7f1df', rump: '#f3ecd0', tail: '#fbb51a', tailTip: '#f8f0d8', face: '#f8932b', brow: '#f47c14', cheek: '#fbc95c', beak: ['#efc4a6', '#dba888'], foot: '#e0b3a6' }),
  maskedBlue,
  peachFaced({ id: 'lovebird-dutch-blue', label: 'Dutch blue lovebird', body: '#4fb6a8', belly: '#8ed0bf', back: '#4aae9f', wing: '#2b8d88', quill: '#1d2b33', rump: '#3b7fd0', tail: '#3d9fa6', tailTip: '#2f78b0', face: '#f4dcc6', brow: '#f0a274', cheek: '#dfe3d6' }),
  peachFaced({ id: 'lovebird-violet', label: 'Violet lovebird', body: '#6f63c4', belly: '#9a92dc', back: '#6a5cbc', wing: '#4b3fa0', quill: '#211d33', rump: '#5a35b4', tail: '#5d52b8', tailTip: '#3a2f86', face: '#f3efec', brow: '#efe6e2', cheek: '#dcd9ea' }),
  budgie('budgie-green', 'Green budgie', '#6cc52b', '#3f9a2c', '#f2dc2c', '#23211c', '#3f62c0', '#1f5f7a'),
  budgie('budgie-blue', 'Blue budgie', '#4aa9e0', '#2f83bd', '#f2f2ee', '#26272b', '#4a68c4', '#22407e'),
  budgie('budgie-lutino', 'Yellow budgie', '#fdd01c', '#f6c015', '#ffdc3c', null, '#d9b3c2', '#f3efd0'),
  cockatiel({ id: 'cockatiel-grey', label: 'Grey cockatiel', body: '#6b6663', belly: '#837d79', wing: '#57524f', flash: '#f1efea', quill: '#35312f', tail: '#5b5653', face: '#f4d552', cheek: '#ee6420', crest: '#dfc45c' }),
  cockatiel({ id: 'cockatiel-pearl', label: 'Pearl cockatiel', body: '#a89a86', belly: '#bdae99', wing: '#d8ca92', flash: '#efe6c2', quill: '#6a5b4b', tail: '#b5a372', face: '#f1d255', cheek: '#ee6a26', crest: '#eccf68', pearl: true, foot: '#b89a8c' }),
  cockatiel({ id: 'cockatiel-lutino', label: 'Lutino cockatiel', body: '#fdefcb', belly: '#fff5de', wing: '#fdeabb', flash: '#fff6e0', quill: '#fbe3a6', tail: '#fbd98c', face: '#fbd945', cheek: '#f26a22', crest: '#fbdb45', beak: ['#e3c1a6', '#cfa88c'], iris: '#5a1c17', foot: '#e3b3a6' }),
  cockatiel({ id: 'cockatiel-whiteface', label: 'White-faced cockatiel', body: '#5d5a5a', belly: '#787474', wing: '#4b4848', flash: '#f3f2ef', quill: '#2f2d2d', tail: '#4d4a4a', face: '#f4f3f0', cheek: null, crest: '#b9b6b2' }),
  greenCheek,
  sunConure,
  africanGrey,
  macaw({ id: 'macaw-scarlet', label: 'Scarlet macaw', back: '#c9201c', front: '#d8261f', throat: '#cf241e', wing: ['#cf221d', '#f2bd1f', '#1f5fb4'], quill: '#1c4c9e', tail: '#c4231f', tailSide: '#2459ab', crown: '#d5251f', brow: '#cf231e', line: '#c84a3e', beak: ['#efe3cf', '#25211f'] }),
  macaw({ id: 'macaw-blue-gold', label: 'Blue-and-gold macaw', back: '#1f86c4', front: '#f5a81a', throat: '#23221f', wing: ['#2191cc', '#1f86c4', '#1b6fb4'], quill: '#1a559c', tail: '#1f77b8', tailSide: '#d99a1c', crown: '#2a90c0', brow: '#5f9a3a', line: '#2b2a28', beak: ['#282523', '#1d1b1a'] }),
  macaw({ id: 'macaw-green-winged', label: 'Green-winged macaw', back: '#a81a1e', front: '#b91d20', throat: '#b01c1f', wing: ['#b31c1f', '#3f8a3a', '#2766ae'], quill: '#1f4d98', tail: '#ab2323', tailSide: '#2a5ea6', crown: '#b51c20', brow: '#ad1b1f', line: '#a82c2a', beak: ['#efe4d2', '#25211f'] }),
]
export const BIRD_LOOKS: Record<string, BirdLook> = Object.fromEntries(all.map((l) => [l.id, l]))
