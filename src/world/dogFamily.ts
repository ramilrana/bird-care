import * as THREE from 'three'
import { CONFIG } from '../sim/config'
import { isGrownDog } from '../sim/dog'
import type { Dog } from '../sim/types'
import type { AnimalView, DogMove } from './animal'
import { createDogMover, DOG_PLACE, SECOND_BED, type DogMover, type DogPlace } from './dogMover'
import { groundAt, SOLIDS } from './garden'
import { oneMeshPerMaterial, standard } from './materials'
import type { Walker } from './movement'

export interface DogFamily {
  /** The dogs, their beds and their bowl. */
  root: THREE.Group
  readonly dogs: readonly { readonly id: string; readonly position: THREE.Vector3; readonly move: DogMove }[]
  /** Bones to be seen in the bowl. */
  readonly bones: number
  sync(dogs: readonly Dog[], bowl: number): void
  /** `fox` is where a fox is. Fed grown dogs chase it. `home` calls all to the bowl. */
  update(dt: number, player: Walker, fox: THREE.Vector3 | null, home: boolean, shown?: boolean): void
  /** Just over the head of a dog, and the middle of it, in the world. */
  headOf(id: string, out: THREE.Vector3): THREE.Vector3 | null
  bodyOf(id: string, out: THREE.Vector3): THREE.Vector3 | null
  /** It sits down and looks at the player for a moment. */
  greet(id: string): void
}
/** How big a pup is when it is born, compared with a grown dog. */
const NEWBORN = 0.4
export const sizeOf = (d: Dog) => (isGrownDog(d) ? 1 : NEWBORN + (1 - NEWBORN) * (d.ageDays / CONFIG.dog.growDays))
const COLLARS = { male: '#3f7fd6', female: '#d9463b', born: '#f0bd2f' }
/** No nearer than this from middle to middle, for grown dogs. */
const APART = 0.45
const FROM_PLAYER = 0.55

const { bed: FIRST_BED, bowl: BOWL } = DOG_PLACE
/** All at the same distance from the bowl, round the front of it. */
const eatsAt = (turn: number) => ({ x: BOWL.x + 0.02 + Math.sin(turn) * 0.68, z: BOWL.z + Math.cos(turn) * 0.68 })
const PLACES: Record<'first' | 'second' | 'third', DogPlace> = {
  first: { bed: FIRST_BED, door: { x: FIRST_BED.x, z: 1.1 }, eats: eatsAt(0), gap: 0 },
  second: { bed: SECOND_BED, door: { x: SECOND_BED.x, z: 1.5 }, eats: eatsAt(0.95), gap: 0.45 },
  third: { bed: { x: SECOND_BED.x - 0.1, z: 1.8 }, door: { x: SECOND_BED.x - 0.1, z: 1.95 }, eats: eatsAt(-0.95), gap: 0.7 },
}
/** Beside the first bed, for a pup whose mother sleeps there. */
const BY_FIRST = { bed: { x: FIRST_BED.x + 0.55, z: 1.25 }, door: { x: FIRST_BED.x + 0.55, z: 1.45 } }

