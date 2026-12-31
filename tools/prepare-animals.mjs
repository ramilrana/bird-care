// Turns the downloaded fox and dog into small game models. Run: node tools/prepare-animals.mjs
// Expects assets-src/animals/fox/fox-1.glb and assets-src/animals/golden/golden-retriever-rigged.glb. Add fox or dog for only one.
// The originals are not stored with the project; see CREDITS.md.
import { writeFileSync } from 'node:fs'
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, prune, quantize, resample, textureCompress } from '@gltf-transform/functions'
import sharp from 'sharp'
import { makeMoves } from './golden-moves.mjs'
import { repaint } from './repaint.mjs'
import { pack } from '../src/world/packed.ts'

const io = new NodeIO().registerExtensions(ALL_EXTENSIONS)
const only = process.argv[2]
const triangles = (p) => p.getIndices().getCount() / 3

/** Keeps the named movements under the game's names, and drops the rest. */
function keepMoves(doc, names) {
  const wanted = new Map(Object.entries(names).map(([ours, theirs]) => [theirs, ours]))
  for (const a of doc.getRoot().listAnimations()) {
    if (wanted.has(a.getName())) a.setName(wanted.get(a.getName()))
    else {
      for (const x of [...a.listChannels(), ...a.listSamplers()]) x.dispose()
      a.dispose()
    }
  }
}
/** Puts everything under one node that sets the size, and notes how fast the feet go. */
function finish(doc, name, scale, lift, speeds) {
  const [scene] = doc.getRoot().listScenes()
  const top = doc.createNode(name).setScale([scale, scale, scale]).setTranslation([0, lift, 0])
  for (const n of scene.listChildren()) top.addChild(n)
  scene.addChild(top).setExtras({ speeds: Object.fromEntries(Object.entries(speeds).map(([k, v]) => [k, v * scale])) })
}
/** Takes dark specks off the coat. Only the head and the paws have black on them. */
function cleanCoat(made, bones, size, dark = 95) {
  const { pixels, uv, index } = made
  const wrong = new Uint8Array(size * size)
  for (let t = 0; t < index.length; t += 3) {
    const v = [...index.slice(t, t + 3)]
    if (v.some((i) => /head|jaw|foot|toe/i.test(bones[made.source[i]]))) continue
    const [x, y] = [0, 1].map((k) => v.map((i) => uv[i * 2 + k] * size))
    for (let b = Math.max(0, Math.floor(Math.min(...y)) - 2); b <= Math.min(size - 1, Math.max(...y) + 2); b++)
      for (let a = Math.max(0, Math.floor(Math.min(...x)) - 2); a <= Math.min(size - 1, Math.max(...x) + 2); a++) if (pixels[(b * size + a) * 3] < dark) wrong[b * size + a] = 1
  }
  // The paint around a speck grows over it.
  let left = [...wrong.keys()].filter((i) => wrong[i])
  while (left.length) {
    const done = []
    for (const i of left) {
      const near = [i - 1, i + 1, i - size, i + size].filter((j) => j >= 0 && j < wrong.length && !wrong[j])
      if (!near.length) continue
      for (let k = 0; k < 3; k++) pixels[i * 3 + k] = near.reduce((s, j) => s + pixels[j * 3 + k], 0) / near.length
      done.push(i)
    }
    if (!done.length) break
    for (const i of done) wrong[i] = 0
    left = left.filter((i) => wrong[i])
  }
}
/** Gives a mesh a simpler shape with fresh, larger patches of paint. Bones are carried over from the corners that stay. */
async function lighten(doc, p, most, size, bones, saturation = 1) {
  const picture = p.getMaterial().getBaseColorTexture()
  const from = 2048
  const { data } = await sharp(picture.getImage()).removeAlpha().resize(from, from).raw().toBuffer({ resolveWithObject: true })
  const list = (name) => Float32Array.from(p.getAttribute(name).getArray())
  const made = await repaint({ position: list('POSITION'), normal: list('NORMAL'), uv: list('TEXCOORD_0'), index: Uint32Array.from(p.getIndices().getArray()), pixels: data, size: from }, { triangles: most, size })
  if (bones) cleanCoat(made, bones, size)
  const accessor = (type, array) => doc.createAccessor().setType(type).setArray(array).setBuffer(doc.getRoot().listBuffers()[0])
  for (const name of ['JOINTS_0', 'WEIGHTS_0']) {
    const old = p.getAttribute(name)
    const Kind = old.getArray().constructor
    p.setAttribute(name, accessor('VEC4', Kind.from(made.source.flatMap((s) => [...old.getArray().subarray(s * 4, s * 4 + 4)]))).setNormalized(old.getNormalized()))
  }
  p.setAttribute('POSITION', accessor('VEC3', made.position))
  p.setAttribute('NORMAL', accessor('VEC3', made.normal))
  p.setAttribute('TEXCOORD_0', accessor('VEC2', made.uv))
  p.setIndices(accessor('SCALAR', made.index))
  picture.setImage(await sharp(made.pixels, { raw: { width: size, height: size, channels: 3 } }).modulate({ saturation }).png().toBuffer()).setMimeType('image/png')
  console.log('  ', made.patches, 'patches of paint,', made.source.length, 'corners')
}
/** Turns are kept in half the space, exact to a few thousandths of a degree. */
function shortenTurns(doc) {
  for (const c of doc.getRoot().listAnimations().flatMap((a) => a.listChannels())) {
    const out = c.getSampler().getOutput()
    if (c.getTargetPath() === 'rotation' && out.getArray() instanceof Float32Array) out.setArray(Int16Array.from(out.getArray(), (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767))).setNormalized(true)
  }
}
async function save(doc, name, size, tolerance) {
  await doc.transform(
    dedup(),
    resample(tolerance ? { tolerance } : {}),
    prune({ keepExtras: true }),
    textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [size, size], quality: 82 }),
    quantize({ quantizePosition: 14, quantizeNormal: 10, quantizeTexcoord: 12 }),
  )
  if (tolerance) shortenTurns(doc)
  const plain = await io.writeBinary(doc)
  writeFileSync(`public/models/${name}.bcp`, pack(plain))
  const n = doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives()).reduce((t, p) => t + triangles(p), 0)
  console.log(name, n, 'triangles,', (plain.length / 1e6).toFixed(2), 'MB,', JSON.stringify(doc.getRoot().listScenes()[0].getExtras()))
}

