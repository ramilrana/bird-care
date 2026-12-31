import * as THREE from 'three'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { ITEM_IDS, type ItemId } from '../sim/types'
import { nestMeshes, wireMaterial, type CageView, type Seat } from './cage'
import { loft, type Ring } from './loft'
import { makeRandom, oneMeshPerMaterial, standard, weathered } from './materials'
import { createNest } from './nest'
import type { Quality } from './quality'

/** Half its width, its back and front, and how high the walls and the ridge are, in meters. */
export const AVIARY = { half: 1.22, back: -0.92, front: 0.58, eaves: 2.05, ridge: 2.5 }
const { half: W, back: BACK, front: FRONT, eaves: EAVES, ridge: RIDGE } = AVIARY
const MIDDLE = (BACK + FRONT) / 2
const FLOOR = 0.08
const POST = 0.085
/** The owner's nest box, made larger for large birds, on the left at the back. */
const NEST = { scale: 2.4, offset: new THREE.Vector3(0.64, -1.701, 0.294) }
/** The second box hangs on the right. */
const NEST_GAP = 1.6
/** How much larger than a lovebird the birds here are. */
const SIZE = 2.3
const SHELF = { y: 0.9, z: 0.33 }
const BOWLS = [-0.95, -0.62]
const BOWL_Z = 0.42
const STUMP = 0.42
const SWING_X = 0.7
const TRAY = { x: -0.75, z: -0.1 }
const BATH = { x: 0.4, z: 0.2 }

