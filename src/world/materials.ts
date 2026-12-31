import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

/** Repeatable random numbers, so the garden looks the same on every visit. */
export function makeRandom(seed: number) {
  let s = seed % 2147483647
  const next = () => (s = (s * 16807) % 2147483647) / 2147483647
  return { next, range: (a: number, b: number) => a + (b - a) * next() }
}
export type Random = ReturnType<typeof makeRandom>

export function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!, w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Breaks up a flat color with soft world-space variation: wood grain, dirt, weathering. */
export function weathered<M extends THREE.MeshStandardMaterial>(mat: M, scale: [number, number, number], amount: number): M {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vNp;')
      .replace('#include <project_vertex>', '#include <project_vertex>\nvNp=(modelMatrix*vec4(transformed,1.)).xyz;')
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vNp;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{vec3 q=vNp*vec3(${scale.map((x) => x.toFixed(2)).join()});
float n=n3(q)*.5+n3(q*2.7)*.3+n3(q*7.1)*.2;diffuseColor.rgb*=1.+(n-.5)*${(2 * amount).toFixed(2)};}`,
      )
  }
  mat.customProgramCacheKey = () => `weathered:${scale.join()}:${amount}`
  return mat
}

export const standard = (color: THREE.ColorRepresentation, roughness = 0.8, extra: THREE.MeshStandardMaterialParameters = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness, ...extra })

/** A slightly curved card rooted at y=0 with its tip at y=1, used for leaves and feathers. */
export function cardGeometry(segments = 4) {
  const g = new THREE.PlaneGeometry(1, 1, 2, segments)
  g.translate(0, 0.5, 0)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    p.setZ(i, -0.9 * x * x - 0.1 * y * y)
  }
  g.computeVertexNormals()
  return g
}

/** A leaf with a real outline, so nothing has to be cut out of it. It sits where a card would. */
export function solidLeaf() {
  const outline = [[0, 0], [0.31, 0.3], [-0.31, 0.3], [0.29, 0.7], [-0.29, 0.7], [0, 1]]
  const g = new THREE.BufferGeometry()
  const set = (name: string, size: number, of: (x: number, y: number) => number[]) =>
    g.setAttribute(name, new THREE.Float32BufferAttribute(outline.flatMap(([x, y]) => of(x, y)), size))
  set('position', 3, (x, y) => [x, y, -0.9 * x * x - 0.1 * y * y])
  set('normal', 3, (x, y) => new THREE.Vector3(1.8 * x, 0.2 * y, 1).normalize().toArray())
  set('uv', 2, (x, y) => [x + 0.5, y])
  g.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4, 3, 5, 4])
  return g
}

/** Places a card at `at`, pointing toward `tip`, lying on a surface with normal `n`, lifted by `tilt` radians. */
export function layCard(at: THREE.Vector3, tip: THREE.Vector3, n: THREE.Vector3, width: number, length: number, tilt: number) {
  const y = tip.clone().addScaledVector(n, -tip.dot(n)).normalize().multiplyScalar(Math.cos(tilt)).addScaledVector(n, Math.sin(tilt)).normalize()
  const x = y.clone().cross(n).normalize()
  const z = x.clone().cross(y)
  return new THREE.Matrix4().makeBasis(x.multiplyScalar(width), y.multiplyScalar(length), z.multiplyScalar(width)).setPosition(at)
}

/** Joins still parts that share a material, so they draw in one step. Parts in `moving` stay as they are. */
export function oneMeshPerMaterial(root: THREE.Object3D, moving: THREE.Object3D[] = []) {
  root.updateWorldMatrix(true, true)
  const toRoot = root.matrixWorld.clone().invert()
  const groups = new Map<string, THREE.Mesh[]>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.InstancedMesh || o === root || moving.includes(o)) return
    const g = o.geometry as THREE.BufferGeometry
    const key = [(o.material as THREE.Material).uuid, Object.keys(g.attributes).sort(), !!g.index, o.castShadow, o.receiveShadow].join()
    groups.set(key, [...(groups.get(key) ?? []), o])
  })
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const shapes = list.map((m) => (m.geometry as THREE.BufferGeometry).clone().applyMatrix4(toRoot.clone().multiply(m.matrixWorld)))
    const joined = new THREE.Mesh(mergeGeometries(shapes), list[0].material)
    joined.castShadow = list[0].castShadow
    joined.receiveShadow = list[0].receiveShadow
    for (const m of list) {
      m.removeFromParent()
      m.geometry.dispose()
    }
    root.add(joined)
  }
}

/** Frees a removed model. Pictures, and anything marked as shared, belong to other models too and are kept. */
export function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (!o.geometry.userData.shared) o.geometry.dispose()
    for (const m of [o.material].flat()) if (!m.userData.shared) m.dispose()
    if (o instanceof THREE.InstancedMesh) o.dispose()
  })
}

export interface Placed {
  m: THREE.Matrix4
  c: THREE.Color
}
export function instances(geo: THREE.BufferGeometry, mat: THREE.Material, list: Placed[], castShadow = true) {
  const mesh = new THREE.InstancedMesh(geo, mat, list.length)
  list.forEach((o, i) => {
    mesh.setMatrixAt(i, o.m)
    mesh.setColorAt(i, o.c)
  })
  mesh.castShadow = castShadow
  mesh.receiveShadow = true
  mesh.computeBoundingSphere()
  return mesh
}
