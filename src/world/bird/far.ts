import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { loft, type Ring } from '../loft'
import { SPECIES, type BirdLook } from './looks'

const { lerp } = THREE.MathUtils
/** All far birds share one material, and birds of one color share a shape. */
const plumage = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, side: THREE.DoubleSide })
plumage.userData.shared = true
const shapes = new Map<string, THREE.BufferGeometry>()

function tint(g: THREE.BufferGeometry, color: (i: number) => THREE.Color) {
  const list: number[] = []
  for (let i = 0; i < g.attributes.position.count; i++) list.push(...color(i).toArray())
  g.setAttribute('color', new THREE.Float32BufferAttribute(list, 3))
  g.deleteAttribute('uv')
  return g
}
/** A tube whose color depends on how far along it is (0 to 1) and which side it faces (-1 back, 1 front). */
function tube(rings: Ring[], along: number, round: number, color: (t: number, front: number) => THREE.Color) {
  const g = loft(rings, plumage, along, round).geometry
  const w = round + 1
  return tint(g, (i) => (i < (along + 1) * w ? color(Math.floor(i / w) / along, -Math.sin(((i % w) / round) * Math.PI * 2)) : color(i % 2, 0)))
}

function build(look: BirdLook) {
  const s = SPECIES[look.species]
  const up = (y: number) => 0.017 + (y - 0.017) * s.stretch
  const w = s.width
  const body: Ring[] = [
    [0, up(0.015), -0.036, 0.008 * w, 0.008],
    [0, up(0.032), -0.02, 0.0225 * w, 0.021],
    [0, up(0.053), -0.004, 0.0305 * w, 0.029],
    [0, up(0.075), 0.007, 0.0285 * w * s.neck, 0.027],
    [0, up(0.101), 0.0145, 0.0205 * s.neck, 0.019],
  ]
  const parts = [tube(body, 8, 9, (t, front) => look.body(t, front))]
  for (const k of [-1, 1])
    parts.push(
      tube([[k * 0.014 * w, up(0.012), -0.055 * s.wing, 0.002, 0.004], [k * 0.027 * w, up(0.045), -0.022, 0.0065, 0.018], [k * 0.024 * w, up(0.085), 0.002, 0.0035, 0.007]], 5, 6, (t, front) =>
        t < 0.3 ? look.quill(0.5) : look.wing(t, front),
      ),
    )
  const tail = 0.05 * s.tail
  parts.push(tube([[0, 0.03, -0.03, 0.012, 0.003], [0, 0.03 - tail * 0.76, -0.03 - tail * 0.62, 0.013 * lerp(1, 0.4, s.taper), 0.0012]], 3, 6, (t) => look.tail(t)))

  const at = new THREE.Vector3(0, up(0.105) + 0.004 * s.head, 0.0185)
  const head = new THREE.SphereGeometry(1, 12, 9)
  const n = new THREE.Vector3()
  const p = head.attributes.position
  tint(head, (i) => {
    n.fromBufferAttribute(p, i)
    const eye = Math.hypot(Math.abs(n.x) - 0.85, n.y - 0.18, n.z - 0.41) < 0.3
    return eye ? new THREE.Color('#140c08') : (look.head(n) ?? new THREE.Color(look.under.head))
  })
  head.scale(0.0208 * s.head, 0.0212 * s.head, 0.0222 * s.head).translate(at.x, at.y, at.z)
  const z = at.z + 0.0135 * s.head
  const b = s.beak * s.head
  const horn = new THREE.Color(look.beak[0])
  parts.push(head, tube([[0, at.y, z, 0.0066 * b, 0.0075 * b], [0, at.y - 0.002 * b, z + 0.01 * b, 0.0048 * b, 0.0052 * b], [0, at.y - 0.012 * b, z + 0.012 * b, 0.0004, 0.0004]], 4, 6, () => horn))
  // Both feet as one low block; from here they are a dot.
  const feet = new THREE.BoxGeometry(0.03 * w, 0.02, 0.012).translate(0, 0.012, 0.002)
  parts.push(tint(feet, () => new THREE.Color(look.foot)))
  const whole = mergeGeometries(parts).scale(s.size, s.size, s.size)
  whole.userData.shared = true
  return whole
}

/** A bird as seen from across the garden: one small mesh in place of thousands of feathers. */
export function createFarBird(look: BirdLook, size = 1): THREE.Mesh {
  if (!shapes.has(look.id)) shapes.set(look.id, build(look))
  const m = new THREE.Mesh(shapes.get(look.id)!, plumage)
  m.scale.setScalar(size)
  m.castShadow = m.receiveShadow = true
  return m
}
