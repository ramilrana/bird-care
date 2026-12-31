import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { unpack } from './packed'
import type { Quality } from './quality'

export type FoxMove = 'idle' | 'walk' | 'run' | 'sit' | 'paw' | 'jump' | 'somersault'
export type DogMove = 'idle' | 'walk' | 'trot' | 'run' | 'sit' | 'lie' | 'bark' | 'eat'
export interface PlayOptions {
  /** Plays through and then goes back to the movement before it. */
  once?: boolean
  /** Meters per second over the ground, so the feet do not slide. */
  speed?: number
}
export interface AnimalView<M extends string> {
  root: THREE.Group
  /** What it is doing now. */
  readonly move: M
  play(move: M, options?: PlayOptions): void
  update(dt: number): void
  setVisible(v: boolean): void
}
const GLIDE_SECONDS = 0.2

export function createAnimal<M extends string>(gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }, q: Quality): AnimalView<M> {
  const root = new THREE.Group()
  root.add(gltf.scene)
  gltf.scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    o.castShadow = o.receiveShadow = true
    const m = o.material as THREE.MeshStandardMaterial
    if (m.map) m.map.anisotropy = q === 'low' ? 1 : 4
  })
  // One roomy ball around every pose, so it is skipped only when all of it is out of view.
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(gltf.scene)
  const ball = new THREE.Sphere(new THREE.Vector3(0, (box.max.y - box.min.y) / 2, 0), Math.max(0.6, box.getSize(new THREE.Vector3()).length() * 0.8))
  gltf.scene.traverse((o) => {
    if (o instanceof THREE.SkinnedMesh) o.boundingSphere = ball.clone().applyMatrix4(o.matrixWorld.clone().invert())
  })
  const speeds: Record<string, number> = gltf.scene.userData.speeds ?? {}
  const mixer = new THREE.AnimationMixer(gltf.scene)
  const actions = new Map(gltf.animations.map((c) => [c.name, mixer.clipAction(c)]))
  let now: { move: M; options: PlayOptions } = { move: 'idle' as M, options: {} }
  let before = now
  let left = 0

  const begin = (next: typeof now) => {
    const action = actions.get(next.move)
    if (!action) throw new Error(`This animal has no "${next.move}" movement.`)
    const { speed, once } = next.options
    action.setEffectiveTimeScale(speed && speeds[next.move] ? speed / speeds[next.move] : 1)
    if (next.move !== now.move || once) {
      actions.get(now.move)!.fadeOut(GLIDE_SECONDS)
      action.reset().fadeIn(GLIDE_SECONDS).play()
    }
    left = once ? action.getClip().duration - GLIDE_SECONDS : 0
    now = next
  }
  actions.get('idle')!.play()
  return {
    root,
    get move() {
      return now.move
    },
    play(move, options = {}) {
      const next = { move, options }
      if (options.once) {
        if (!now.options.once) before = now
      } else {
        before = next
        // It finishes what it is doing first.
        if (now.options.once) return
      }
      begin(next)
    },
    update(dt) {
      if (now.options.once && (left -= dt) <= 0) begin(before)
      mixer.update(dt)
    },
    setVisible(v) {
      root.visible = v
    },
  }
}

/** Smaller pictures for slow phones. */
async function shrinkPictures(scene: THREE.Object3D, most: number) {
  const pictures = new Set<THREE.Texture>()
  scene.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const m = o.material as THREE.MeshStandardMaterial
    for (const t of [m.map, m.normalMap]) if (t) pictures.add(t)
  })
  for (const t of pictures) {
    const image = t.image as ImageBitmap
    if (!(image.width > most)) continue
    try {
      t.image = await createImageBitmap(image, { resizeWidth: most, resizeHeight: Math.round((image.height * most) / image.width), resizeQuality: 'high' })
      image.close?.()
    } catch {
      // An old browser that cannot do this shows the larger one.
    }
  }
}
async function fetchAnimal(which: 'fox' | 'dog', q: Quality) {
  const answer = await fetch(`models/${which}.bcp`)
  if (!answer.ok) throw new Error(`models/${which}.bcp did not load.`)
  const gltf = await new GLTFLoader().parseAsync(unpack(await answer.arrayBuffer()), '')
  if (q === 'low') await shrinkPictures(gltf.scene, 512)
  return gltf
}
export async function loadFox(q: Quality): Promise<AnimalView<FoxMove>> {
  return createAnimal<FoxMove>(await fetchAnimal('fox', q), q)
}
/** Fetches the model once. Each call of what it gives makes a dog that shares its shape and pictures with the others. */
export async function loadDogs(q: Quality): Promise<() => AnimalView<DogMove>> {
  const { scene, animations } = await fetchAnimal('dog', q)
  return () => createAnimal<DogMove>({ scene: clone(scene) as THREE.Group, animations }, q)
}
