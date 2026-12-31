import * as THREE from 'three'
import { loft, skin, type Ring } from '../loft'
import { instances, layCard, makeRandom, oneMeshPerMaterial, type Placed } from '../materials'
import type { Quality } from '../quality'
import type { BirdMood } from './animate'
import type { BirdLook } from './looks'
import { createBird, type BirdView } from './model'

export type ChickStage = 'hatchling' | 'fledgling'
const FEATHERED_AT = 1
export const chickStage = (ageDays: number): ChickStage => (ageDays < FEATHERED_AT ? 'hatchling' : 'fledgling')

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const { smoothstep, lerp } = THREE.MathUtils

/** Smooth random bumps, from -1 to 1. */
function bumps(x: number, y: number, z: number) {
  const at = (a: number, b: number, c: number) => {
    const s = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453
    return (s - Math.floor(s)) * 2 - 1
  }
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)]
  const [u, v, w] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f))
  const row = (b: number, c: number) => lerp(at(i, b, c), at(i + 1, b, c), u)
  return lerp(lerp(row(j, k), row(j + 1, k), v), lerp(row(j, k + 1), row(j + 1, k + 1), v), w)
}

const FLESH = new THREE.Color('#d97c5f')
const PALE = new THREE.Color('#e8a883')
const FOLD = new THREE.Color('#b4513f')
const EYE = new THREE.Color('#3d2c38')
/** Bare skin: soft folds, blotches, and paler on top. */
function flesh(g: THREE.BufferGeometry, folds: number, extra?: (p: THREE.Vector3, c: THREE.Color, n: THREE.Vector3) => void) {
  const p = g.attributes.position
  const normal = g.attributes.normal
  const colors: number[] = []
  const at = V(0, 0, 0)
  const n = V(0, 0, 0)
  for (let i = 0; i < p.count; i++) {
    at.fromBufferAttribute(p, i)
    n.fromBufferAttribute(normal, i)
    // Folds run across the body, so they change quickly along it.
    const fold = bumps(at.x * 160, at.y * 160, at.z * 620)
    const c = FLESH.clone()
      .lerp(PALE, 0.3 * smoothstep(n.y, 0, 0.9))
      .lerp(FOLD, 0.42 * smoothstep(-fold, -0.1, 0.8) + 0.14 * bumps(at.x * 420, at.y * 420, at.z * 420))
      // Little light reaches the side it lies on.
      .multiplyScalar(0.35 + 0.65 * smoothstep(n.y, -0.7, 0.35))
    at.addScaledVector(n, fold * folds)
    extra?.(at, c, n)
    p.setXYZ(i, at.x, at.y, at.z)
    colors.push(c.r, c.g, c.b)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  g.computeVertexNormals()
  g.deleteAttribute('uv')
  return g
}

function createHatchling(look: BirdLook, q: Quality, seed: number): BirdView {
  const { next, range } = makeRandom(seed * 53 + 7)
  const root = new THREE.Group()
  const body = new THREE.Group()
  root.add(body)
  const skinMat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.5, clearcoat: 0.15, clearcoatRoughness: 0.55 })
  const fine = q === 'low' ? 0.6 : 1
  const limb = (rings: Ring[], long = 14, round = 12, folds = 0.00012) => {
    const m = loft(rings, skinMat, Math.ceil(long * fine), Math.ceil(round * fine))
    flesh(m.geometry, folds)
    // Shadows are too coarse for something this small, so it only receives them.
    m.castShadow = false
    return m
  }

  // Lying on a round belly, with the neck not yet able to hold the head up for long.
  const trunk: Ring[] = [
    [0, 0.0075, -0.0195, 0.0022, 0.0022],
    [0, 0.0092, -0.0155, 0.0078, 0.0068],
    [0, 0.0106, -0.0075, 0.0119, 0.0104],
    [0, 0.0108, 0.0015, 0.0108, 0.0098],
    [0, 0.0112, 0.0085, 0.0066, 0.0064],
    [0, 0.0122, 0.0145, 0.0047, 0.0046],
  ]
  body.add(limb(trunk, 60, 40, 0.00032))
  for (const s of [-1, 1]) {
    // Wings are small bare arms, folded at the elbow.
    body.add(limb([[s * 0.0085, 0.0145, 0.0045, 0.0026, 0.0026], [s * 0.0128, 0.0118, -0.0005, 0.0022, 0.0021], [s * 0.0142, 0.0088, -0.0045, 0.0019, 0.0018], [s * 0.0136, 0.0066, -0.0005, 0.0015, 0.0013], [s * 0.0128, 0.0055, 0.0032, 0.0007, 0.0006]], 20, 12))
    // Legs lie out to the sides.
    body.add(limb([[s * 0.0075, 0.0058, -0.0085, 0.0034, 0.0033], [s * 0.0125, 0.0036, -0.0065, 0.0023, 0.0022], [s * 0.0142, 0.0018, -0.0015, 0.0015, 0.0014], [s * 0.0146, 0.0013, 0.0018, 0.0012, 0.001]], 16, 12))
    for (const k of [-0.6, 0.15, 0.8])
      body.add(limb([[s * 0.0146, 0.0013, 0.0014, 0.0009, 0.0008], [s * (0.0146 + 0.0016 * k), 0.001, 0.0042, 0.0007, 0.0006], [s * (0.0146 + 0.0024 * k), 0.0007, 0.0062, 0.0003, 0.0003]], 6, 8, 0))
  }

  // The head is large, and the eyes show dark through closed lids.
  const neck = new THREE.Group()
  neck.position.set(0, 0.0118, 0.0125)
  body.add(neck)
  const HEAD = V(0, 0.0012, 0.0065)
  const SIZE = V(0.0079, 0.0076, 0.0092)
  const ball = new THREE.SphereGeometry(1, Math.ceil(56 * fine), Math.ceil(44 * fine))
  const eyes = [-1, 1].map((s) => V(s * 0.74, 0.46, 0.4).normalize())
  const place = ball.attributes.position
  for (let i = 0; i < place.count; i++) {
    const n = V(0, 0, 0).fromBufferAttribute(place, i)
    const swell = eyes.reduce((most, e) => Math.max(most, Math.exp(-((n.angleTo(e) / 0.34) ** 2))), 0)
    const out = 1 + 0.22 * swell
    // The face narrows toward the beak.
    const face = 1 - 0.24 * smoothstep(n.z, 0.45, 1)
    place.setXYZ(i, HEAD.x + n.x * SIZE.x * out * face, HEAD.y + n.y * SIZE.y * out * face, HEAD.z + n.z * SIZE.z)
  }
  ball.computeVertexNormals()
  flesh(ball, 0.00014, (p, c) => {
    const n = V((p.x - HEAD.x) / SIZE.x, (p.y - HEAD.y) / SIZE.y, (p.z - HEAD.z) / SIZE.z).normalize()
    for (const e of eyes) {
      const a = n.angleTo(e)
      c.lerp(EYE, 0.86 * (1 - smoothstep(a, 0.16, 0.42)))
      // The closed lids meet in a fine line.
      if (a < 0.36) c.multiplyScalar(1 - 0.45 * (1 - smoothstep(Math.abs(n.y - e.y + 0.08), 0.012, 0.05)))
    }
  })
  const skull = new THREE.Mesh(ball, skinMat)
  skull.receiveShadow = true
  neck.add(skull)
  const horn = new THREE.MeshPhysicalMaterial({ color: '#e3a083', roughness: 0.4, clearcoat: 0.3 })
  neck.add(
    loft([[0, 0.001, 0.0136, 0.003, 0.0027], [0, 0.0008, 0.0157, 0.0026, 0.0023], [0, -0.0001, 0.0174, 0.0017, 0.0016], [0, -0.0015, 0.0181, 0.0007, 0.0007], [0, -0.0024, 0.0178, 0.0002, 0.0002]], horn, 16, 14),
    loft([[0, -0.0017, 0.0136, 0.0026, 0.0016], [0, -0.0019, 0.0157, 0.0021, 0.0012], [0, -0.0016, 0.017, 0.0008, 0.0006]], horn, 10, 12),
  )
  // The egg tooth, which cut the shell.
  const tooth = new THREE.Mesh(new THREE.SphereGeometry(0.0006, 8, 6), horn)
  tooth.position.set(0, 0.0012, 0.0175)
  neck.add(tooth)
  for (const m of neck.children) m.castShadow = false
  oneMeshPerMaterial(neck)
  oneMeshPerMaterial(body, neck.children)

  // Down, thickest along the back. Blue birds hatch with white down, the others with orange.
  const blue = ['lovebird-masked-blue', 'lovebird-dutch-blue', 'lovebird-violet'].includes(look.id)
  const [deep, light] = (blue ? ['#d8c3a8', '#fbeeda'] : ['#d9774d', '#f0a67c']).map((c) => new THREE.Color(c))
  // One tuft: soft threads from a single root, each curling its own way.
  const threads = q === 'low' ? 5 : 6
  const bends = q === 'low' ? 2 : 3
  const pos: number[] = []
  const index: number[] = []
  for (let i = 0; i < threads; i++) {
    const spread = (i / (threads - 1)) * 2 - 1
    const curl = range(-0.5, 0.5)
    const tall = range(0.65, 1)
    const start = pos.length / 3
    for (let j = 0; j <= bends; j++) {
      const t = j / bends
      const x = spread * 0.62 * t + curl * t * t * 0.7
      const w = 0.026 * (1 - t * 0.85)
      const y = tall * Math.sin(t * 1.35)
      const z = 0.45 * t * t + range(-0.1, 0.1) * t
      pos.push(x - w, y, z, x + w, y, z)
      if (j) index.push(start + j * 2 - 2, start + j * 2 - 1, start + j * 2, start + j * 2 - 1, start + j * 2 + 1, start + j * 2)
    }
  }
  const wisp = new THREE.BufferGeometry()
  wisp.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  // Lit like the skin below it, which keeps the fluff soft.
  wisp.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((_, i) => (i % 3 === 2 ? 1 : 0)), 3))
  wisp.setIndex(index)
  const downMat = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.9 })
  const count = { low: 800, medium: 1050, high: 1400 }[q]
  const thick = Math.sqrt(1_400 / count) ** 0.7
  const tuft = (at: THREE.Vector3, n: THREE.Vector3, sweep: THREE.Vector3, size: number): Placed => ({
    m: layCard(at, sweep.add(V(range(-1, 1), range(-0.6, 0.6), range(-0.5, 0.9))), n, size * range(0.6, 1.1) * thick, size * range(0.55, 1.15), range(0.15, 0.75)),
    c: deep.clone().lerp(light, next()),
  })
  const back = skin(trunk)
  const onBack: Placed[] = []
  while (onBack.length < count * 0.8) {
    const a = range(-0.5, Math.PI + 0.5)
    const p = back(range(0.06, 0.93), a)
    if (next() > 0.35 + 0.65 * Math.max(0, Math.sin(a))) continue
    onBack.push(tuft(p.point, p.out, V(0, 0, -1), 0.0046))
  }
  body.add(instances(wisp, downMat, onBack, false))
  const onHead: Placed[] = []
  while (onHead.length < count * 0.2) {
    const n = V(range(-1, 1), range(0, 1), range(-1, 0.75))
    if (n.length() > 1 || n.length() < 0.2) continue
    n.normalize()
    if (n.z > 0.35 || eyes.some((e) => n.angleTo(e) < 0.55)) continue
    onHead.push(tuft(n.clone().multiply(SIZE).add(HEAD), n, V(0, 0, -1), 0.0028))
  }
  neck.add(instances(wisp, downMat, onHead, false))

  let mood: BirdMood = 'idle'
  let clock = seed * 1.7
  let lift = 0
  return {
    root,
    height: 0.021,
    setMood(m) {
      mood = m
    },
    // Newborns are only seen up close, in the open nest box.
    setFar() {},
    moveTo(s) {
      root.position.copy(s.position)
      root.rotation.y = s.yaw
    },
    update(dt) {
      clock += dt
      // It breathes fast, lifts its wobbly head now and then, and begs when food comes.
      const breath = Math.sin(clock * 7) * 0.012
      body.scale.set(1 + breath, 1 + breath, 1)
      const begging = mood === 'eat' || mood === 'treat'
      const wanted = begging ? 1 : mood === 'sleep' || mood === 'sick' ? 0 : smoothstep(Math.sin(clock * 0.55), 0.55, 0.8)
      lift += (wanted - lift) * Math.min(1, dt * 3)
      const shake = lift * (0.06 * Math.sin(clock * 9) + (begging ? 0.12 * Math.sin(clock * 14) : 0))
      neck.rotation.set(0.24 - 0.85 * lift + shake, 0.3 * Math.sin(clock * 0.4) + shake, 0.1 * (1 - lift))
    },
  }
}

export function createChick(look: BirdLook, stage: ChickStage, q: Quality, seed: number): BirdView {
  return stage === 'hatchling' ? createHatchling(look, q, seed) : createBird(look, q, seed, true)
}
