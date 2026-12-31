// Makes the owner's cage model light enough for phones. Run: node tools/prepare-cage.mjs
import { NodeIO } from '@gltf-transform/core'
import { prune, simplifyPrimitive, weldPrimitive } from '@gltf-transform/functions'
import { MeshoptSimplifier } from 'meshoptimizer'

const HARDWARE = /bolt|screw|spacer|bracket|plug/
const WIRE = /^(mesh_|door_mesh_|hatch_mesh_)/
/** Round parts and how much of their detail to keep. */
const ROUND = [
  [/^castor_/, 0.07],
  [/^bead_/, 0.03],
  [/^hoop/, 0.07],
  [/^toy|^blocks/, 0.25],
  [/_perch_|^shelf_mount/, 0.05],
  [/_perch$/, 0.5],
  [/^bottle|^cup_|^swing/, 0.35],
  [/^end_|^front$|^back$|^latch|^tie_|^nest_/, 0.4],
  [/^bar_/, 0.3],
]

const doc = await new NodeIO().read('assets-src/cage.glb')
const root = doc.getRoot()
const buffer = root.listBuffers()[0]
await MeshoptSimplifier.ready

const nodes = () => root.listNodes().filter((n) => n.getMesh())
for (const n of nodes()) if (HARDWARE.test(n.getName())) n.dispose()

// Outline of a flat set of points, counterclockwise, with nearly straight corners dropped.
function outline(pts) {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])
  const half = (list) => {
    const h = []
    for (const q of list) {
      while (h.length > 1 && cross(h.at(-2), h.at(-1), q) <= 0) h.pop()
      h.push(q)
    }
    return h.slice(0, -1)
  }
  let hull = [...half(p), ...half(p.reverse())]
  while (hull.length > 8) {
    let least = Infinity
    let at = 0
    hull.forEach((q, i) => {
      const a = Math.abs(cross(hull.at(i - 1), q, hull[(i + 1) % hull.length]))
      if (a < least) [least, at] = [a, i]
    })
    hull = hull.filter((_, i) => i !== at)
  }
  return hull
}

/** Rectangles covering `outer` except for `holes`. All are [x0, y0, x1, y1]. */
function around(outer, holes) {
  const ys = [...new Set([outer[1], outer[3], ...holes.flatMap((h) => [h[1], h[3]])])].sort((a, b) => a - b)
  const out = []
  for (let i = 0; i + 1 < ys.length; i++) {
    const [y0, y1] = [ys[i], ys[i + 1]]
    let x = outer[0]
    for (const h of holes.filter((h) => h[1] < y1 && h[3] > y0).sort((a, b) => a[0] - b[0])) {
      if (h[0] - x > 1) out.push([x, y0, h[0], y1])
      x = Math.max(x, h[2])
    }
    if (outer[2] - x > 1) out.push([x, y0, outer[2], y1])
  }
  return out
}

function worldBox(name) {
  const n = nodes().find((x) => x.getName() === name)
  const m = n.getMatrix()
  const p = n.getMesh().listPrimitives()[0].getAttribute('POSITION')
  const b = [Infinity, Infinity, -Infinity, -Infinity]
  for (let i = 0; i < p.getCount(); i++) {
    const [x, y, z] = p.getElement(i, [])
    const X = m[0] * x + m[4] * y + m[8] * z + m[12]
    const Z = m[2] * x + m[6] * y + m[10] * z + m[14]
    b[0] = Math.min(b[0], X)
    b[1] = Math.min(b[1], Z)
    b[2] = Math.max(b[2], X)
    b[3] = Math.max(b[3], Z)
  }
  return b
}
const openings = ['door_mesh_left', 'door_mesh_right', 'hatch_mesh_left', 'hatch_mesh_right'].map(worldBox)

for (const n of nodes().filter((n) => WIRE.test(n.getName()))) {
  const old = n.getMesh().listPrimitives()[0]
  const p = old.getAttribute('POSITION')
  const min = p.getMin([])
  const max = p.getMax([])
  const size = max.map((v, i) => v - min[i])
  const thin = size.indexOf(Math.min(...size))
  // u runs across and v runs up, so the wire's tall openings stand upright.
  const [u, v] = [0, 1, 2].filter((a) => a !== thin)
  const depth = (min[thin] + max[thin]) / 2
  const verts = []
  const index = []
  const polygon = (corners) => {
    const base = verts.length
    verts.push(...corners)
    for (let i = 1; i + 1 < corners.length; i++) index.push(base, base + i, base + i + 1)
  }
  if (n.getName() === 'mesh_front') {
    for (const [x0, y0, x1, y1] of around([min[u], min[v], max[u], max[v]], openings)) polygon([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])
  } else {
    const pts = []
    for (let i = 0; i < p.getCount(); i++) {
      const e = p.getElement(i, [])
      pts.push([e[u], e[v]])
    }
    polygon(outline(pts))
  }
  const position = new Float32Array(verts.length * 3)
  const normal = new Float32Array(verts.length * 3)
  const uv = new Float32Array(verts.length * 2)
  verts.forEach(([a, b], i) => {
    position[i * 3 + u] = a
    position[i * 3 + v] = b
    position[i * 3 + thin] = depth
    normal[i * 3 + thin] = 1
    uv.set([a, b], i * 2)
  })
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(buffer)
  n.setMesh(
    doc.createMesh(n.getName()).addPrimitive(
      doc
        .createPrimitive()
        .setMaterial(old.getMaterial())
        .setAttribute('POSITION', accessor('VEC3', position))
        .setAttribute('NORMAL', accessor('VEC3', normal))
        .setAttribute('TEXCOORD_0', accessor('VEC2', uv))
        .setIndices(accessor('SCALAR', new Uint16Array(index))),
    ),
  )
}

const done = new Set()
for (const n of nodes()) {
  const rule = ROUND.find(([r]) => r.test(n.getName()))
  if (!rule || done.has(n.getMesh())) continue
  done.add(n.getMesh())
  for (const prim of n.getMesh().listPrimitives()) {
    // Without its normals the surface joins up, so it can be simplified; the game smooths it again.
    prim.setAttribute('NORMAL', null)
    weldPrimitive(prim)
    simplifyPrimitive(prim, { simplifier: MeshoptSimplifier, ratio: rule[1], error: 0.02 })
  }
}

await doc.transform(prune({ keepAttributes: true }))
await new NodeIO().write('public/models/cage.glb', doc)
const count = nodes().map((n) => [n.getName(), n.getMesh().listPrimitives().reduce((t, p) => t + p.getIndices().getCount() / 3, 0)])
console.log('triangles', count.reduce((t, c) => t + c[1], 0), '| heaviest', count.sort((a, b) => b[1] - a[1]).slice(0, 24).map((c) => c.join(':')).join(' '))
