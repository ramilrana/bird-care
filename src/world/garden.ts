import * as THREE from 'three'
import { canvasTexture, cardGeometry, instances, layCard, makeRandom, oneMeshPerMaterial, solidLeaf, standard, weathered, type Placed } from './materials'
import { cageNumber, homeKind } from '../sim/cages'
import type { Box2 } from './movement'
import type { QualitySettings } from './quality'

export interface Garden {
  root: THREE.Group
  /** The one the fox hides in. */
  bush: THREE.Group
}

/** Centers of the 6 cage spaces along the wall. The free cage uses the first. */
export const CAGE_SPACES = [0, -2.8, -5.6, -8.4, -11.2, -14].map((x) => new THREE.Vector3(x, 0.035, 0))
export const SHOP_X = 3.3
export const SELLING_X = 6
const LEFT = -16
const RIGHT = 8
/** x, z and size of each potted plant. */
const POTS = [[-1.24, -0.72, 0.95], [7.2, -0.5, 1.1], [7.3, 0.15, 0.7], [4.75, -0.5, 1.05]]
/** Where the incubator stands, between the first cage and the shop. */
export const BENCH = { x: 1.65, z: -0.18, top: 0.755, width: 0.95, depth: 0.5 }

/** On the lawn, well away from the cages. */
export const BUSH = { x: -5.4, z: 3.4 }
/** The paving is a little higher than the lawn. */
export const groundAt = (z: number) => (z < 1.45 ? 0.035 : 0)

/** Where the player can walk, and what is in the way. */
export const WALK_AREA: Box2 = { minX: LEFT + 0.6, maxX: RIGHT - 0.6, minZ: -0.7, maxZ: 6.4 }
const homeSolid = (id: string): Box2 => {
  const { x } = CAGE_SPACES[cageNumber(id) - 1]
  return homeKind(id) === 'aviary' ? { minX: x - 1.27, maxX: x + 1.27, minZ: -1, maxZ: 0.63 } : { minX: x - 0.95, maxX: x + 0.95, minZ: -0.6, maxZ: 0.55 }
}
let cagesPlaced = 1
/** What is in the way now. `placeCages` keeps the cages in it up to date. */
export const SOLIDS: Box2[] = [
  homeSolid('cage-1'),
  { minX: SHOP_X - 0.95, maxX: SHOP_X + 0.95, minZ: -0.6, maxZ: 0.62 },
  { minX: SELLING_X - 0.72, maxX: SELLING_X + 0.72, minZ: -0.2, maxZ: 0.55 },
  { minX: LEFT, maxX: RIGHT, minZ: -1.4, maxZ: -1 },
  { minX: BENCH.x - BENCH.width / 2, maxX: BENCH.x + BENCH.width / 2, minZ: BENCH.z - BENCH.depth / 2, maxZ: BENCH.z + BENCH.depth / 2 },
  ...POTS.map(([x, z, s]) => ({ minX: x - 0.2 * s, maxX: x + 0.2 * s, minZ: z - 0.2 * s, maxZ: z + 0.2 * s })),
  { minX: BUSH.x - 0.5, maxX: BUSH.x + 0.5, minZ: BUSH.z - 0.4, maxZ: BUSH.z + 0.4 },
]
/** Puts the bought cages and aviaries in everyone's way. */
export function placeCages(ids: string[]) {
  SOLIDS.splice(0, cagesPlaced, ...ids.map(homeSolid))
  cagesPlaced = ids.length
}

const WOODS = ['#9a6f45', '#8d643d', '#a5794c']

