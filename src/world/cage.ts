import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { ITEM_IDS, type ItemId } from '../sim/types'
import { instances, makeRandom, oneMeshPerMaterial, standard, weathered, type Placed } from './materials'
import { createNest, type NestView } from './nest'
import type { Quality } from './quality'

/** A place for a bird: where its feet go, and the way it faces. Relative to the cage. */
export interface Seat {
  position: THREE.Vector3
  yaw: number
}
export interface CageView {
  root: THREE.Group
  perchSeats: Seat[]
  /** The second of each is used once the cage has a second feeder or bottle. */
  feederSpots: Seat[]
  bottleSpots: Seat[]
  floorSpots: THREE.Vector3[]
  /** Where a bird goes to play, for the things it can play with. */
  toySpots: Partial<Record<ItemId, Seat>>
  nest: NestView
  /** How large its birds are, next to a lovebird. */
  size: number
  /** In front of the hole in the nest box, facing in. */
  nestDoor: Seat
  /** Where the nest is moved to, and how much larger it is made. */
  nestPlace: { scale: number; offset: THREE.Vector3 }
  /** Shows what has been bought for the cage. */
  setItems(items: ItemId[]): void
  /** The close-up of the birds never shows them, so there they need not be drawn. */
  setItemsVisible(v: boolean): void
  /** Food and water run from 0 (empty) to 1 (one full), or to 2 with a second feeder or bottle. */
  setLevels(feeder: number, bottle: number, droppings: number): void
  setFrontVisible(v: boolean): void
}

/** The parts of the model that come with each thing bought. The second bottle is a copy of the first. */
const ITEM_PARTS: Record<ItemId, RegExp> = {
  feeder2: /^cup_b$/,
  bottle2: /^bottle_2$/,
  ladder: /^ladder$/,
  shelf: /^shelf/,
  swing: /^(swing|bead_)/,
  hoop: /^hoop/,
  forage: /^forage$/,
  bath: /^bath_/,
  covers: /^cover_/,
  nest2: /^(nest|lid)_b$/,
}
const BOTTLE_GAP = 0.1
/** In the model, but not in the game. */
const UNUSED = /^(bumper_|nest_c|lid_c|toy|blocks|top_perch|left_perch)/
const FRONT_WIRE = /^(mesh_front|door_mesh_|hatch_mesh_)/
const [CUP_X, CUP_GAP, BOTTLE_X] = [0.093, 0.09, 0.445]
const WIRE = /^(mesh_|door_mesh_|hatch_mesh_)/
const PERCH = /_perch$/

const WOODS = ['#d9b27c', '#c99a5e', '#a97c50', '#e3a857', '#e9cf9c']
const STEELS = ['#c9cdcc', '#b9bdbd', '#a7adab', '#d8dbd8', '#d9dcd8', '#dfe3e2']
const PAINTED = ['#8fae8b', '#6f9270']
const CLEAR = ['#cfe6ea', '#b9e0ea', '#a8d5e0']

function materialFor(color: string): THREE.Material {
  const c = new THREE.Color(color)
  if (WOODS.includes(color)) return weathered(standard(c.multiplyScalar(0.82), 0.72), [45, 14, 45], 0.3)
  if (STEELS.includes(color)) return standard('#c4c8c7', 0.38, { metalness: 0.85 })
  if (PAINTED.includes(color)) return weathered(standard(c.multiplyScalar(0.72), 0.42, { metalness: 0.15 }), [6, 6, 6], 0.1)
  if (CLEAR.includes(color)) return new THREE.MeshPhysicalMaterial({ color, roughness: 0.06, transparent: true, opacity: 0.28, depthWrite: false })
  return standard(c, 0.6)
}

/** One opening of the owner's welded mesh: 12.7 x 25.4 mm with 1.6 mm wire. */
export function wireMaterial() {
  const w = 32
  const h = 64
  const data = new Uint8Array(w * h * 4)
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = Math.abs(x + 0.5 - w / 2) * (12.7 / w)
      const dy = Math.abs(y + 0.5 - h / 2) * (25.4 / h)
      const d = Math.min(dx, dy)
      const light = 205 - 120 * Math.min(1, d / 0.8) ** 2
      const cover = Math.max(0, Math.min(1, (0.95 - d) / 0.3))
      data.set([light, light, light, 255 * cover], (y * w + x) * 4)
    }
  const map = new THREE.DataTexture(data, w, h)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.repeat.set(1 / 12.7, 1 / 25.4)
  map.colorSpace = THREE.SRGBColorSpace
  map.magFilter = THREE.LinearFilter
  map.minFilter = THREE.LinearMipmapLinearFilter
  map.generateMipmaps = true
  map.anisotropy = 4
  map.needsUpdate = true
  return new THREE.MeshStandardMaterial({ map, transparent: true, depthWrite: false, side: THREE.DoubleSide, metalness: 0.5, roughness: 0.45 })
}

