// Makes the simple cage seen from across the garden, out of the game's own cage. Run: node tools/prepare-far-cage.mjs
import { Document, NodeIO } from '@gltf-transform/core'
import { MeshoptSimplifier } from 'meshoptimizer'
import { BufferAttribute, BufferGeometry, Color } from 'three'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'

const WIRE = /^(mesh_|door_mesh_|hatch_mesh_)/
/** The large parts. Everything sold later, and everything smaller than a dot from there, is left out. */
const KEEP = /^(front|back|end_|roof_|door_|hatch_|bar_|back_panel|back_edge|back_strip|flashing|cap|tray_|runner_|low_perch$|right_perch$|nest_a|lid_a|bottle$|cup_a)/
/** Meters. More than this tears the frames, which are thin and full of holes. The flat panels tear at once, so they stay as they are. */
const ERROR = 0.0008
const FLAT = /_panel_/

await MeshoptSimplifier.ready
const source = await new NodeIO().read('public/models/cage.glb')
const solid = []
const wire = []
for (const n of source.getRoot().listNodes()) {
  const name = n.getName()
  const isWire = WIRE.test(name)
  if (!n.getMesh() || (!isWire && !KEEP.test(name))) continue
  const m = n.getWorldMatrix()
  for (const prim of n.getMesh().listPrimitives()) {
    const p = prim.getAttribute('POSITION')
    const at = new Float32Array(p.getCount() * 3)
    for (let i = 0; i < p.getCount(); i++) {
      const [x, y, z] = p.getElement(i, [])
      for (let k = 0; k < 3; k++) at[i * 3 + k] = m[k] * x + m[4 + k] * y + m[8 + k] * z + m[12 + k]
    }
    let g = new BufferGeometry().setAttribute('position', new BufferAttribute(at, 3))
    g.setIndex(new BufferAttribute(new Uint32Array(prim.getIndices()?.getArray() ?? at.keys().filter((i) => i % 3 === 0).map((i) => i / 3)), 1))
    g = mergeVertices(g, 1e-4)
    if (!isWire && !FLAT.test(name)) {
      const [fewer] = MeshoptSimplifier.simplify(new Uint32Array(g.index.array), new Float32Array(g.attributes.position.array), 3, 0, ERROR, ['ErrorAbsolute'])
      if (!fewer.length) continue
      g.setIndex(new BufferAttribute(fewer, 1))
      g = mergeVertices(g.toNonIndexed(), 1e-6)
    }
    if (!isWire) {
      const c = new Color(prim.getMaterial()?.getName() || '#c4c8c7').multiplyScalar(0.75).toArray()
      g.setAttribute('color', new BufferAttribute(new Float32Array(Array.from({ length: g.attributes.position.count }, () => c).flat()), 3))
    }
    ;(isWire ? wire : solid).push(g)
  }
}

const doc = new Document()
const buffer = doc.createBuffer()
const scene = doc.createScene()
for (const [name, parts] of [['solid', solid], ['wire', wire]]) {
  const g = mergeGeometries(parts)
  const prim = doc.createPrimitive().setAttribute('POSITION', doc.createAccessor().setType('VEC3').setArray(g.attributes.position.array).setBuffer(buffer))
  if (g.attributes.color) prim.setAttribute('COLOR_0', doc.createAccessor().setType('VEC3').setArray(new Uint8Array(g.attributes.color.array.map((v) => Math.round(v * 255)))).setNormalized(true).setBuffer(buffer))
  prim.setIndices(doc.createAccessor().setType('SCALAR').setArray(new Uint16Array(g.index.array)).setBuffer(buffer))
  if (g.attributes.position.count > 65535) throw new Error('Too many corners')
  scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim)))
  console.log(name, 'triangles', g.index.count / 3)
}
await new NodeIO().write('public/models/cage-far.glb', doc)