export function createGarden(q: QualitySettings): Garden {
  const root = new THREE.Group()
  const { next, range } = makeRandom(7)
  const planks = new Map<string, THREE.Material>()
  const plank = (c: string) => {
    if (!planks.has(c)) planks.set(c, weathered(standard(c, 0.75), [4, 55, 55], 0.35))
    return planks.get(c)!
  }
  const post = weathered(standard('#8a6039', 0.75), [60, 4, 60], 0.35)
  // Tree shades are far apart, so each can be skipped when it is out of view.
  const apart: THREE.Object3D[] = []

  const box = (x: number, y: number, z: number, w: number, h: number, d: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.castShadow = m.receiveShadow = true
    root.add(m)
    return m
  }
  const ball = (x: number, y: number, z: number, r: number, mat: THREE.Material, s: [number, number, number] = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), mat)
    m.position.set(x, y, z)
    m.scale.set(...s)
    m.castShadow = m.receiveShadow = true
    root.add(m)
    apart.push(m)
  }

  // Wall
  const width = RIGHT - LEFT
  const mid = (LEFT + RIGHT) / 2
  const brick = canvasTexture(1024, 512, (g, w, h) => {
    g.fillStyle = '#9c9184'
    g.fillRect(0, 0, w, h)
    for (let y = 0; y < 16; y++)
      for (let x = -1; x < 9; x++) {
        const k = range(0.78, 1.12)
        g.fillStyle = `rgb(${(146 * k) | 0},${(94 * k * range(0.93, 1.07)) | 0},${(76 * k) | 0})`
        g.fillRect(x * 128 + (y % 2) * 64 + 4, y * 32 + 3, 120, 26)
      }
    for (let i = 0; i < 9000; i++) {
      g.fillStyle = `rgba(${next() < 0.5 ? '20,10,5' : '255,235,215'},.09)`
      g.fillRect(next() * w, next() * h, range(1, 4), range(1, 4))
    }
  })
  brick.wrapS = brick.wrapT = THREE.RepeatWrapping
  brick.repeat.set(width / 2.1, 1.6)
  box(mid, 1.2, -1.12, width, 2.4, 0.24, weathered(standard('#fff', 0.93, { map: brick, bumpMap: brick, bumpScale: 3 }), [0.9, 0.9, 0.9], 0.28))
  box(mid, 2.43, -1.12, width, 0.07, 0.34, weathered(standard('#a49c90', 0.9), [9, 9, 9], 0.25))

  // Ground, paving and grass
  const soil = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), weathered(standard('#3f4a22', 1), [2.5, 2.5, 2.5], 0.3))
  soil.rotation.x = -Math.PI / 2
  soil.receiveShadow = true
  root.add(soil)
  box(mid, 0.012, 0.22, width, 0.03, 2.46, standard('#8b8478', 1))
  const slabs: Placed[] = []
  for (let x = LEFT; x < RIGHT - 0.4; x += 0.82)
    for (let z = 0; z < 3; z++)
      slabs.push({
        m: new THREE.Matrix4().makeScale(0.805, 0.045 + next() * 0.004, 0.805).setPosition(x + 0.41, 0.012, -0.6 + z * 0.82),
        c: new THREE.Color('#a59d90').multiplyScalar(range(0.85, 1.08)),
      })
  root.add(instances(new THREE.BoxGeometry(1, 1, 1), weathered(standard('#fff', 0.92), [14, 14, 14], 0.24), slabs))

  const blade = new THREE.PlaneGeometry(1, 1)
  blade.translate(0, 0.5, 0)
  const bp = blade.attributes.position
  for (let i = 0; i < bp.count; i++) {
    const y = bp.getY(i)
    bp.setX(i, bp.getX(i) * (1 - y * 0.93))
    bp.setZ(i, 0.35 * y * y)
  }
  blade.computeVertexNormals()
  const grassMat = standard('#fff', 0.75, { side: THREE.DoubleSide })
  // Fewer blades are drawn thicker and longer, so low detail still looks like a lawn.
  const thick = 1.35 * Math.min(2.2, Math.sqrt(85_000 / q.grass))
  const strips = 6
  for (let s = 0; s < strips; s++) {
    const x0 = LEFT + (width * s) / strips
    const list: Placed[] = []
    for (let i = 0; i < q.grass / strips; i++) {
      const l = range(0.035, 0.085) * Math.sqrt(thick)
      const m = new THREE.Matrix4().compose(
        new THREE.Vector3(range(x0, x0 + width / strips), 0, 1.5 + Math.pow(next(), 1.15) * 5.4),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(range(-0.35, 0.35), next() * 6.3, range(-0.35, 0.35))),
        new THREE.Vector3(range(0.004, 0.008) * thick, l, l),
      )
      list.push({ m, c: new THREE.Color().setHSL(range(0.2, 0.27), range(0.4, 0.62), range(0.1, 0.24)) })
    }
    root.add(instances(blade, grassMat, list, false))
  }

  // Leaves
  const leafTex = canvasTexture(64, 96, (g, w, h) => {
    if (q.solidLeaves) {
      g.fillStyle = '#ddd'
      g.fillRect(0, 0, w, h)
    }
    g.beginPath()
    g.moveTo(32, 95)
    g.bezierCurveTo(0, 66, 4, 30, 32, 1)
    g.bezierCurveTo(60, 30, 64, 66, 32, 95)
    g.fillStyle = '#ddd'
    g.fill()
    g.clip()
    g.strokeStyle = '#fff'
    g.lineWidth = 2
    g.beginPath()
    g.moveTo(32, 95)
    g.lineTo(32, 0)
    for (let y = 20; y < 95; y += 11) {
      g.moveTo(32, y)
      g.lineTo(4, y - 14)
      g.moveTo(32, y)
      g.lineTo(60, y - 14)
    }
    g.stroke()
  })
  const leafMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: q.solidLeaves ? 0 : 0.45, side: THREE.DoubleSide, roughness: 0.6 })
  const leafGeo = q.solidLeaves ? solidLeaf() : cardGeometry(2)
  const bush = (at: THREE.Vector3, r: THREE.Vector3, count: number, size: number, hue: [number, number], light: [number, number], into: THREE.Object3D = root) => {
    const list: Placed[] = []
    for (let i = 0; i < count; i++) {
      // Only the side people can see gets leaves.
      const n = new THREE.Vector3(range(-1, 1), range(-0.8, 1), range(-0.35, 1)).normalize()
      const p = at.clone().addScaledVector(n.clone().multiply(r), range(0.65, 1.04))
      const tip = new THREE.Vector3(range(-1, 1), range(-0.9, 0.5), range(-1, 1))
      list.push({
        m: layCard(p, tip, n, range(0.6, 1) * size * 0.6, range(0.7, 1.2) * size, range(0, 0.7)),
        c: new THREE.Color().setHSL(range(...hue), range(0.35, 0.6), range(...light)),
      })
    }
    into.add(instances(leafGeo, leafMat, list))
  }
  const trees = [-15, -12.4, -9.8, -7.3, -5, -2.3, 0.6, 3.4, 6, 8.6]
  const potted = 4
  const perTree = Math.floor((q.leaves * 0.93) / trees.length)
  const perPot = Math.floor((q.leaves * 0.07) / potted)
  const leafSize = 0.19 * Math.min(1.7, Math.sqrt(26_000 / q.leaves)) * 1.25
  const shade = standard('#1f2d12', 1)
  trees.forEach((x, i) => {
    const r = 1.5 + 0.3 * ((i * 7) % 3) / 2
    const at = new THREE.Vector3(x, 3.2 + 0.5 * ((i * 5) % 3) / 2, -3.4 - 1.2 * ((i * 3) % 2))
    bush(at, new THREE.Vector3(r * 1.2, r, r), perTree, leafSize, [0.24, 0.32], [0.1, 0.24])
    ball(at.x, at.y, at.z, r * 0.78, shade, [1.17, 1, 1])
  })
  const terracotta = weathered(standard('#a85f3d', 0.85, { side: THREE.DoubleSide }), [25, 25, 25], 0.2)
  const profile = [[0, 0], [0.12, 0], [0.17, 0.26], [0.19, 0.26], [0.19, 0.31], [0.16, 0.31], [0.15, 0.24], [0, 0.24]]
  for (const [x, z, s] of POTS) {
    const p = new THREE.Mesh(new THREE.LatheGeometry(profile.map(([a, b]) => new THREE.Vector2(a * s, b * s)), 32), terracotta)
    p.position.set(x, 0.035, z)
    p.castShadow = p.receiveShadow = true
    root.add(p)
    bush(new THREE.Vector3(x, 0.035 + 0.55 * s, z), new THREE.Vector3(0.26, 0.3, 0.26).multiplyScalar(s), perPot, 0.12 * s * (leafSize / 0.23), [0.24, 0.33], [0.14, 0.32])
    ball(x, 0.035 + 0.5 * s, z, 0.17 * s, shade)
  }

  // Shop stand
  for (let i = 0; i < 6; i++) box(SHOP_X, 0.12 + i * 0.15, 0.45, 1.7, 0.14, 0.03, plank(WOODS[i % 3]))
  box(SHOP_X, 1.0, 0.25, 1.84, 0.045, 0.62, plank('#b08556'))
  for (const x of [-0.86, 0.86]) {
    box(SHOP_X + x, 1.1, 0.5, 0.07, 2.2, 0.07, post)
    box(SHOP_X + x, 1.18, -0.3, 0.07, 2.36, 0.07, post)
  }
  const awning = ['#6d8751', '#e8dfca'].map((c) => weathered(standard(c, 0.95), [40, 40, 40], 0.1))
  for (let i = 0; i < 10; i++)
    box(SHOP_X - 0.9 + 0.2 * i, 2.24, 0.12, 0.2, 0.018, 1.25, awning[i % 2]).rotation.x = 0.2
  box(SHOP_X, 1.55, -0.33, 1.66, 0.035, 0.22, plank('#9a6f45'))
  const tins = [weathered(standard('#b98d4d', 0.9), [90, 90, 90], 0.35), standard('#d9d4c4', 0.4)]
  for (let i = 0; i < 5; i++) {
    const tin = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.19, 24), tins[i % 2])
    tin.position.set(SHOP_X - 0.62 + 0.31 * i, 1.665, -0.33)
    tin.castShadow = true
    root.add(tin)
  }
  const seedColors = [['#c9a154', '#e0c27f'], ['#6b4a2b', '#94683d'], ['#c4bda9', '#ded8c6']]
  const seedGeo = new THREE.SphereGeometry(1, 6, 4)
  seedColors.forEach(([a, b], k) => {
    const x = SHOP_X - 0.5 + k * 0.5
    box(x, 1.075, 0.25, 0.36, 0.1, 0.3, plank('#a98556'))
    const list: Placed[] = []
    for (let i = 0; i < 420; i++)
      list.push({
        m: new THREE.Matrix4().compose(
          new THREE.Vector3(x + range(-0.165, 0.165), 1.128 + next() * 0.02, 0.25 + range(-0.135, 0.135)),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(next() * 6, next() * 6, next() * 6)),
          new THREE.Vector3(0.0065, 0.0045, 0.01),
        ),
        c: new THREE.Color(a).lerp(new THREE.Color(b), next()),
      })
    root.add(instances(seedGeo, standard('#fff', 0.7), list))
  })

  // Bench for the incubator
  for (let i = 0; i < 3; i++) box(BENCH.x, BENCH.top - 0.0175, BENCH.z + (i - 1) * (BENCH.depth / 3), BENCH.width, 0.035, BENCH.depth / 3 - 0.006, plank(WOODS[i % 3]))
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(BENCH.x + x * (BENCH.width / 2 - 0.06), BENCH.top / 2, BENCH.z + z * (BENCH.depth / 2 - 0.05), 0.055, BENCH.top - 0.035, 0.055, post)

  // Selling table
  for (let i = 0; i < 4; i++) box(SELLING_X, 0.74, i * 0.145, 1.4, 0.035, 0.14, plank(WOODS[i % 3]))
  for (const x of [-0.62, 0.62]) for (const z of [0, 0.42]) box(SELLING_X + x, 0.37, z, 0.06, 0.72, 0.06, post)
  box(SELLING_X - 0.3, 0.83, 0.2, 0.38, 0.14, 0.3, plank('#a98556'))

  oneMeshPerMaterial(root, apart)

  // The fox's bush stands on its own, so it can shake.
  const hideout = new THREE.Group()
  hideout.position.set(BUSH.x, 0, BUSH.z)
  bush(new THREE.Vector3(0, 0.36, 0), new THREE.Vector3(0.72, 0.5, 0.55), perPot * 3, leafSize * 0.75, [0.24, 0.31], [0.12, 0.26], hideout)
  const heart = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 10), shade)
  heart.scale.set(1.3, 0.9, 1)
  heart.position.y = 0.3
  heart.castShadow = true
  hideout.add(heart)
  root.add(hideout)
  return { root, bush: hideout }
}