/** The first nest box and its lid, apart from the cage, for use elsewhere. */
export function nestMeshes(source: THREE.Object3D): { box: THREE.Mesh; lid: THREE.Mesh } {
  source.updateMatrixWorld(true)
  const part = (name: string) => {
    const o = source.getObjectByName(name) as THREE.Mesh
    let g = o.geometry.clone().applyMatrix4(o.matrixWorld)
    g.deleteAttribute('uv')
    g = g.getAttribute('normal') ? g.toNonIndexed() : toCreasedNormals(g, 0.7)
    const m = new THREE.Mesh(g, materialFor((o.material as THREE.Material).name))
    m.name = name
    m.castShadow = m.receiveShadow = true
    return m
  }
  return { box: part('nest_a'), lid: part('lid_a') }
}

export function createCageView(source: THREE.Object3D, q: Quality = 'high'): CageView {
  source.updateMatrixWorld(true)
  const root = new THREE.Group()
  const materials = new Map<string, THREE.Material>()
  const wire = wireMaterial()
  const groups = new Map<string, { material: THREE.Material; parts: string[]; geometries: THREE.BufferGeometry[]; front: boolean; wire: boolean }>()
  const front: THREE.Mesh[] = []
  const perches: THREE.Mesh[] = []
  const forSale: { name: string; geometry: THREE.BufferGeometry; material: THREE.Material }[] = []
  const nestParts: Record<string, THREE.Mesh> = {}

  source.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const name = o.name as string
    const isWire = WIRE.test(name)
    if (UNUSED.test(name)) return
    const color = (o.material as THREE.Material).name
    // All steel looks the same, so it can be drawn together.
    const key = STEELS.includes(color) ? STEELS[0] : color
    if (!materials.has(key)) materials.set(key, materialFor(key))
    const material = isWire ? wire : materials.get(key)!
    let g = (o.geometry as THREE.BufferGeometry).clone().applyMatrix4(o.matrixWorld)
    if (!isWire) {
      g.deleteAttribute('uv')
      g = g.getAttribute('normal') ? g.toNonIndexed() : toCreasedNormals(g, 0.7)
    }
    if (name === 'nest_a' || name === 'lid_a') {
      const m = new THREE.Mesh(g, material)
      m.name = name
      m.castShadow = m.receiveShadow = true
      nestParts[name] = m
      return
    }
    if (name === 'bottle') forSale.push({ name: 'bottle_2', geometry: g.clone().translate(BOTTLE_GAP, 0, 0), material })
    if (ITEM_IDS.some((id) => ITEM_PARTS[id].test(name))) {
      forSale.push({ name, geometry: g, material })
      return
    }
    if (PERCH.test(name)) {
      const m = new THREE.Mesh(g, material)
      m.name = name
      m.castShadow = m.receiveShadow = true
      root.add(m)
      perches.push(m)
      return
    }
    // Everything fixed is joined by material, so the whole frame draws in a few steps.
    const isFront = FRONT_WIRE.test(name)
    const id = `${isWire ? 'wire' : key}:${isFront}`
    if (!groups.has(id)) groups.set(id, { material, parts: [], geometries: [], front: isFront, wire: isWire })
    const group = groups.get(id)!
    group.parts.push(name)
    group.geometries.push(g)
  })
  for (const g of groups.values()) {
    const m = new THREE.Mesh(mergeGeometries(g.geometries), g.material)
    m.userData.parts = g.parts
    m.castShadow = !g.wire
    m.receiveShadow = true
    root.add(m)
    if (g.front) front.push(m)
  }

  const nest = createNest(nestParts.nest_a, nestParts.lid_a, q)
  root.add(nest.root)

  // Seats: the branches curve, so find the real top of the branch below each point.
  const ray = new THREE.Raycaster()
  const down = new THREE.Vector3(0, -1, 0)
  const perchSeats: Seat[] = []
  root.updateMatrixWorld(true)
  // Six birds fit side by side on the low perch, filled from the middle outward.
  for (const [name, places] of [['low_perch', [-0.055, 0.055, 0.165, -0.165, 0.275, -0.275]], ['right_perch', [-0.06, 0.06]]] as const) {
    const perch = perches.find((p) => p.name === name)
    if (!perch) continue
    const box = new THREE.Box3().setFromObject(perch)
    for (const z of places) {
      let top: THREE.Vector3 | null = null
      for (let i = 0; i <= 40; i++) {
        const x = THREE.MathUtils.lerp(box.min.x, box.max.x, i / 40)
        ray.set(new THREE.Vector3(x, box.max.y + 0.05, z), down)
        const hit = ray.intersectObject(perch)[0]
        if (hit && (!top || hit.point.y > top.y)) top = hit.point.clone()
      }
      if (top) perchSeats.push({ position: top, yaw: box.min.x < 0 ? Math.PI / 2 : -Math.PI / 2 })
    }
  }

  // Places at the toys, measured on the model itself.
  const boxOf = (name: string) => {
    const g = forSale.find((p) => p.name === name)?.geometry
    g?.computeBoundingBox()
    return g?.boundingBox ?? new THREE.Box3()
  }
  const at = (x: number, y: number, z: number, yaw: number): Seat => ({ position: new THREE.Vector3(x, y, z), yaw })
  const middle = (b: THREE.Box3) => b.getCenter(new THREE.Vector3())
  const [swing, hoop, board, tray, dish, steps] = ['swing_seat', 'hoop', 'shelf', 'forage', 'bath_dish', 'ladder'].map(boxOf)
  /** The rung nearest to the middle of the leaning ladder. */
  const rung = () => {
    const m = middle(steps)
    const ladder = new THREE.Mesh(forSale.find((p) => p.name === 'ladder')?.geometry)
    let best = m.clone()
    let least = Infinity
    for (let i = -10; i <= 10; i++) {
      ray.set(new THREE.Vector3(m.x + i * 0.006, steps.max.y + 0.05, m.z), down)
      const hit = ray.intersectObject(ladder)[0]
      if (!hit || Math.abs(hit.point.y - m.y) >= least) continue
      least = Math.abs(hit.point.y - m.y)
      best = hit.point.clone()
    }
    return best
  }
  const onRung = rung()
  const toySpots: CageView['toySpots'] = {
    swing: at(middle(swing).x, swing.max.y, middle(swing).z, 0),
    // The hoop hangs the other way round, and the bird sits in it.
    hoop: at(middle(hoop).x, hoop.min.y + 0.016, middle(hoop).z, Math.PI / 2),
    // At the edge of the shelf and of the tray, so that a long tail hangs over it.
    shelf: at(middle(board).x, board.max.y, board.max.z - 0.03, Math.PI),
    forage: at(middle(tray).x, tray.max.y, tray.min.z + 0.01, 0),
    // The bath has a hood; the bird stands before it and dips its head in.
    bath: at(middle(dish).x, dish.min.y + 0.004, dish.min.z - 0.012, 0),
    ladder: at(onRung.x, onRung.y, onRung.z, Math.PI / 2),
  }

  const { next, range } = makeRandom(11)

  // Seed in the cup
  const seed = new THREE.Group()
  seed.name = 'seed'
  const grains: Placed[] = []
  for (let i = 0; i < 260; i++) {
    const a = next() * 6.283
    const r = 0.031 * Math.sqrt(next())
    grains.push({
      m: new THREE.Matrix4().compose(
        new THREE.Vector3(Math.cos(a) * r, range(-0.002, 0.002), Math.sin(a) * r),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(next() * 6, next() * 6, next() * 6)),
        new THREE.Vector3(0.0022, 0.0016, 0.0036),
      ),
      c: new THREE.Color('#b98f45').lerp(new THREE.Color('#e3cb90'), next()),
    })
  }
  seed.add(instances(new THREE.SphereGeometry(1, 6, 4), standard('#fff', 0.7), grains, false))
  const bed = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.029, 0.004, 20), standard('#a8803e', 0.9))
  seed.add(bed)
  root.add(seed)
  const seed2 = seed.clone()
  seed2.name = 'seed_2'
  root.add(seed2)

  const water = new THREE.Mesh(
    new THREE.CylinderGeometry(0.0245, 0.0245, 1, 24),
    new THREE.MeshPhysicalMaterial({ color: '#7fb9cf', roughness: 0.05, transparent: true, opacity: 0.55, depthWrite: false }),
  )
  water.name = 'water'
  root.add(water)
  const water2 = water.clone()
  water2.name = 'water_2'
  root.add(water2)

  const droppings = new THREE.Group()
  droppings.name = 'droppings'
  const floorSpots: THREE.Vector3[] = []
  const pale = standard('#e4e0cf', 0.9)
  const dark = standard('#59603a', 0.95)
  for (let i = 0; i < 10; i++) {
    const side = i % 3 === 2 ? 1 : -1
    // Clear of the bath, the ladder and the foraging tray.
    const p = new THREE.Vector3(side * range(side > 0 ? 0.66 : 0.5, 0.78), 0.331, range(-0.2, 0.25))
    floorSpots.push(p)
    const one = new THREE.Group()
    for (let k = 0; k < 3; k++) {
      const blob = new THREE.Mesh(new THREE.SphereGeometry(range(0.0045, 0.0075), 10, 8), k ? pale : dark)
      blob.scale.y = 0.45
      blob.position.set(range(-0.006, 0.006), 0, range(-0.006, 0.006))
      one.add(blob)
    }
    oneMeshPerMaterial(one)
    one.position.copy(p)
    droppings.add(one)
  }
  root.add(droppings)

  const bought = new THREE.Group()
  bought.name = 'items'
  root.add(bought)
  let items: ItemId[] = []
  let itemsVisible = true
  let levels = { feeder: 1, bottle: 1 }
  /** How full the first or second of two is, when the first fills up before the second. */
  const share = (level: number, second: boolean) => Math.max(0, Math.min(1, second ? level - 1 : level))
  const showLevels = () => {
    const pour = (o: THREE.Object3D, level: number, x: number) => {
      o.visible = level > 0
      o.position.set(x, 0.414 + 0.032 * level, 0.383)
    }
    const fill = (o: THREE.Object3D, level: number, x: number) => {
      const h = 0.105 * level
      o.visible = level > 0
      o.scale.y = Math.max(h, 0.001)
      o.position.set(x, 0.478 + h / 2, 0.474)
    }
    const second = (id: ItemId, level: number) => (itemsVisible && items.includes(id) ? share(level, true) : 0)
    pour(seed, share(levels.feeder, false), CUP_X)
    pour(seed2, second('feeder2', levels.feeder), CUP_X + CUP_GAP)
    fill(water, share(levels.bottle, false), BOTTLE_X)
    fill(water2, second('bottle2', levels.bottle), BOTTLE_X + BOTTLE_GAP)
  }

  const view: CageView = {
    root,
    perchSeats,
    feederSpots: [0, CUP_GAP].map((gap) => ({ position: new THREE.Vector3(CUP_X + gap, 0.452, 0.349), yaw: 0 })),
    bottleSpots: [0, BOTTLE_GAP].map((gap) => ({ position: new THREE.Vector3(BOTTLE_X + gap, 0.331, 0.353), yaw: 0 })),
    floorSpots,
    toySpots,
    nest,
    size: 1,
    nestDoor: { position: new THREE.Vector3(-0.6, 1.372, -0.19), yaw: Math.PI },
    nestPlace: { scale: 1, offset: new THREE.Vector3() },
    setItems(next) {
      if (next.join() === items.join()) return
      items = [...next]
      for (const m of [...bought.children] as THREE.Mesh[]) {
        m.removeFromParent()
        m.geometry.dispose()
      }
      const parts = forSale.filter((p) => items.some((id) => ITEM_PARTS[id].test(p.name)))
      for (const material of new Set(parts.map((p) => p.material))) {
        const same = parts.filter((p) => p.material === material)
        const m = new THREE.Mesh(mergeGeometries(same.map((p) => p.geometry)), material)
        m.userData.parts = same.map((p) => p.name)
        // Clear plastic lets the sun through.
        m.castShadow = !material.transparent
        m.receiveShadow = true
        bought.add(m)
      }
      showLevels()
    },
    setItemsVisible(v) {
      if (v === itemsVisible) return
      itemsVisible = bought.visible = v
      showLevels()
    },
    setLevels(feeder, bottle, count) {
      levels = { feeder, bottle }
      showLevels()
      droppings.children.forEach((d, i) => (d.visible = i < count))
    },
    setFrontVisible(v) {
      for (const m of front) m.visible = v
    },
  }
  view.setLevels(1, 1, 0)
  return view
}

export const loadCageModel = async (): Promise<THREE.Object3D> => (await new GLTFLoader().loadAsync('models/cage.glb')).scene
export const loadCage = async (q: Quality) => createCageView(await loadCageModel(), q)
