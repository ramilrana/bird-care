import * as THREE from 'three'
import type { Seat } from './cage'
import { instances, makeRandom, oneMeshPerMaterial, standard, weathered, type Placed } from './materials'
import type { Quality } from './quality'

export interface NestView {
  root: THREE.Group
  setOpen(open: boolean): void
  /** How far along each egg is, from 0 (laid) to 1 (ready to hatch). */
  setEggs(progress: number[]): void
  chickSpots: Seat[]
  motherSpot: Seat
  /** Things put in here are drawn only while the box is open. */
  contents: THREE.Group
  update(dt: number): void
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
/** The inside of the box in the owner's cage: its middle, floor and half sizes. */
const MIDDLE = V(-0.6, 1.242, -0.331)
const HALF = { x: 0.086, z: 0.076 }
const HINGE = V(-0.6, 1.49, -0.409)
const OPEN_ANGLE = THREE.MathUtils.degToRad(102)
const OPEN_SECONDS = 0.6
const CRACKS_AT = 0.85

/** The bed is a shallow bowl, higher at the walls. */
const bedHeight = (x: number, z: number) => MIDDLE.y + 0.016 + 0.034 * Math.min(1.3, ((x - MIDDLE.x) / HALF.x) ** 2 + ((z - MIDDLE.z) / HALF.z) ** 2)
const onBed = (x: number, z: number, lift = 0) => V(x, bedHeight(x, z) + lift, z)

/** Dry strips of palm leaf and a few twigs, as lovebirds carry in. */
function createBed(q: Quality) {
  const { next, range } = makeRandom(53)
  const bed = new THREE.Group()
  const under = new THREE.PlaneGeometry(HALF.x * 2, HALF.z * 2, 14, 12)
  under.rotateX(-Math.PI / 2)
  const p = under.attributes.position
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) + MIDDLE.x, bedHeight(p.getX(i) + MIDDLE.x, p.getZ(i) + MIDDLE.z) - 0.004, p.getZ(i) + MIDDLE.z)
  under.computeVertexNormals()
  const floor = new THREE.Mesh(under, weathered(standard('#5e4a2c', 1), [420, 420, 420], 0.6))
  floor.receiveShadow = true
  bed.add(floor)

  // A split of leaf lying along x: arched, creased along the middle, chewed to uneven ends, and darker at the edges.
  const ribbon = new THREE.PlaneGeometry(1, 1, 7, 2)
  ribbon.rotateX(-Math.PI / 2)
  const r = ribbon.attributes.position
  const shades: number[] = []
  for (let i = 0; i < r.count; i++) {
    const x = r.getX(i)
    const side = Math.sign(Math.round(r.getZ(i) * 2))
    const taper = 1 - 0.75 * Math.max(0, Math.abs(x) - 0.3) / 0.2
    r.setX(i, x + side * 0.03)
    r.setZ(i, r.getZ(i) * taper + 0.35 * Math.sin(x * 7))
    r.setY(i, 0.13 * (0.25 - x * x) + 0.02 * Math.sin(x * 11) - 0.012 * Math.abs(side))
    const k = (side ? 0.62 : 1.12) * (0.85 + 0.3 * Math.abs(Math.sin(i * 12.9)))
    shades.push(k, k, k)
  }
  ribbon.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3))
  ribbon.computeVertexNormals()
  const colors = ['#c2a068', '#a8854f', '#d6bb86', '#8f7244', '#8a8350', '#b39a63', '#6e5533', '#7d6238'].map((c) => new THREE.Color(c))
  const lay = (count: number, length: [number, number], width: [number, number], tint: () => THREE.Color, lift: [number, number]) => {
    const list: Placed[] = []
    for (let tries = 0; list.length < count && tries < count * 12; tries++) {
      const x = MIDDLE.x + range(-1, 1) * HALF.x
      const z = MIDDLE.z + range(-1, 1) * HALF.z
      const out = Math.hypot((x - MIDDLE.x) / HALF.x, (z - MIDDLE.z) / HALF.z)
      // The bird turns in the nest, so most strips lie around the middle.
      const yaw = next() < 0.65 ? Math.atan2(-(z - MIDDLE.z), x - MIDDLE.x) + Math.PI / 2 + range(-0.5, 0.5) : next() * Math.PI
      const l = range(...length) * (out < 0.45 ? 0.7 : 1)
      const ends = [-0.5, 0.5].map((k) => [x + Math.cos(yaw) * l * k, z - Math.sin(yaw) * l * k])
      if (ends.some(([a, b]) => Math.abs(a - MIDDLE.x) > HALF.x || Math.abs(b - MIDDLE.z) > HALF.z)) continue
      // Tip the strip so that both ends rest on the bowl.
      const [h0, h1] = ends.map(([a, b]) => bedHeight(a, b))
      const up = range(...lift)
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(range(-0.6, 0.6), yaw, Math.atan2(h1 - h0, l) + range(-0.1, 0.1), 'YZX'))
      list.push({ m: new THREE.Matrix4().compose(V(x, (h0 + h1) / 2 + up, z), turn, V(l, l, range(...width))), c: tint().multiplyScalar(0.42 + 0.58 * THREE.MathUtils.smoothstep(up, lift[0], lift[1])) })
    }
    return list
  }
  const strips = { low: 700, medium: 1500, high: 2800 }[q]
  const thick = Math.sqrt(2800 / strips)
  const straw = () => colors[Math.floor(next() * colors.length)].clone().multiplyScalar(range(0.75, 1.15))
  bed.add(instances(ribbon, standard('#fff', 0.85, { side: THREE.DoubleSide, vertexColors: true }), lay(strips, [0.018, 0.058], [0.0005 * thick, 0.0017 * thick], straw, [-0.005, 0.0045]), false))
  const twig = new THREE.CylinderGeometry(0.5, 0.35, 1, 6)
  twig.rotateZ(Math.PI / 2)
  const twigs = lay(16, [0.035, 0.075], [0.0016, 0.0026], () => new THREE.Color('#4d3826').multiplyScalar(range(0.7, 1.2)), [0, 0.004])
  for (const t of twigs) {
    // Twigs are as thick as they are wide.
    const at = V(0, 0, 0)
    const turn = new THREE.Quaternion()
    const size = V(0, 0, 0)
    t.m.decompose(at, turn, size)
    t.m.compose(at, turn, V(size.x, size.z, size.z))
  }
  bed.add(instances(twig, standard('#fff', 0.9), twigs, false))
  return bed
}

