import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js'
import { cageNumber, homeKind } from '../sim/cages'
import { CONFIG } from '../sim/config'
import type { Bird, Cage } from '../sim/types'
import { aviarySeats, farAviary } from './aviary'
import { createFarBird } from './bird/far'
import { BIRD_LOOKS } from './bird/looks'
import type { Seat } from './cage'
import { onPerch } from './cageLife'
import { CAGE_SPACES } from './garden'

/** The cages the player is not at: a simpler cage and simpler birds, all drawn together. */
export interface FarCages {
  root: THREE.Group
  /** Shows every cage but the full one. Of the full one, only birds after the first `made`, until it has them all itself. */
  sync(cages: Cage[], fullId: string, made?: number): void
  update(dt: number): void
}

const MOST: number = CONFIG.cage.most
const up = new THREE.Vector3(0, 1, 0)
const one = new THREE.Vector3(1, 1, 1)

/** Black, half see-through in the middle and gone at the edge. */
function softPatch() {
  const size = 64
  const data = new Uint8Array(size * size * 4)
  for (let i = 0; i < size * size; i++) {
    const far = Math.hypot((i % size) + 0.5 - size / 2, Math.floor(i / size) + 0.5 - size / 2)
    data[i * 4 + 3] = 128 * Math.max(0, Math.min(1, (size / 2 - far) / 26))
  }
  const t = new THREE.DataTexture(data, size, size)
  t.magFilter = t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

/** `model` is the simple cage, `seats` those of the real one, and `source` its model, whose nest box the aviary shares. */
export function createFarCages(model: THREE.Object3D, seats: Seat[], source: THREE.Object3D): FarCages {
  const root = new THREE.Group()
  const geometry = (name: string) => toCreasedNormals((model.getObjectByName(name) as THREE.Mesh).geometry, 0.7)
  const add = (name: string, g: THREE.BufferGeometry, material: THREE.Material, most = MOST) => {
    const m = new THREE.InstancedMesh(g, material, most)
    m.name = name
    m.count = 0
    // It is spread over the whole row, so asking whether it is in view helps little.
    m.frustumCulled = false
    root.add(m)
    return m
  }
  const solid = add('solid', geometry('solid'), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 }))
  solid.receiveShadow = true
  const wire = add('wire', geometry('wire'), new THREE.MeshBasicMaterial({ color: '#8f9896', transparent: true, opacity: 0.16, depthWrite: false }))
  const aviary = farAviary(source)
  const bigSolid = add('aviary', aviary.solid, solid.material as THREE.Material)
  bigSolid.receiveShadow = true
  const bigWire = add('aviaryWire', aviary.wire, wire.material as THREE.Material)
  const places = { cage: seats, aviary: aviarySeats() }
  // Real shadows of the far cages are slow to redraw. A soft dark patch on the paving stands in for them.
  const patch = softPatch()
  const shade = add('shade', new THREE.PlaneGeometry(2.7, 1.9).rotateX(-Math.PI / 2).translate(-0.12, 0.012, -0.08), new THREE.MeshBasicMaterial({ map: patch, transparent: true, depthWrite: false }))

  const flocks = new Map<string, THREE.InstancedMesh>()
  const flockOf = (look: string) => {
    const known = Object.hasOwn(BIRD_LOOKS, look) ? look : 'lovebird-green'
    if (!flocks.has(known)) {
      const { geometry, material } = createFarBird(BIRD_LOOKS[known])
      const m = add(`birds:${known}`, geometry, material as THREE.Material, MOST * CONFIG.cage.maxBirds)
      m.receiveShadow = true
      flocks.set(known, m)
    }
    return flocks.get(known)!
  }
  let shown: { bird: Bird; at: THREE.Vector3; yaw: number; beat: number }[] = []
  let known = ''
  let time = 0
  const matrix = new THREE.Matrix4()
  const turn = new THREE.Quaternion()
  const spot = new THREE.Vector3()

  const placeBirds = () => {
    for (const m of flocks.values()) m.count = 0
    for (const { bird, at, yaw, beat } of shown) {
      const t = time * 0.9 + beat
      // Now and then it hops.
      spot.copy(at).y += Math.sin(t * 0.7) > 0.8 ? 0.012 * Math.max(0, Math.sin(t * 5)) : 0
      const m = flockOf(bird.look)
      m.setMatrixAt(m.count++, matrix.compose(spot, turn.setFromAxisAngle(up, yaw + 0.35 * Math.sin(t)), one))
    }
    for (const m of flocks.values()) {
      m.visible = m.count > 0
      m.instanceMatrix.needsUpdate = true
    }
  }
  return {
    root,
    sync(cages, fullId, made = Infinity) {
      const placed = cages.map((c) => ({ id: c.id, at: CAGE_SPACES[cageNumber(c.id) - 1], birds: onPerch(c) }))
      const key = JSON.stringify([fullId, Math.min(made, 99), placed.map((c) => [c.id, c.birds.map((b) => [b.id, b.look])])])
      if (key === known) return
      known = key
      const far = placed.filter((c) => c.id !== fullId)
      const small = far.filter((c) => homeKind(c.id) === 'cage')
      const big = far.filter((c) => homeKind(c.id) === 'aviary')
      for (const [m, list] of [[solid, small], [wire, small], [bigSolid, big], [bigWire, big], [shade, far]] as const) {
        list.forEach((c, i) => m.setMatrixAt(i, matrix.makeTranslation(c.at)))
        m.count = list.length
        m.visible = list.length > 0
        m.instanceMatrix.needsUpdate = true
      }
      shown = placed.flatMap((c) =>
        c.birds.flatMap((bird, i) => {
          const seat = places[homeKind(c.id)][i]
          if (!seat || (c.id === fullId && i < made)) return []
          return [{ bird, at: seat.position.clone().add(c.at), yaw: seat.yaw, beat: cageNumber(c.id) * 2.1 + i * 1.7 }]
        }),
      )
      placeBirds()
    },
    update(dt) {
      time += dt
      if (root.visible && shown.length) placeBirds()
    },
  }
}
export const loadFarCages = async (seats: Seat[], source: THREE.Object3D) => createFarCages((await new GLTFLoader().loadAsync('models/cage-far.glb')).scene, seats, source)