function makeBed(at: { x: number; z: number }) {
  const cloth = standard('#6d8751', 0.95)
  const pillow = standard('#e8dfca', 0.95)
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.075, 10, 28), cloth)
  rim.rotation.x = Math.PI / 2
  rim.scale.set(1.12, 0.82, 1)
  rim.position.y = 0.07
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 28), pillow)
  mat.scale.set(1.12, 1, 0.82)
  mat.position.y = 0.035
  const bed = new THREE.Group()
  bed.add(rim, mat)
  bed.position.set(at.x, 0.035, at.z)
  return bed
}
/** The beds, and the bowl with its bones. */
function furniture() {
  const root = new THREE.Group()
  const still = new THREE.Group()
  const bed = makeBed(DOG_PLACE.bed)
  const steel = standard('#c4c8c7', 0.4, { metalness: 0.7, side: THREE.DoubleSide })
  const wood = standard('#8d643d', 0.75)
  // The dog cannot reach the ground when it eats, so the bowl stands on a block.
  const block = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.2, 0.26), wood)
  block.position.y = 0.1
  const dish = new THREE.Mesh(new THREE.LatheGeometry([[0, 0.205], [0.08, 0.205], [0.125, 0.275], [0.135, 0.275]].map(([x, y]) => new THREE.Vector2(x, y)), 24), steel)
  const stand = new THREE.Group()
  stand.add(block, dish)
  stand.position.set(DOG_PLACE.bowl.x, 0.035, DOG_PLACE.bowl.z)
  still.add(bed, stand)
  const second = new THREE.Group()
  second.add(makeBed(SECOND_BED))
  for (const group of [still, second]) {
    group.traverse((o) => void (o.castShadow = o.receiveShadow = true))
    oneMeshPerMaterial(group)
  }

  const shape = new THREE.CapsuleGeometry(0.014, 0.085, 3, 8)
  shape.rotateZ(Math.PI / 2)
  const bones = new THREE.InstancedMesh(shape, standard('#efe6d0', 0.8), CONFIG.dog.familyBowl)
  const m = new THREE.Matrix4()
  for (let i = 0; i < CONFIG.dog.familyBowl; i++) {
    m.makeRotationY(i * 1.9).setPosition(DOG_PLACE.bowl.x + Math.sin(i * 2.4) * 0.028, 0.255 + i * 0.013, DOG_PLACE.bowl.z + Math.cos(i * 2.4) * 0.028)
    bones.setMatrixAt(i, m)
  }
  bones.computeBoundingSphere()
  root.add(still, second, bones)
  return { root, bones, second }
}


const RING = new THREE.TorusGeometry(0.098, 0.013, 6, 20)
const leather = new Map<string, THREE.Material>()
const leatherOf = (color: string) => {
  if (!leather.has(color)) leather.set(color, standard(color, 0.6))
  return leather.get(color)!
}
/** A collar, on the neck of the model as it was made. */
function putCollar(view: AnimalView<DogMove>, color: string) {
  const neck = view.root.getObjectByName('neck1')
  const head = view.root.getObjectByName('head')
  if (!neck || !head) return
  view.root.updateMatrixWorld(true)
  const [from, to] = [neck.getWorldPosition(new THREE.Vector3()), head.getWorldPosition(new THREE.Vector3())]
  const along = to.clone().sub(from)
  const ring = new THREE.Mesh(RING, leatherOf(color))
  ring.position.copy(from).addScaledVector(along, 0.45)
  ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), along.normalize())
  ring.scale.multiplyScalar(view.root.scale.x)
  view.root.parent?.add(ring)
  neck.attach(ring)
}

