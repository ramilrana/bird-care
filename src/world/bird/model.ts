import * as THREE from 'three'
import type { Seat } from '../cage'
import { loft, skin, type Ring } from '../loft'
import { canvasTexture, cardGeometry, instances, layCard, makeRandom, oneMeshPerMaterial, standard, type Placed } from '../materials'
import { QUALITY, type Quality } from '../quality'
import { blendPose, poseFor, type BirdMood, type BirdPose } from './animate'
import { createFarBird } from './far'
import { SPECIES, type BirdLook, type Edging } from './looks'

export interface BirdView {
  root: THREE.Group
  /** Height from the perch to the top of the head, in meters. */
  height: number
  setMood(m: BirdMood): void
  moveTo(s: Seat): void
  /** Swaps the feathers for one simple shape when nobody is close enough to see them. */
  setFar(far: boolean): void
  update(dt: number): void
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const { smoothstep, lerp } = THREE.MathUtils

// Sizes are for a lovebird, in meters; other species reshape them. The bird faces +z, and its feet meet the perch at the origin.
const BASE = 0.017
/** How far the belly settles over the legs. */
const SIT = 0.0055
const BODY: Ring[] = [
  [0, 0.017, -0.038, 0.008, 0.007],
  [0, 0.03, -0.023, 0.0215, 0.02],
  [0, 0.051, -0.005, 0.0295, 0.028],
  [0, 0.073, 0.007, 0.028, 0.027],
  [0, 0.091, 0.0125, 0.0235, 0.0225],
  [0, 0.105, 0.0155, 0.019, 0.0185],
]
const HEAD_SIZE = V(0.0198, 0.0202, 0.0212)
const EYE = V(0.0168, 0.0036, 0.0086)
const FLIGHT_SECONDS = 0.55
const BLEND_SECONDS = 0.3

let feathers: Record<Edging, THREE.Texture> | null = null
function featherTextures() {
  return (feathers ??= { none: featherTexture(1, 0), pale: featherTexture(0.62, 0.78), bold: featherTexture(0.1, 0.72) })
}
/** `center` darkens the middle of the feather, up to `edge` of its way out, leaving a light rim. */
function featherTexture(center: number, edge: number) {
  return canvasTexture(64, 128, (g, w, h) => {
    const { range } = makeRandom(3)
    g.lineCap = 'round'
    const reachAt = (y: number) => 30 * Math.pow(Math.sin(Math.PI * Math.min(1, 0.1 + (1 - y / h) * 0.86)), 0.55)
    // Fine barbs reaching past a soft outline give a frayed edge instead of a cut one.
    const barbs = (from: number, size: number, light: number) => {
      for (let y = from; y < h; y += 0.8) {
        const k = 1 - y / h
        const reach = reachAt(y) * size
        for (const s of [-1, 1]) {
          const v = (range(222, 250) - 32 * k) * light
          g.strokeStyle = `rgb(${v},${v},${v})`
          g.lineWidth = 1.5
          g.beginPath()
          g.moveTo(w / 2, y)
          g.quadraticCurveTo(w / 2 + s * reach * 0.6, y - 5, w / 2 + s * reach * range(0.86, 1.03), y - 15)
          g.stroke()
        }
      }
    }
    barbs(6, 1, 1)
    if (center < 1) barbs(30, edge, center)
    const shaft = 181 * Math.max(center, 0.2)
    g.strokeStyle = `rgb(${shaft},${shaft},${shaft})`
    g.lineWidth = 1.6
    g.beginPath()
    g.moveTo(w / 2, h)
    g.lineTo(w / 2, 18)
    g.stroke()
  })
}

/** Young birds that have just got their feathers are softer in color, with a dark patch on the beak and a short tail. */
function asYoung(look: BirdLook): BirdLook {
  const soft = (c: THREE.Color) => {
    const grey = c.r * 0.3 + c.g * 0.59 + c.b * 0.11
    return c.lerp(new THREE.Color(grey, grey, grey), 0.26).multiplyScalar(0.9)
  }
  const dull = (h: string) => `#${soft(new THREE.Color(h)).getHexString()}`
  return {
    ...look,
    id: `${look.id}-young`,
    under: { body: dull(look.under.body), wing: dull(look.under.wing), head: `#${soft(look.head(new THREE.Vector3(0, 0.3, 0.95)) ?? new THREE.Color(look.under.head)).getHexString()}` },
    body: (t, f) => soft(look.body(t, f)),
    wing: (t, f) => soft(look.wing(t, f)),
    quill: (k) => soft(look.quill(k)),
    tail: (k) => soft(look.tail(k)),
    head: (n) => {
      const c = look.head(n)
      return c && soft(c)
    },
  }
}

export function createBird(adult: BirdLook, q: Quality, seed: number, young = false): BirdView {
  const look = young ? asYoung(adult) : adult
  const grownShape = SPECIES[look.species]
  const shape = young ? { ...grownShape, size: grownShape.size * 0.86, tail: grownShape.tail * 0.55, wing: grownShape.wing * 0.88, head: grownShape.head * 1.05 } : grownShape
  const count = QUALITY[q].feathers
  const grow = Math.min(1.9, Math.sqrt(5_800 / count))
  const { next, range } = makeRandom(seed * 97 + 13)
  // Gaps between feathers darken them, so each one starts a little brighter.
  const vary = (c: THREE.Color, k = 0.1) => c.multiplyScalar(1.16 * range(1 - k, 1 + k))
  const featherMat = (e: Edging) =>
    new THREE.MeshStandardMaterial({ map: featherTextures()[e], alphaTest: 0.35, alphaToCoverage: QUALITY[q].smoothEdges, side: THREE.DoubleSide, roughness: 0.62 })
  const small = cardGeometry(2)
  const long = cardGeometry(4)

  const up = (y: number) => BASE + (y - BASE) * shape.stretch
  const rings = BODY.map(([x, y, z, a, b], i) => {
    const w = (i < 4 ? shape.width : lerp(shape.width, shape.head, i === 4 ? 0.55 : 1)) * (i === 5 ? shape.neck * 0.95 : i === 4 ? shape.neck : i === 3 ? lerp(1, shape.neck, 0.4) : 1)
    return [x, up(y), z, a * w, b * w] as Ring
  })
  const HIP = V(0, up(0.022), -0.004)
  const NECK = V(0, up(0.094), 0.0125)
  const HEAD = V(0, up(0.105) + 0.004 * shape.head, 0.0185)

  const root = new THREE.Group()
  const sized = new THREE.Group()
  sized.scale.setScalar(shape.size)
  root.add(sized)
  const trunk = new THREE.Group()
  trunk.position.copy(HIP).setY(HIP.y - SIT)
  sized.add(trunk)
  /** Things placed in `inBody` use the same measurements as the rings. */
  const inBody = new THREE.Group()
  inBody.position.copy(HIP).negate()
  trunk.add(inBody)

  // Body. The plain underlayer stops below the neck, where it would show as the head turns.
  const onBody = skin(rings)
  inBody.add(loft(rings.slice(0, 5).map(([x, y, z, a, b]) => [x, y, z, a * 0.88, b * 0.88] as Ring), standard(look.under.body, 0.95)))
  const list: Placed[] = []
  for (let i = 0; i < count * 0.44; i++) {
    const t = Math.pow(next(), 0.85)
    const a = next() * Math.PI * 2
    const p = onBody(t, a)
    const front = -Math.sin(a)
    const c = look.body(THREE.MathUtils.clamp(t + range(-0.025, 0.025), 0, 1), front)
    list.push({ m: layCard(p.point, p.along.negate(), p.out, (0.0092 - 0.0042 * t) * grow, (0.0145 - 0.0062 * t) * grow, range(0.08, 0.15)), c: vary(c) })
  }
  // Feathered thighs, so only the feet show.
  for (const s of [-1, 1])
    for (let i = 0; i < count * 0.018; i++) {
      const a = next() * Math.PI * 2
      const t = next()
      const r = 0.0068 * (1 - t * 0.66)
      const n = V(Math.cos(a), 0.2, Math.sin(a)).normalize()
      list.push({ m: layCard(V(s * 0.0125 * shape.width + n.x * r, 0.0315 - t * 0.0135, 0.0005 + n.z * r), V(0, -1, 0), n, 0.0062 * grow, 0.0095 * grow, 0.05), c: vary(look.body(0.3, 0.5)) })
    }
  inBody.add(instances(small, featherMat(look.edging.body), list))
  const throat = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), standard(look.body(1, 0.4), 0.95))
  throat.position.set(0, up(0.097), 0.0135)
  throat.scale.set(0.0195, 0.0145 * shape.stretch, 0.0188).multiplyScalar(lerp(shape.width, shape.head, 0.7) * lerp(1, shape.neck, 0.8))
  inBody.add(throat)

  // Tail
  const tail: Placed[] = []
  for (let i = -5; i <= 5; i++) {
    const k = Math.abs(i) / 5
    const spread = 1 / Math.sqrt(shape.tail)
    const length = 0.05 * shape.tail * (1 - k * lerp(0.2, 0.72, shape.taper))
    tail.push({
      m: layCard(V(i * 0.0016, 0.026, -0.033 + k * 0.0012), V(i * 0.045 * spread, -0.74, -0.62), V(i * 0.1, 0.62, -0.75).normalize(), 0.0125 * lerp(1, 0.92, shape.taper) * Math.pow(shape.tail, 0.15), length, 0.006 - 0.004 * k),
      c: vary(look.tail(k), 0.06),
    })
  }
  inBody.add(instances(long, featherMat('none'), tail))

  // Wings, hinged at the shoulder
  const wings = [-1, 1].map((s) => {
    const w = shape.width
    const shoulder = V(s * 0.021 * w, up(0.084), 0.004)
    const hinge = new THREE.Group()
    hinge.position.copy(shoulder)
    const inner = new THREE.Group()
    inner.position.copy(shoulder).negate()
    hinge.add(inner)
    inBody.add(hinge)
    // Longer wings reach further down over the tail.
    const reach = (y: number, z: number, k: number) => [up(y) - 0.02 * (shape.wing - 1) * k, z - 0.018 * (shape.wing - 1) * k] as const
    const [y0, z0] = reach(0.015, -0.054, 1)
    const [y1, z1] = reach(0.033, -0.034, 0.5)
    const wingRings: Ring[] = [
      [s * 0.0135 * w, y0, z0, 0.0028, 0.004],
      [s * 0.0225 * w, y1, z1, 0.0055, 0.013],
      [s * 0.028 * w, up(0.054), -0.015, 0.0072, 0.019],
      [s * 0.0265 * w, up(0.074), -0.003, 0.007, 0.0155],
      [s * 0.021 * w, up(0.085), 0.004, 0.003, 0.0065],
    ]
    const at = skin(wingRings)
    inner.add(loft(wingRings.map(([x, y, z, a, b]) => [x, y, z, a * 0.82, b * 0.9] as Ring), standard(look.wing(1, 0), 0.95)))
    const f: Placed[] = []
    for (let i = 0; i < count * 0.11; i++) {
      const t = 0.1 + 0.9 * next()
      const p = at(t, next() * Math.PI * 2)
      // The side against the body is never seen, and its feathers would poke through.
      if (p.out.x * s < -0.25) continue
      const c = look.wing(THREE.MathUtils.clamp(t + range(-0.02, 0.02), 0, 1), p.out.z)
      f.push({ m: layCard(p.point, p.along.negate(), p.out, (0.0125 - 0.0055 * t) * Math.sqrt(grow), (0.021 - 0.0115 * t) * Math.sqrt(grow), range(0.05, 0.1)), c: vary(c, 0.08) })
    }
    inner.add(instances(small, featherMat(look.edging.wing), f))
    const quills: Placed[] = []
    for (let i = 0; i < 9; i++) {
      const from = V(s * (0.0262 - i * 0.0006) * w, up(0.055 - i * 0.0031), -0.025 - i * 0.0013)
      quills.push({ m: layCard(from, V(-s * 0.17, -0.68, -0.62 - 0.02 * i), V(s, 0.1, -0.25).normalize(), 0.0095, (0.043 + 0.0021 * i) * shape.wing * lerp(1, shape.stretch, 0.6), 0.02), c: vary(look.quill(i / 8), 0.06) })
    }
    inner.add(instances(long, featherMat('none'), quills))
    return { hinge, s }
  })

  // Head, turning at the neck
  const neck = new THREE.Group()
  neck.position.copy(NECK)
  inBody.add(neck)
  const head = new THREE.Group()
  head.position.copy(HEAD).sub(NECK)
  head.scale.setScalar(shape.head)
  neck.add(head)
  const skull = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), standard(look.under.head, 0.85))
  skull.scale.copy(HEAD_SIZE).multiplyScalar(0.965)
  skull.castShadow = skull.receiveShadow = true
  head.add(skull)
  const ringRadius = 0.0036 + 0.0004 * look.eyeRing.size
  const hf: Placed[] = []
  const wanted = count * 0.3
  for (let tries = 0; hf.length < wanted && tries < wanted * 4; tries++) {
    const n = V(range(-1, 1), range(-1, 1), range(-1, 1))
    if (n.length() > 1 || n.length() < 0.1) continue
    n.normalize()
    const p = n.clone().multiply(HEAD_SIZE)
    const inBeak = p.z > 0 && (p.x / (0.0062 * shape.beak)) ** 2 + ((p.y + 0.0016) / (0.0088 * shape.beak)) ** 2 < 1
    const nearEye = Math.hypot(Math.abs(p.x) - EYE.x, p.y - EYE.y, p.z - EYE.z) < ringRadius + 0.0006
    if (inBeak || nearEye) continue
    const jitter = n.clone().add(V(range(-0.04, 0.04), range(-0.04, 0.04), range(-0.04, 0.04))).normalize()
    const c = look.head(look.species === 'macaw' ? n : jitter)
    if (!c) continue
    // Feathers sweep back from the beak.
    const sweep = n.clone().sub(V(0, -0.1, 1)).normalize().add(V(0, -0.25, -0.35))
    const bareSkin = look.species === 'macaw' && Math.abs(n.x) > 0.3 && n.z > -0.05 && n.y < 0.5 && n.y > -0.62
    const size = grow * (bareSkin ? 0.3 : p.z > 0.012 ? 0.62 : 1)
    hf.push({ m: layCard(p, sweep, n, 0.0047 * size, 0.0072 * size, bareSkin ? 0.02 : range(0.07, 0.14)), c: vary(c, 0.07) })
  }
  head.add(instances(small, featherMat(look.edging.head), hf))

  if (shape.crest && look.crest) {
    const crest: Placed[] = []
    const color = new THREE.Color(look.crest)
    for (let i = 0; i < 15; i++) {
      const k = i / 14
      // Rooted along the crown; the front ones are longest and stand up, curving back.
      const from = V(range(-0.0028, 0.0028), 0.0182 - 0.002 * k, 0.0085 - 0.014 * k)
      const lean = lerp(0.5, 1.5, k) + range(-0.1, 0.1)
      const tip = V(from.x * 18 + range(-0.08, 0.08), 1, -lean)
      const length = 0.0195 * shape.crest * lerp(1.65, 0.8, k) * range(0.85, 1.1)
      crest.push({ m: layCard(from, tip, V(0, lean, 1).normalize(), 0.0042, length, 0), c: vary(color.clone(), 0.12) })
    }
    head.add(instances(long, featherMat('none'), crest))
  }

  // Beak: broad where it leaves the face, hooked over a small lower half
  const beak = new THREE.Group()
  beak.position.z = 0.0135
  beak.scale.set(shape.beak, shape.beak, shape.beak)
  head.add(beak)
  const horn = new THREE.MeshPhysicalMaterial({ color: look.beak[0], roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5 })
  const upper = loft([[0, 0.0012, -0.001, 0.0064, 0.0074], [0, 0.0008, 0.0053, 0.0062, 0.0071], [0, -0.0012, 0.0101, 0.0049, 0.0055], [0, -0.005, 0.0131, 0.0032, 0.0036], [0, -0.0092, 0.0133, 0.0016, 0.0018], [0, -0.0122, 0.0119, 0.0003, 0.0004]], horn, 28, 24)
  if (young) {
    const p = upper.geometry.attributes.position
    const tint: number[] = []
    for (let i = 0; i < p.count; i++) {
      const dark = 1 - smoothstep(p.getZ(i) - 0.35 * Math.max(0, p.getY(i)), 0.0085, 0.0118)
      tint.push(...new THREE.Color('#fff').lerp(new THREE.Color('#33251f'), 0.9 * dark).toArray())
    }
    upper.geometry.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
    horn.vertexColors = true
  }
  beak.add(
    upper,
    loft([[0, -0.0072, -0.001, 0.005, 0.0036], [0, -0.0078, 0.0051, 0.0042, 0.0031], [0, -0.0075, 0.0087, 0.0024, 0.0018], [0, -0.0062, 0.0103, 0.0005, 0.0005]], standard(look.beak[1], 0.5), 14, 16),
  )
  const cereMat = standard(look.cere, 0.65)
  const cere = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), cereMat)
  cere.position.set(0, 0.0064, 0.0042)
  cere.scale.set(0.0046, 0.0021, 0.0031)
  cere.rotation.x = 0.55
  beak.add(cere)
  const nostril = standard('#3b2a25', 0.8)
  const lids: THREE.Mesh[] = []
  const pupilMat = new THREE.MeshPhysicalMaterial({ color: '#070404', roughness: 0.03, clearcoat: 1 })
  const irisMat = new THREE.MeshPhysicalMaterial({ color: look.iris, roughness: 0.12, clearcoat: 1 })
  const ringMat = standard(look.eyeRing.color, 0.75)
  const lidMat = standard(new THREE.Color(look.eyeRing.color).lerp(new THREE.Color(look.under.head), 0.72), 0.8, { side: THREE.DoubleSide })
  for (const s of [-1, 1]) {
    const hole = new THREE.Mesh(new THREE.SphereGeometry(0.0006, 8, 6), nostril)
    hole.position.set(s * 0.0021, 0.0076, 0.0058)
    beak.add(hole)
    const socket = new THREE.Group()
    socket.position.set(s * EYE.x, EYE.y, EYE.z)
    socket.lookAt(V(s * EYE.x, EYE.y, EYE.z).add(V(s, 0.06, 0.42)))
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.0034, 20, 16), irisMat)
    // The pupil bulges just past the iris.
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.00225, 18, 14), pupilMat)
    pupil.position.z = 0.00145
    const tube = 0.00055 * look.eyeRing.size
    const ring = new THREE.Mesh(new THREE.TorusGeometry(ringRadius, tube, 8, 30), ringMat)
    ring.position.z = 0.0009
    // Half a shell, turned from behind the eye to over it.
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.00382, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2), lidMat)
    lids.push(lid)
    socket.add(ball, pupil, ring, lid)
    head.add(socket)
  }

  oneMeshPerMaterial(head, lids)

  // Legs stay on the perch while the body moves above them
  const feet = new THREE.Group()
  sized.add(feet)
  const footMat = standard(look.foot, 0.7)
  const clawMat = standard('#4a3f38', 0.5)
  const g = shape.foot
  for (const s of [-1, 1]) {
    const x = s * 0.0122 * shape.width
    feet.add(loft([[x, 0.025, -0.001, 0.0032, 0.0032], [x, 0.012, 0.0005, 0.0019, 0.0019], [x, 0.0032, 0.001, 0.0023, 0.0023]], footMat, 8, 10))
    for (const k of [-1, 1])
      for (const z of [1, -1]) {
        const spread = (z > 0 ? 0.0042 : 0.0034) * g
        feet.add(
          loft([[x, 0.0032, 0.001, 0.0021, 0.0019], [x + k * spread * 0.7, 0.0026, z * 0.0062 * g, 0.0017, 0.0015], [x + k * spread, -0.0012, z * 0.0098 * g, 0.0014, 0.0013], [x + k * spread, -0.0052, z * 0.0104 * g, 0.0011, 0.001]], footMat, 12, 8),
          loft([[x + k * spread, -0.0048, z * 0.0104 * g, 0.0008, 0.0008], [x + k * spread, -0.0074, z * 0.0098 * g, 0.0005, 0.0005], [x + k * spread, -0.0092, z * 0.0084 * g, 0.0001, 0.0001]], clawMat, 6, 6),
        )
      }
  }

  oneMeshPerMaterial(feet)

  let distant: THREE.Mesh | null = null
  let far = false
  let mood: BirdMood = 'idle'
  let clock = 0
  let from: BirdPose | null = null
  let blend = 1
  let shown = poseFor('idle', 0, seed)
  let flight: { t: number; from: THREE.Vector3; to: THREE.Vector3; yaw0: number; yaw1: number } | null = null

  return {
    root,
    height: (HEAD.y - SIT + HEAD_SIZE.y * shape.head) * shape.size,
    setMood(m) {
      if (m === mood) return
      mood = m
      from = shown
      blend = 0
    },
    moveTo(s) {
      if (!root.parent || root.position.distanceTo(s.position) < 0.001) {
        flight = null
        root.position.copy(s.position)
        root.rotation.y = s.yaw
        return
      }
      // Already on the way there: starting again would keep it in the air for ever.
      if (flight && flight.to.distanceTo(s.position) < 0.001) return
      const turn = THREE.MathUtils.euclideanModulo(s.yaw - root.rotation.y + Math.PI, Math.PI * 2) - Math.PI
      flight = { t: 0, from: root.position.clone(), to: s.position.clone(), yaw0: root.rotation.y, yaw1: root.rotation.y + turn }
    },
    setFar(v) {
      if (v === far) return
      far = v
      if (far && !distant) root.add((distant = createFarBird(look, young ? 0.86 : 1)))
      sized.visible = !far
      if (distant) distant.visible = far
    },
    update(dt) {
      clock += dt
      let pose = poseFor(mood, clock, seed)
      if (from && blend < 1) {
        blend = Math.min(1, blend + dt / BLEND_SECONDS)
        pose = blendPose(from, pose, blend)
      }
      if (flight) {
        flight.t = Math.min(1, flight.t + dt / FLIGHT_SECONDS)
        const k = smoothstep(flight.t, 0, 1)
        root.position.lerpVectors(flight.from, flight.to, k)
        root.position.y += 0.09 * Math.sin(Math.PI * k)
        root.rotation.y = flight.yaw0 + (flight.yaw1 - flight.yaw0) * k
        const air = Math.sin(Math.PI * flight.t)
        pose = { ...pose, wing: pose.wing + air * (0.75 + 0.45 * Math.sin(clock * 60)), bodyPitch: pose.bodyPitch + 0.3 * air, eyelid: 0 }
        if (flight.t >= 1) flight = null
      }
      shown = pose
      if (far) {
        distant!.position.y = pose.bodyLift - SIT
        distant!.rotation.x = pose.bodyPitch * 0.6
        return
      }
      trunk.rotation.x = pose.bodyPitch
      trunk.position.y = HIP.y - SIT + pose.bodyLift
      const wide = 1 + pose.puff * 0.13
      trunk.scale.set(wide, 1 + pose.puff * 0.02, wide)
      feet.position.y = Math.max(0, pose.bodyLift)
      neck.rotation.set(pose.headPitch, pose.headYaw, pose.headRoll, 'YXZ')
      // Folded wings swing up and out from the shoulder.
      for (const { hinge, s } of wings) hinge.rotation.set(0.5 * pose.wing, -s * 0.35 * pose.wing, s * 1.5 * pose.wing)
      for (const lid of lids) lid.rotation.x = -Math.PI / 2 + pose.eyelid * Math.PI
    },
  }
}