/** Darkens the bed where something rests on it. */
export function restingShade(at: THREE.Vector3, across: number, along: number, yaw = 0) {
  const rings = [0, 0.45, 0.75, 1]
  const strength = [0.85, 0.72, 0.3, 0]
  const round = 20
  const pos: number[] = []
  const color: number[] = []
  const index: number[] = []
  rings.forEach((r, i) => {
    for (let j = 0; j <= round; j++) {
      const a = (j / round) * Math.PI * 2
      const x = Math.cos(a) * r * across
      const z = Math.sin(a) * r * along
      const px = at.x + x * Math.cos(yaw) + z * Math.sin(yaw)
      const pz = at.z - x * Math.sin(yaw) + z * Math.cos(yaw)
      pos.push(px, bedHeight(px, pz) + 0.0042, pz)
      color.push(0.05, 0.03, 0.015, strength[i])
      if (i && j < round) {
        const k = i * (round + 1) + j
        index.push(k, k - round - 1, k + 1, k + 1, k - round - 1, k - round)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 4))
  g.setIndex(index)
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }))
}

const EGG = { length: 0.0114, width: 0.0097 }
/** A point on the shell, slightly slimmer toward one end. `y` runs along the egg from -1 to 1. */
const shell = (n: THREE.Vector3, out = 1) => {
  const w = EGG.width * (1 - 0.11 * n.y) * out
  return V(n.x * w, n.y * EGG.length * out, n.z * w)
}
function createEgg(seed: number, pose: THREE.Quaternion, white: THREE.Material, dark: THREE.Material) {
  const { range } = makeRandom(seed * 71 + 5)
  const egg = new THREE.Group()
  egg.name = 'egg'
  const g = new THREE.SphereGeometry(1, 32, 24)
  const p = g.attributes.position
  const n = V(0, 0, 0)
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...shell(n.fromBufferAttribute(p, i)).toArray())
  g.computeVertexNormals()
  // Chalky white with faint blotches, and a warm shade toward the bed.
  const tint: number[] = []
  const normal = g.attributes.normal
  for (let i = 0; i < p.count; i++) {
    // The lower half sits in the bed, where little light reaches.
    const lit = 0.22 + 0.78 * THREE.MathUtils.smoothstep(n.fromBufferAttribute(normal, i).applyQuaternion(pose).y, -0.55, 0.55)
    const [x, y, z] = [p.getX(i) * 420, p.getY(i) * 420, p.getZ(i) * 420]
    const k = 0.96 + 0.045 * Math.sin(x + 2 * Math.sin(y * 0.8)) * Math.sin(z * 1.1 + Math.sin(x * 0.7)) + range(-0.012, 0.012)
    tint.push(k * lit, k * 0.985 * lit ** 1.12, k * 0.95 * lit ** 1.3)
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3))
  const body = new THREE.Mesh(g, white)
  body.receiveShadow = true
  egg.add(body)

  // The first hole, with cracks running out of it.
  const crack = new THREE.Group()
  crack.name = 'crack'
  const middle = V(0.25, 0.42, 0.87).normalize()
  const a = V(0, 1, 0).cross(middle).normalize()
  const b = middle.clone().cross(a)
  const at = (angle: number, reach: number) => shell(middle.clone().addScaledVector(a, Math.cos(angle) * reach).addScaledVector(b, Math.sin(angle) * reach).normalize(), 1.004)
  const pos: number[] = []
  const tri = (...points: THREE.Vector3[]) => points.forEach((q) => pos.push(...q.toArray()))
  /** A thin line between two places on the shell, given as steps sideways and along the crack. */
  const spot = (x: number, y: number) => at(Math.atan2(y, x), Math.hypot(x, y))
  const line = (x0: number, y0: number, x1: number, y1: number, w0: number, w1: number) => {
    const l = Math.hypot(x1 - x0, y1 - y0)
    const [sx, sy] = [-(y1 - y0) / l, (x1 - x0) / l]
    const cut = (x: number, y: number, w: number) => [spot(x + sx * w, y + sy * w), spot(x - sx * w, y - sy * w)]
    const [l0, r0] = cut(x0, y0, w0)
    const [l1, r1] = cut(x1, y1, w1)
    tri(l0, r0, l1)
    tri(r0, r1, l1)
  }
  // One jagged crack across the shell, with a few short splits off it and a chip missing in the middle.
  for (const way of [-1, 1]) {
    let [x, y, w] = [0, 0, 0.02]
    const steps = 9
    for (let i = 0; i < steps; i++) {
      const nx = x + way * range(0.07, 0.13)
      const ny = (i % 2 ? 1 : -1) * way * range(0.02, 0.085)
      const nw = 0.02 * (1 - (i + 1) / steps) + 0.003
      line(x, y, nx, ny, w, nw)
      if (i % 3 === 1) line(nx, ny, nx + way * range(0.03, 0.09), ny + Math.sign(ny) * range(0.09, 0.17), nw * 0.8, 0.002)
      ;[x, y, w] = [nx, ny, nw]
    }
  }
  const chip = [[-0.11, -0.03], [-0.04, -0.075], [0.05, -0.05], [0.12, 0.01], [0.06, 0.07], [-0.03, 0.05]].map(([x, y]) => spot(x + range(-0.015, 0.015), y + range(-0.012, 0.012)))
  chip.forEach((c, i) => tri(at(0, 0), c, chip[(i + 1) % chip.length]))
  const lines = new THREE.BufferGeometry()
  lines.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  lines.computeVertexNormals()
  crack.add(new THREE.Mesh(lines, dark))
  egg.add(crack)
  return { egg, crack }
}

