// Makes a simpler shape and paints it anew from the detailed one. For models whose paint is cut into very many small patches.
import { MeshoptSimplifier } from 'meshoptimizer'

const GAP = 3

/** `from`: position, normal, uv, index, and its picture as RGB `pixels` of `size` squared. */
export async function repaint(from, { triangles, size }) {
  await MeshoptSimplifier.ready
  const P = from.position
  // One corner for each place, whatever patch of paint it belongs to.
  const places = new Map()
  const first = new Uint32Array(P.length / 3)
  const normal = new Float32Array(P.length)
  for (let i = 0; i < first.length; i++) {
    const key = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]].map((v) => Math.round(v * 1e5)).join()
    if (!places.has(key)) places.set(key, i)
    first[i] = places.get(key)
    for (let k = 0; k < 3; k++) normal[first[i] * 3 + k] += from.normal[i * 3 + k]
  }
  const at = (i) => [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]]
  // Only the places in use: leftover twins would count as edges that must stay.
  const used = [...places.values()]
  const number = new Map(used.map((v, i) => [v, i]))
  const joined = Uint32Array.from(from.index, (i) => number.get(first[i]))
  const [less] = MeshoptSimplifier.simplify(joined, Float32Array.from(used.flatMap(at)), 3, triangles * 3, 0.05)
  const simple = less.map((i) => used[i])
  const minus = (a, b) => a.map((v, k) => v - b[k])
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
  const unit = (v) => {
    const l = Math.hypot(...v) || 1
    return v.map((x) => x / l)
  }
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
  const count = simple.length / 3
  const corners = (t) => [simple[t * 3], simple[t * 3 + 1], simple[t * 3 + 2]]
  const facing = Array.from({ length: count }, (_, t) => {
    const [a, b, c] = corners(t).map(at)
    return unit(cross(minus(b, a), minus(c, a)))
  })

  // Patches: neighbors that face nearly the same way, seen flat from that side.
  const beside = Array.from({ length: count }, () => [])
  const edges = new Map()
  for (let t = 0; t < count; t++) {
    const c = corners(t)
    for (let k = 0; k < 3; k++) {
      const key = [c[k], c[(k + 1) % 3]].sort((a, b) => a - b).join()
      for (const o of edges.get(key) ?? []) {
        beside[t].push(o)
        beside[o].push(t)
      }
      edges.set(key, [...(edges.get(key) ?? []), t])
    }
  }
  const patchOf = new Int32Array(count).fill(-1)
  const patches = []
  for (let t = 0; t < count; t++) {
    if (patchOf[t] >= 0) continue
    const list = [t]
    patchOf[t] = patches.length
    for (let i = 0; i < list.length; i++)
      for (const o of beside[list[i]]) {
        if (patchOf[o] >= 0 || dot(facing[o], facing[t]) < 0.55) continue
        patchOf[o] = patches.length
        list.push(o)
      }
    const n = facing[t]
    const side = unit(cross(Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], n))
    const up = cross(n, side)
    const flat = new Map()
    for (const x of list) for (const v of corners(x)) flat.set(v, [dot(at(v), side), dot(at(v), up)])
    const all = [...flat.values()]
    const low = [0, 1].map((k) => Math.min(...all.map((p) => p[k])))
    const high = [0, 1].map((k) => Math.max(...all.map((p) => p[k])))
    patches.push({ list, flat, low, w: high[0] - low[0], h: high[1] - low[1] })
  }

  // The largest scale at which every patch fits, in rows from tall to low.
  const order = [...patches].sort((a, b) => b.h - a.h)
  const place = (scale) => {
    let [x, y, row] = [GAP, GAP, 0]
    for (const p of order) {
      const [w, h] = [Math.ceil(p.w * scale) + GAP * 2, Math.ceil(p.h * scale) + GAP * 2]
      if (w > size) return false
      if (x + w > size) [x, y, row] = [GAP, y + row, 0]
      if (y + h > size) return false
      Object.assign(p, { x, y })
      x += w
      row = Math.max(row, h)
    }
    return true
  }
  let [small, big] = [0, size * 4]
  for (let i = 0; i < 24; i++) {
    const mid = (small + big) / 2
    if (place(mid)) small = mid
    else big = mid
  }
  place(small)

  const source = []
  const uv = []
  const index = []
  for (const p of patches) {
    const made = new Map()
    for (const t of p.list)
      for (const v of corners(t)) {
        if (!made.has(v)) {
          made.set(v, source.length)
          source.push(v)
          const [a, b] = p.flat.get(v)
          uv.push((p.x + (a - p.low[0]) * small) / size, (p.y + (b - p.low[1]) * small) / size)
        }
        index.push(made.get(v))
      }
  }

  // The detailed triangles, sorted into boxes for finding the nearest.
  let [least, most] = [Infinity, -Infinity]
  for (const v of P) [least, most] = [Math.min(least, v), Math.max(most, v)]
  const cell = (most - least) / 160
  const boxes = new Map()
  const boxKey = (x, y, z) => (Math.floor((x - least) / cell) + 8) * 1e6 + (Math.floor((y - least) / cell) + 8) * 1e3 + Math.floor((z - least) / cell) + 8
  for (let t = 0; t < from.index.length; t += 3) {
    const c = [0, 1, 2].map((k) => at(from.index[t + k]))
    const n = unit(cross(minus(c[1], c[0]), minus(c[2], c[0])))
    const keys = new Set([...c, [0, 1, 2].map((k) => (c[0][k] + c[1][k] + c[2][k]) / 3)].map((p) => boxKey(...p)))
    for (const key of keys) {
      if (!boxes.has(key)) boxes.set(key, [])
      boxes.get(key).push({ t, c, n })
    }
  }
  /** The paint on the detailed shape nearest to a point, on a side facing the same way. */
  const paintAt = (p, n) => {
    let best = Infinity
    let found = null
    for (let reach = 1; reach <= 6 && !found; reach++)
      for (let x = -reach; x <= reach; x++)
        for (let y = -reach; y <= reach; y++)
          for (let z = -reach; z <= reach; z++)
            for (const o of boxes.get(boxKey(p[0] + x * cell, p[1] + y * cell, p[2] + z * cell)) ?? []) {
              if (dot(o.n, n) < 0.2) continue
              const [e1, e2, d] = [minus(o.c[1], o.c[0]), minus(o.c[2], o.c[0]), minus(p, o.c[0])]
              const [a, b, c, e, f] = [dot(e1, e1), dot(e1, e2), dot(e2, e2), dot(d, e1), dot(d, e2)]
              const area = a * c - b * b || 1
              let v = Math.max(0, Math.min(1, (c * e - b * f) / area))
              let w = Math.max(0, Math.min(1, (a * f - b * e) / area))
              if (v + w > 1) [v, w] = [v / (v + w), w / (v + w)]
              const off = Math.hypot(...d.map((x, k) => x - e1[k] * v - e2[k] * w))
              if (off < best) [best, found] = [off, { t: o.t, v, w }]
            }
    if (!found) return null
    const U = (k) => {
      const [a, b, c] = [0, 1, 2].map((j) => from.uv[from.index[found.t + j] * 2 + k])
      return a + (b - a) * found.v + (c - a) * found.w
    }
    const [x, y] = [0, 1].map((k) => Math.max(0, Math.min(from.size - 1, Math.floor(U(k) * from.size))))
    return from.pixels.subarray((y * from.size + x) * 3, (y * from.size + x) * 3 + 3)
  }

  const pixels = new Uint8Array(size * size * 3)
  const painted = new Uint8Array(size * size)
  for (let t = 0; t < index.length; t += 3) {
    const v = [index[t], index[t + 1], index[t + 2]]
    const [a, b, c] = v.map((i) => [uv[i * 2] * size, uv[i * 2 + 1] * size])
    const where = v.map((i) => at(source[i]))
    const n = unit(cross(minus(where[1], where[0]), minus(where[2], where[0])))
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (!area) continue
    for (let y = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))); y <= Math.min(size - 1, Math.ceil(Math.max(a[1], b[1], c[1]))); y++)
      for (let x = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))); x <= Math.min(size - 1, Math.ceil(Math.max(a[0], b[0], c[0]))); x++) {
        const [px, py] = [x + 0.5, y + 0.5]
        const s = ((b[0] - px) * (c[1] - py) - (c[0] - px) * (b[1] - py)) / area
        const r = ((c[0] - px) * (a[1] - py) - (a[0] - px) * (c[1] - py)) / area
        if (s < -0.02 || r < -0.02 || s + r > 1.02 || painted[y * size + x]) continue
        const rgb = paintAt([0, 1, 2].map((k) => where[0][k] * s + where[1][k] * r + where[2][k] * (1 - s - r)), n)
        if (!rgb) continue
        pixels.set(rgb, (y * size + x) * 3)
        painted[y * size + x] = 1
      }
  }
  // Paint runs on between the patches, so no bare edge shows from far away.
  let edge = [...painted.keys()].filter((i) => painted[i])
  while (edge.length) {
    const next = []
    for (const i of edge)
      for (const j of [i % size ? i - 1 : -1, (i + 1) % size ? i + 1 : -1, i - size, i + size]) {
        if (j < 0 || j >= painted.length || painted[j]) continue
        painted[j] = 1
        pixels.copyWithin(j * 3, i * 3, i * 3 + 3)
        next.push(j)
      }
    edge = next
  }
  const pull = (list) => Float32Array.from(source.flatMap((s) => list(s)))
  return { position: pull(at), normal: pull((s) => unit([normal[s * 3], normal[s * 3 + 1], normal[s * 3 + 2]])), uv: Float32Array.from(uv), index: Uint32Array.from(index), source, pixels, patches: patches.length }
}