type Stuff = 'wood' | 'roof' | 'sand' | 'bark' | 'steel' | 'brass' | 'rope' | 'pale' | 'blue' | 'straw' | 'clear'
const COLORS: Record<Stuff, string> = { wood: '#94683d', roof: '#59633f', sand: '#b59a6a', bark: '#6e5846', steel: '#c4c8c7', brass: '#d8a83c', rope: '#c9b48a', pale: '#d9b27c', blue: '#5fa9bd', straw: '#c2a068', clear: '#cfe6ea' }
interface Part {
  geometry: THREE.BufferGeometry
  stuff: Stuff
  /** In the way of a close view of the birds. */
  front?: true
  item?: ItemId
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Everything but the nest, as plain shapes. The full and the far aviary are both made of these. */
function build() {
  const parts: Part[] = []
  const wire: { geometry: THREE.BufferGeometry; front: boolean }[] = []
  const add = (g: THREE.BufferGeometry, stuff: Stuff, more: Partial<Part> = {}) => {
    const geometry = g.index ? g.toNonIndexed() : g
    for (const name of Object.keys(geometry.attributes)) if (name !== 'position' && name !== 'normal') geometry.deleteAttribute(name)
    parts.push({ geometry, stuff, ...more })
    return geometry
  }
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, stuff: Stuff, more?: Partial<Part>) => add(new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z), stuff, more)
  const place = (g: THREE.BufferGeometry, a: THREE.Vector3, b: THREE.Vector3) => g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), b.clone().sub(a).normalize())).translate(a.x, a.y, a.z)
  const beam = (a: THREE.Vector3, b: THREE.Vector3, t = POST, stuff: Stuff = 'wood', more?: Partial<Part>) => {
    const l = a.distanceTo(b)
    add(place(new THREE.BoxGeometry(t, l + t * 0.9, t).translate(0, l / 2, 0), a, b), stuff, more)
  }
  const rod = (a: THREE.Vector3, b: THREE.Vector3, r: number, stuff: Stuff, more?: Partial<Part>) => {
    const l = a.distanceTo(b)
    return add(place(new THREE.CylinderGeometry(r, r, l, 8).translate(0, l / 2, 0), a, b), stuff, more)
  }
  const bent = new THREE.MeshBasicMaterial()
  const branch = (a: THREE.Vector3, b: THREE.Vector3, r: number) => {
    const l = a.distanceTo(b)
    const rings = Array.from({ length: 8 }, (_, i): Ring => {
      const k = r * (1 - i * 0.03) * (1 + 0.08 * Math.sin(i * 2.3))
      return [0, (l * i) / 7, 0.012 * Math.sin(i * 1.3), k, k]
    })
    return add(place(loft(rings, bent, 24, 9).geometry, a, b), 'bark')
  }
  const sheet = (w: number, h: number, move: (g: THREE.BufferGeometry) => void, front = false) => {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv
    // The picture of the wire is measured in millimeters; the openings here are three times larger.
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * w * 1000) / 3, (uv.getY(i) * h * 1000) / 3)
    move(g)
    wire.push({ geometry: g, front })
  }

  const front = { front: true } as const
  for (const x of [-W, W]) {
    beam(V(x, 0.02, BACK), V(x, EAVES, BACK))
    beam(V(x, 0.02, FRONT), V(x, EAVES, FRONT), POST, 'wood', front)
    for (const y of [0.12, 0.85, EAVES]) beam(V(x, y, BACK), V(x, y, FRONT))
    beam(V(x, EAVES, BACK), V(x, RIDGE, MIDDLE))
    beam(V(x, EAVES, FRONT), V(x, RIDGE, MIDDLE))
    beam(V(x, EAVES, MIDDLE), V(x, RIDGE, MIDDLE), POST * 0.8)
  }
  for (const y of [0.12, 0.85, EAVES]) {
    beam(V(-W, y, BACK), V(W, y, BACK))
    beam(V(-W, y, FRONT), V(W, y, FRONT), POST, 'wood', front)
  }
  beam(V(-W, RIDGE, MIDDLE), V(W, RIDGE, MIDDLE))
  // Toys hang from this one.
  beam(V(-W, EAVES, 0.26), V(W, EAVES, 0.26), 0.06)
  // The door
  for (const x of [-0.4, 0.4]) beam(V(x, 0.12, FRONT), V(x, EAVES, FRONT), POST, 'wood', front)
  box(0.31, 1.02, FRONT + 0.055, 0.03, 0.14, 0.03, 'brass', front)
  for (const y of [0.4, 1.7]) box(-0.4, y, FRONT + 0.045, 0.1, 0.05, 0.02, 'brass', front)
  const [high, low] = [EAVES, 0.12]
  sheet(2 * W, high - low, (g) => g.translate(0, (high + low) / 2, FRONT), true)
  for (const x of [-W, W]) sheet(FRONT - BACK, high - low, (g) => g.rotateY(Math.PI / 2).translate(x, (high + low) / 2, MIDDLE))
  // Roof and floor
  const slope = Math.atan2(RIDGE - EAVES, FRONT - MIDDLE)
  const run = Math.hypot(RIDGE - EAVES, FRONT - MIDDLE) + 0.16
  for (const side of [1, -1]) add(new THREE.BoxGeometry(2 * W + 0.26, 0.035, run).rotateX(side * slope).translate(0, (RIDGE + EAVES) / 2 + 0.045, MIDDLE + (side * (FRONT - MIDDLE + 0.1)) / 2), 'roof')
  box(0, FLOOR - 0.03, MIDDLE, 2 * W - 0.05, 0.06, FRONT - BACK - 0.05, 'sand')

  const perch = branch(V(-W, 1.18, -0.1), V(W, 1.2, -0.06), 0.027)
  const upper = branch(V(-0.52, 1.72, -0.66), V(0.52, 1.7, -0.66), 0.024)
  branch(V(0.46, 0.05, -0.76), V(0.52, 2.02, -0.74), 0.05)
  branch(V(0.5, 0.9, -0.75), V(0.66, 1.05, -0.72), 0.022)
  // A bracket under the nest, and shelves with bowls: food on the left, water on the right.
  box(-0.8, 1.2, -0.5, 0.5, 0.025, 0.36, 'wood')
  for (const x of [-1.02, -0.58]) beam(V(x, 1.19, -0.36), V(x, 0.95, BACK), 0.03)
  for (const side of [-1, 1]) {
    box(side * 0.79, SHELF.y - 0.0125, SHELF.z, 0.76, 0.025, 0.44, 'wood')
    const bowl = (x: number, more?: Partial<Part>) => add(new THREE.LatheGeometry([[0, 0], [0.07, 0], [0.105, 0.07], [0.1, 0.07], [0.067, 0.006], [0, 0.006]].map(([a, b]) => new THREE.Vector2(a, b)), 22).translate(x, SHELF.y, BOWL_Z), 'steel', more)
    bowl(-side * BOWLS[0])
    bowl(-side * BOWLS[1], { item: side < 0 ? 'feeder2' : 'bottle2' })
  }

  // --- Things for sale
  const toy = (item: ItemId) => ({ item }) as const
  const swing = toy('swing')
  // It hangs across the aviary, so that a long tail stays clear of the birds on the branch.
  for (const z of [0.12, 0.4]) rod(V(SWING_X, 1.62, z), V(SWING_X, EAVES, 0.26), 0.008, 'rope', swing)
  rod(V(SWING_X, 1.62, 0.08), V(SWING_X, 1.62, 0.44), 0.022, 'pale', swing)
  const hoop = toy('hoop')
  add(new THREE.TorusGeometry(0.22, 0.02, 10, 32).translate(-0.62, 1.66, 0.26), 'pale', hoop)
  rod(V(-0.62, 1.88, 0.26), V(-0.62, EAVES, 0.26), 0.008, 'rope', hoop)
  const ladder = toy('ladder')
  const [foot, top] = [V(0, FLOOR, 0.4), V(0, 1.16, -0.04)]
  for (const x of [-0.13, 0.13]) rod(foot.clone().setX(x), top.clone().setX(x), 0.014, 'pale', ladder)
  for (let i = 1; i < 8; i++) {
    const p = foot.clone().lerp(top, i / 8)
    rod(p.clone().setX(-0.13), p.clone().setX(0.13), 0.011, 'pale', ladder)
  }
  const shelf = toy('shelf')
  box(0.95, 0.56, -0.62, 0.5, 0.025, 0.36, 'pale', shelf)
  for (const x of [0.77, 1.13]) beam(V(x, 0.55, -0.48), V(x, 0.3, BACK + 0.05), 0.022, 'wood', shelf)
  const forage = toy('forage')
  // The tray and the bath stand on tree stumps, so a long tail does not touch the ground.
  const stump = (x: number, z: number, more: Partial<Part>) => {
    add(new THREE.CylinderGeometry(0.15, 0.18, STUMP, 14).translate(x, FLOOR + STUMP / 2, z), 'bark', more)
    add(new THREE.CylinderGeometry(0.145, 0.145, 0.006, 14).translate(x, FLOOR + STUMP, z), 'pale', more)
  }
  const [tx, ty, tz] = [TRAY.x, FLOOR + STUMP, TRAY.z]
  stump(tx, tz, forage)
  box(tx, ty + 0.012, tz, 0.56, 0.024, 0.4, 'pale', forage)
  for (const x of [-0.28, 0.28]) box(tx + x, ty + 0.035, tz, 0.02, 0.07, 0.42, 'pale', forage)
  for (const z of [-0.2, 0.2]) box(tx, ty + 0.035, tz + z, 0.56, 0.07, 0.02, 'pale', forage)
  box(tx, ty + 0.034, tz, 0.53, 0.022, 0.37, 'straw', forage)
  const bath = toy('bath')
  stump(BATH.x, BATH.z, bath)
  add(new THREE.LatheGeometry([[0, 0], [0.2, 0], [0.25, 0.08], [0.235, 0.08], [0.19, 0.012], [0, 0.012]].map(([a, b]) => new THREE.Vector2(a, b)), 28).translate(BATH.x, FLOOR + STUMP, BATH.z), 'pale', bath)
  add(new THREE.CylinderGeometry(0.222, 0.205, 0.004, 28).translate(BATH.x, FLOOR + STUMP + 0.056, BATH.z), 'blue', bath)
  for (const x of [-W - 0.03, W + 0.03]) box(x, (0.85 + EAVES) / 2, MIDDLE, 0.008, EAVES - 0.9, FRONT - BACK - 0.1, 'clear', toy('covers'))

  /** Finds the real top of a branch, which is a little bent. */
  const seatOn = (g: THREE.BufferGeometry, x: number, z: number): Seat => {
    const m = new THREE.Mesh(g, bent)
    const ray = new THREE.Raycaster()
    let best = V(x, 0, z)
    for (let i = 0; i <= 40; i++) {
      ray.set(V(x, 3, z - 0.06 + (0.12 * i) / 40), V(0, -1, 0))
      const hit = ray.intersectObject(m)[0]
      if (hit && hit.point.y > best.y) best = hit.point.clone()
    }
    return { position: best, yaw: 0 }
  }
  // Six birds side by side, filled from the middle outward, and two places above them.
  const seats = [...[-0.17, 0.17, 0.51, -0.51, 0.85, -0.85].map((x) => seatOn(perch, x, -0.08)), ...[-0.24, 0.24].map((x) => seatOn(upper, x, -0.66))]
  return { parts, wire, seats }
}
let built: ReturnType<typeof build> | null = null
const shapes = () => (built ??= build())