export function createNest(box: THREE.Mesh, lid: THREE.Mesh, q: Quality): NestView {
  const root = new THREE.Group()
  root.add(box)
  const hinge = new THREE.Group()
  hinge.position.copy(HINGE)
  lid.geometry.translate(-HINGE.x, -HINGE.y, -HINGE.z)
  hinge.add(lid)
  root.add(hinge)
  const contents = new THREE.Group()
  contents.visible = false
  root.add(contents)
  const bed = createBed(q)
  oneMeshPerMaterial(bed)
  contents.add(bed)

  const white = new THREE.MeshPhysicalMaterial({ color: '#fff0d6', vertexColors: true, roughness: 0.5, clearcoat: 0.1, clearcoatRoughness: 0.6 })
  const dark = standard('#5a4636', 1, { side: THREE.DoubleSide })
  const places = [
    { x: -0.6125, z: -0.336, lie: 0.5 },
    { x: -0.5895, z: -0.327, lie: 2.3 },
  ]
  const eggs = places.map(({ x, z, lie }, i) => {
    // Lying on its side, with the first hole facing up.
    const pose = new THREE.Quaternion().setFromEuler(new THREE.Euler(-1.15, lie, 0, 'YXZ'))
    const made = createEgg(i + 1, pose, white, dark)
    made.egg.quaternion.copy(pose)
    made.egg.position.copy(onBed(x, z, 0.0072))
    made.egg.visible = false
    const shade = restingShade(made.egg.position, 0.0125, 0.0145, lie)
    contents.add(made.egg, shade)
    return { ...made, shade, pose, progress: 0 }
  })

  for (const e of eggs) e.shade.visible = false

  let wanted = 0
  let open = 0
  let clock = 0
  const rock = new THREE.Quaternion()
  const AXIS = V(0.6, 0, 0.8)
  return {
    root,
    contents,
    chickSpots: [
      { position: onBed(-0.622, -0.34), yaw: 0.75 },
      { position: onBed(-0.576, -0.322), yaw: -0.7 },
    ],
    motherSpot: { position: onBed(-0.6, -0.345), yaw: 0.9 },
    setOpen(v) {
      wanted = v ? 1 : 0
    },
    setEggs(progress) {
      eggs.forEach((e, i) => {
        e.egg.visible = e.shade.visible = i < progress.length
        e.progress = progress[i] ?? 0
        e.crack.visible = e.progress >= CRACKS_AT
      })
    },
    update(dt) {
      clock += dt
      if (open !== wanted) {
        open = wanted > open ? Math.min(1, open + dt / OPEN_SECONDS) : Math.max(0, open - dt / OPEN_SECONDS)
        hinge.rotation.x = -OPEN_ANGLE * THREE.MathUtils.smootherstep(open, 0, 1)
      }
      contents.visible = open > 0
      if (!contents.visible) return
      eggs.forEach((e, i) => {
        // A chick at work inside: a short wobble, then a rest.
        const t = (clock + i * 1.3) % 2.6
        const wobble = e.progress >= CRACKS_AT && t < 0.9 ? 0.16 * Math.sin(t * 21) * Math.sin((t / 0.9) * Math.PI) : 0
        e.egg.quaternion.copy(rock.setFromAxisAngle(AXIS, wobble)).multiply(e.pose)
      })
    },
  }
}