interface Member extends DogMover {
  readonly id: string
  readonly move: DogMove
  /** Where the others are. */
  others: THREE.Vector3[]
  dog: Dog
  head: THREE.Object3D | null
}
/** `make` gives another dog, which shares its shape and pictures with the others. */
export function createDogFamily(make: () => AnimalView<DogMove>): DogFamily {
  const root = new THREE.Group()
  root.visible = false
  const { root: things, bones, second } = furniture()
  root.add(things)
  let members: Member[] = []
  let left = 0

  const free = (x: number, z: number) => !SOLIDS.some((b) => x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3)
  const join = (d: Dog): Member => {
    const view = make()
    root.add(view.root)
    putCollar(view, COLLARS[d.born ? 'born' : d.sex])
    const mover = createDogMover(view)
    const m: Member = {
      ...mover,
      get resting() {
        return mover.resting
      },
      get move() {
        return view.move
      },
      id: d.id,
      dog: d,
      others: [],
      head: view.root.getObjectByName('head') ?? null,
    }
    // A pup appears at its mother's side, a bought dog in front of the shop.
    const mother = d.born ? members.find((x) => !x.dog.born && x.dog.sex === 'female') : null
    const by = mother ? mother.position : new THREE.Vector3(FIRST_BED.x - 0.2 - members.length * 0.8, 0, 1.2)
    const spots = [[0.6, 0.4], [-0.6, 0.4], [0, 0.8], [0.8, 0], [-0.8, 0], [0, 0]]
    const [dx, dz] = mother ? spots.find(([x, z]) => free(by.x + x, Math.max(1, by.z + z))) ?? [0, 0.6] : [0, 0]
    const z = Math.max(1, by.z + dz)
    m.position.set(by.x + dx, groundAt(z), z)
    return m
  }
  const placeOf = (m: Member): DogPlace => {
    if (m.dog.born && members.length > 1) {
      const mother = members.find((x) => !x.dog.born && x.dog.sex === 'female')
      return mother && mother === members.find((x) => !x.dog.born) ? { ...PLACES.third, ...BY_FIRST } : PLACES.third
    }
    return m === members.find((x) => !x.dog.born) || members.length < 2 ? PLACES.first : PLACES.second
  }
  /** Two that came too close step apart, a little in each picture. Before that, one that is hemmed in between the others and the player gets out of the player's way. */
  const part = (dt: number, player: Walker) => {
    for (const m of members) {
      const [x, z] = [m.position.x - player.x, m.position.z - player.z]
      const close = Math.hypot(x, z)
      if (m.resting || close >= FROM_PLAYER || close < 1e-4) continue
      const step = Math.min(FROM_PLAYER - close, 2 * dt)
      // Straight away, or else to a side.
      for (const turn of [0, 1, -1]) {
        const [c, s] = [Math.cos(turn), Math.sin(turn)]
        const [nx, nz] = [m.position.x + ((x * c - z * s) / close) * step, m.position.z + ((x * s + z * c) / close) * step]
        if (!free(nx, nz)) continue
        m.position.set(nx, groundAt(nz), nz)
        break
      }
    }
    members.forEach((a, i) =>
      members.slice(i + 1).forEach((b) => {
        const room = APART * Math.min(1, (a.view.root.scale.x + b.view.root.scale.x) / 2)
        let [x, z] = [a.position.x - b.position.x, a.position.z - b.position.z]
        const close = Math.hypot(x, z)
        if (close >= room) return
        if (close < 1e-4) [x, z] = [1, 0]
        const l = Math.hypot(x, z)
        const step = Math.min((room - close) / 2, 0.7 * dt)
        for (const [m, way] of [[a, 1], [b, -1]] as const) {
          if (m.resting) continue
          const [nx, nz] = [m.position.x + (x / l) * step * way, m.position.z + (z / l) * step * way]
          if (free(nx, nz)) m.position.set(nx, groundAt(nz), nz)
        }
      }),
    )
  }
  const of = (id: string) => (root.visible ? members.find((m) => m.id === id) : undefined)
  return {
    root,
    get dogs() {
      return members
    },
    get bones() {
      return bones.count
    },
    sync(dogs, bowl) {
      left = bowl
      bones.count = Math.min(CONFIG.dog.familyBowl, Math.ceil(left))
      bones.visible = bones.count > 0
      root.visible = dogs.length > 0
      const gone = members.filter((m) => !dogs.some((d) => d.id === m.id))
      for (const m of gone) {
        root.remove(m.view.root)
        // Its shape and pictures belong to all dogs; only its own bones go.
        m.view.root.traverse((o) => o instanceof THREE.SkinnedMesh && o.skeleton.dispose())
      }
      const was = members.length
      if (gone.length) members = members.filter((m) => !gone.includes(m))
      for (const d of dogs) {
        const m = members.find((x) => x.id === d.id)
        if (m) m.dog = d
        else members.push(join(d))
      }
      if (gone.length || members.length !== was) for (const m of members) m.others = members.filter((x) => x !== m).map((x) => x.position)
      second.visible = dogs.length > 1
      for (const m of members) m.sync({ hungry: m.dog.food < CONFIG.dog.guardsAt, full: m.dog.food >= 95, bones: left > 0, size: sizeOf(m.dog), place: placeOf(m) })
    },
    update(dt, player, fox, home, shown = true) {
      for (const m of members) {
        m.update(dt, player, isGrownDog(m.dog) ? fox : null, home, m.others, shown)
      }
      if (members.length > 1) part(dt, player)
    },
    headOf(id, out) {
      const m = of(id)
      if (!m) return null
      if (m.head) m.head.getWorldPosition(out)
      else m.view.root.getWorldPosition(out).setY(out.y + 0.6 * m.view.root.scale.y)
      out.y += 0.16 * m.view.root.scale.y
      return out
    },
    bodyOf(id, out) {
      const m = of(id)
      if (!m) return null
      m.view.root.getWorldPosition(out)
      out.y += 0.35 * m.view.root.scale.y
      return out
    },
    greet: (id) => of(id)?.greet(),
  }
}