/** Where the birds sit, for drawing an aviary from afar. */
export const aviarySeats = () => shapes().seats

const nestPart = (g: THREE.BufferGeometry) => g.scale(NEST.scale, NEST.scale, NEST.scale).translate(NEST.offset.x, NEST.offset.y, NEST.offset.z)

/** The aviary seen from the other end of the garden: one shape with colors, and one for its wire. */
export function farAviary(source: THREE.Object3D): { solid: THREE.BufferGeometry; wire: THREE.BufferGeometry } {
  const { parts, wire } = shapes()
  const { box, lid } = nestMeshes(source)
  const all = [...parts.filter((p) => !p.item), ...[box, lid].map((m) => ({ geometry: nestPart(m.geometry), stuff: 'pale' as const }))].map(({ geometry, stuff }) => {
    const g = geometry.clone()
    const c = new THREE.Color(COLORS[stuff]).multiplyScalar(0.8).toArray()
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, () => c).flat(), 3))
    return g
  })
  return { solid: mergeGeometries(all), wire: mergeGeometries(wire.map((w) => w.geometry)) }
}

function materials(): Record<Stuff, THREE.Material> {
  const c = COLORS
  const steel = standard(c.steel, 0.35, { metalness: 0.8, side: THREE.DoubleSide })
  return {
    wood: weathered(standard(c.wood, 0.75), [45, 14, 45], 0.3),
    roof: weathered(standard(c.roof, 0.95), [18, 18, 18], 0.35),
    sand: weathered(standard(c.sand, 1), [30, 30, 30], 0.35),
    bark: weathered(standard(c.bark, 0.92), [70, 90, 90], 0.45),
    steel,
    brass: standard(c.brass, 0.4, { metalness: 0.6 }),
    rope: standard(c.rope, 0.95),
    pale: weathered(standard(c.pale, 0.72), [45, 14, 45], 0.3),
    blue: standard(c.blue, 0.1),
    straw: weathered(standard(c.straw, 1), [160, 160, 160], 0.6),
    clear: new THREE.MeshPhysicalMaterial({ color: c.clear, roughness: 0.06, transparent: true, opacity: 0.28, depthWrite: false }),
  }
}

