// Turns the downloaded Rocketbox people into small game models. Run: node tools/prepare-person.mjs
// Expects assets-src/people/<girl|boy>/ with model.fbx, idle.fbx, walk.fbx and the four .jpg pictures.
import { readFileSync } from 'node:fs'

// The loader and exporter expect a browser; these stand-ins cover the little they use.
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) }
globalThis.window = globalThis
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((b) => {
      this.result = b
      this.onloadend?.()
    })
  }
}
const THREE = await import('three')
const { FBXLoader } = await import('three/addons/loaders/FBXLoader.js')
const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js')
const { NodeIO } = await import('@gltf-transform/core')
const { dedup, prune, resample, weld } = await import('@gltf-transform/functions')

const read = (path) => {
  const b = readFileSync(path)
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')
}
const CM = 0.01

for (const who of ['girl', 'boy']) {
  const dir = `assets-src/people/${who}`
  const model = read(`${dir}/model.fbx`)
  const bones = new Map()
  let mesh
  model.traverse((o) => {
    if (o.isBone) bones.set(o.name, o)
    if (o.isSkinnedMesh) mesh = o
  })
  mesh.material = [].concat(mesh.material).map((m) => new THREE.MeshStandardMaterial({ name: /head/.test(m.name) ? 'head' : 'body', roughness: 0.75, metalness: 0 }))
  if (mesh.material.length === 1) mesh.material = mesh.material[0]
  // FBX measures pictures from the bottom, glTF from the top.
  const uv = mesh.geometry.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
  for (const extra of ['uv1', 'uv2', 'color']) mesh.geometry.deleteAttribute(extra)
  const hips = bones.get('Bip02')

  let strideSpeed = 0
  const clips = ['idle', 'walk'].map((name) => {
    const source = read(`${dir}/${name}.fbx`)
    const clip = source.animations[0]
    const tracks = []
    const rootMove = clip.tracks.find((t) => t.name === 'Bip01.position').values
    // The animations were made on an adult: scale movement by how high the hips are.
    const scale = hips.position.y / rootMove[1]
    if (name === 'walk') strideSpeed = ((rootMove.at(-1) - rootMove[2]) * scale * CM) / clip.duration
    for (const t of clip.tracks) {
      const [bone, property] = t.name.split('.')
      const target = bone.replace('Bip01', 'Bip02')
      if (!bones.has(target)) continue
      if (property === 'quaternion') tracks.push(new THREE.QuaternionKeyframeTrack(`${target}.quaternion`, t.times, t.values))
      else if (property === 'position' && /^Bip01(_Pelvis)?$/.test(bone)) {
        const v = Float32Array.from(t.values, (x) => x * scale)
        if (bone === 'Bip01') for (let i = 0; i < v.length; i += 3) v[i] = v[i + 2] = 0
        tracks.push(new THREE.VectorKeyframeTrack(`${target}.position`, t.times, v))
      }
    }
    return new THREE.AnimationClip(name, clip.duration, tracks)
  })

  const scene = new THREE.Scene()
  scene.userData.strideSpeed = strideSpeed
  const person = new THREE.Group()
  person.name = who
  person.scale.setScalar(CM)
  person.add(...model.children.filter((c) => !c.isLight))
  scene.add(person)
  const glb = await new GLTFExporter().parseAsync(scene, { binary: true, animations: clips, onlyVisible: false })

  const io = new NodeIO()
  const doc = await io.readBinary(new Uint8Array(glb))
  for (const m of doc.getRoot().listMaterials()) {
    const picture = (kind) => doc.createTexture(`${m.getName()}_${kind}`).setMimeType('image/jpeg').setImage(readFileSync(`${dir}/${m.getName()}_${kind}.jpg`))
    m.setBaseColorTexture(picture('color')).setNormalTexture(picture('normal'))
  }
  await doc.transform(weld(), dedup(), resample(), prune())
  await io.write(`public/models/${who}.glb`, doc)
  console.log(who, 'stride', strideSpeed.toFixed(2), 'm/s, hips', (hips.position.y * CM).toFixed(2), 'm, materials', doc.getRoot().listMaterials().map((m) => m.getName()).join())
}