if (!only || only === 'fox') {
  const doc = await io.read('assets-src/animals/fox/fox-1.glb')
  const root = doc.getRoot()
  const travel = (name) => {
    // The versions that move forward tell how fast the feet go.
    const a = root.listAnimations().find((x) => x.getName() === name)
    let best = 0
    for (const c of a.listChannels()) {
      if (c.getTargetPath() !== 'translation') continue
      const [times, out] = [c.getSampler().getInput(), c.getSampler().getOutput()]
      const [from, to] = [out.getElement(0, []), out.getElement(out.getCount() - 1, [])]
      best = Math.max(best, Math.hypot(...to.map((v, i) => v - from[i])) / times.getElement(times.getCount() - 1, [])[0])
    }
    return best
  }
  const speeds = { walk: travel('Fox_Walk'), run: travel('Fox_Run') }
  keepMoves(doc, { idle: 'Fox_Idle', walk: 'Fox_Walk_InPlace', run: 'Fox_Run_InPlace', sit: 'Fox_Sit2_Idle', paw: 'Fox_Attack_Paws', jump: 'Fox_Jump_Pivot_InPlace', somersault: 'Fox_Somersault_InPlace' })
  for (const m of root.listMeshes()) for (const p of m.listPrimitives()) for (const extra of ['TANGENT', 'TEXCOORD_1']) p.setAttribute(extra, null)
  for (const m of root.listMaterials()) m.setRoughnessFactor(0.95).setMetallicFactor(0).setMetallicRoughnessTexture(null)
  finish(doc, 'fox', 0.0356, 0, speeds)
  await save(doc, 'fox', 1024)
}
if (!only || only === 'dog') {
  const doc = await io.read('assets-src/animals/golden/golden-retriever-rigged.glb')
  const root = doc.getRoot()
  const speeds = await makeMoves(doc)
  const names = root.listSkins()[0].listJoints().map((j) => j.getName())
  for (const p of root.listMeshes().flatMap((m) => m.listPrimitives())) {
    const [joints, weights] = ['JOINTS_0', 'WEIGHTS_0'].map((n) => p.getAttribute(n))
    // The bone that moves each corner most.
    const bones = Array.from({ length: joints.getCount() }, (_, i) => {
      const w = weights.getElement(i, [])
      return names[joints.getElement(i, [])[w.indexOf(Math.max(...w))]]
    })
    await lighten(doc, p, 5600, 1024, bones, 0.84)
  }
  for (const m of root.listMaterials()) m.setNormalTexture(null).setMetallicRoughnessTexture(null).setMetallicFactor(0).setRoughnessFactor(0.85).setDoubleSided(false)
  finish(doc, 'dog', 1.14, 0, speeds)
  await save(doc, 'dog', 1024, 0.0008)
}