/** The large aviary in full. It works like the cage for everyone who uses it. `source` is the cage's model, for its nest box. */
export function createAviaryView(source: THREE.Object3D, q: Quality): CageView {
  const { parts, wire, seats } = shapes()
  const root = new THREE.Group()
  const stuff = materials()
  const join = (list: Part[], into: THREE.Object3D) => {
    for (const s of new Set(list.map((p) => p.stuff))) {
      const m = new THREE.Mesh(mergeGeometries(list.filter((p) => p.stuff === s).map((p) => p.geometry)), stuff[s])
      m.castShadow = s !== 'clear'
      m.receiveShadow = true
      into.add(m)
    }
  }
  const front = new THREE.Group()
  root.add(front)
  join(parts.filter((p) => !p.item && !p.front), root)
  join(parts.filter((p) => p.front), front)
  const wires = wireMaterial()
  for (const w of [false, true]) {
    const m = new THREE.Mesh(mergeGeometries(wire.filter((x) => x.front === w).map((x) => x.geometry)), wires)
    m.receiveShadow = true
    ;(w ? front : root).add(m)
  }

  const { box, lid } = nestMeshes(source)
  // A second box is only seen from outside, so it is one still shape.
  const spare = [box, lid].map((m) => nestPart(toCreasedNormals(m.geometry.clone(), 0.7)).translate(NEST_GAP, 0, 0))
  const nest = createNest(box, lid, q)
  const holder = new THREE.Group()
  holder.scale.setScalar(NEST.scale)
  holder.position.copy(NEST.offset)
  holder.add(nest.root)
  root.add(holder)

  const bought = new THREE.Group()
  bought.name = 'items'
  root.add(bought)
  const groups = new Map<ItemId, THREE.Group>()
  // The bowls are in sight in the close view too, so the second ones stay there.
  const bowls = new THREE.Group()
  root.add(bowls)
  for (const id of ITEM_IDS) {
    const g = new THREE.Group()
    g.name = `item:${id}`
    g.visible = false
    join(parts.filter((p) => p.item === id), g)
    if (id === 'nest2')
      for (const s of spare) {
        const m = new THREE.Mesh(s, stuff.pale)
        m.castShadow = m.receiveShadow = true
        g.add(m)
      }
    groups.set(id, g)
    ;(id === 'feeder2' || id === 'bottle2' ? bowls : bought).add(g)
  }

  // Food and water, as round surfaces that rise in the bowls.
  const seedMaterial = weathered(standard('#b98f45', 0.95), [420, 420, 420], 0.6)
  const waterMaterial = standard('#6fb0c8', 0.08)
  const surface = (name: string, x: number, material: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.003, 22), material)
    m.name = name
    m.receiveShadow = true
    m.position.set(x, 0, BOWL_Z)
    root.add(m)
    return m
  }
  const seed = [surface('seed', BOWLS[0], seedMaterial), surface('seed_2', BOWLS[1], seedMaterial)]
  const water = [surface('water', -BOWLS[0], waterMaterial), surface('water_2', -BOWLS[1], waterMaterial)]

  const { range } = makeRandom(17)
  const droppings = new THREE.Group()
  droppings.name = 'droppings'
  root.add(droppings)
  const floorSpots: THREE.Vector3[] = []
  const [pale, dark] = [standard('#e4e0cf', 0.9), standard('#59603a', 0.95)]
  for (let i = 0; i < 10; i++) {
    // Under the perch, clear of the stumps.
    const p = V(range(-0.4, 0.38), FLOOR + 0.002, range(-0.7, -0.15))
    floorSpots.push(p)
    const one = new THREE.Group()
    for (let k = 0; k < 3; k++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(range(0.011, 0.017), 10, 8), k ? pale : dark)
      blob.scale.y = 0.4
      blob.position.set(range(-0.014, 0.014), 0, range(-0.014, 0.014))
      one.add(blob)
    }
    oneMeshPerMaterial(one)
    one.position.copy(p)
    droppings.add(one)
  }

  let items: ItemId[] = []
  let itemsVisible = true
  let levels = { feeder: 1, bottle: 1 }
  const showLevels = () => {
    const fill = (m: THREE.Mesh, level: number) => {
      const full = Math.max(0, Math.min(1, level))
      m.visible = full > 0
      m.position.y = SHELF.y + 0.01 + 0.048 * full
      const r = 0.069 + 0.026 * full
      m.scale.set(r, 1, r)
    }
    const second = (id: ItemId, level: number) => (items.includes(id) ? level - 1 : 0)
    fill(seed[0], levels.feeder)
    fill(seed[1], second('feeder2', levels.feeder))
    fill(water[0], levels.bottle)
    fill(water[1], second('bottle2', levels.bottle))
  }
  const door = V(-0.6, 1.372, -0.19).multiplyScalar(NEST.scale).add(NEST.offset)
  /** Everywhere a bird has its tail over an edge. The rungs of the ladder are an eighth of its length apart. */
  const toySpots: CageView['toySpots'] = {
    swing: { position: V(SWING_X, 1.642, 0.27), yaw: -Math.PI / 2 },
    hoop: { position: V(-0.62, 1.46, 0.26), yaw: 0 },
    ladder: { position: V(0, FLOOR + (1.16 - FLOOR) * 0.625 + 0.011, 0.4 - 0.44 * 0.625), yaw: Math.PI },
    shelf: { position: V(0.84, 0.573, -0.62), yaw: Math.PI / 2 },
    forage: { position: V(TRAY.x, FLOOR + STUMP + 0.07, TRAY.z - 0.2), yaw: 0 },
    bath: { position: V(BATH.x, FLOOR + STUMP + 0.08, BATH.z - 0.245), yaw: 0 },
  }
  const view: CageView = {
    root,
    size: SIZE,
    perchSeats: seats,
    feederSpots: BOWLS.map((x) => ({ position: V(x, SHELF.y, 0.2), yaw: 0 })),
    bottleSpots: BOWLS.map((x) => ({ position: V(-x, SHELF.y, 0.2), yaw: 0 })),
    floorSpots,
    toySpots,
    nest,
    nestDoor: { position: door, yaw: Math.PI },
    nestPlace: NEST,
    setItems(next) {
      if (next.join() === items.join()) return
      items = [...next]
      for (const [id, g] of groups) g.visible = items.includes(id)
      showLevels()
    },
    setItemsVisible(v) {
      if (v === itemsVisible) return
      itemsVisible = bought.visible = v
    },
    setLevels(feeder, bottle, count) {
      levels = { feeder, bottle }
      showLevels()
      droppings.children.forEach((d, i) => (d.visible = i < count))
    },
    setFrontVisible(v) {
      front.visible = v
    },
  }
  view.setLevels(1, 1, 0)
  return view
}
