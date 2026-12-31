import * as THREE from 'three'
import type { Box2, Walker } from './movement'

export type View = 'first' | 'third'
export interface Shot {
  from: THREE.Vector3
  target: THREE.Vector3
  fov?: number
  /** Slides the picture without turning the camera, as a part of half the screen: right and up are positive. */
  shift?: [number, number]
}
export function shiftLens(camera: THREE.PerspectiveCamera, [x, y]: [number, number]) {
  camera.projectionMatrix.elements[8] -= x
  camera.projectionMatrix.elements[9] -= y
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert()
}
export interface CameraRig {
  view: View
  /** The way the player looks; 0 is toward -z. */
  yaw: number
  /** From behind, looks past the player instead of at their back. */
  aiming: boolean
  toggle(): void
  /** Glides to a fixed shot, or back to the player with null. */
  focus(shot: Shot | null): void
  update(w: Walker, look: { yaw: number; pitch: number }, solids: Box2[], dt: number): void
}

export const MAX_PITCH = Math.PI / 3
const EYES = 1.32
const SHOULDER = 1.28
const BEHIND = 2.4
/** How far the view moves aside for aiming. */
const ASIDE = 0.55
const GLIDE_SECONDS = 0.5
const GAP = 0.15
const FOV = 50

const blocked = (p: THREE.Vector3, solids: Box2[]) => solids.some((b) => p.x > b.minX - GAP && p.x < b.maxX + GAP && p.z > b.minZ - GAP && p.z < b.maxZ + GAP)

export function createCameraRig(camera: THREE.PerspectiveCamera): CameraRig {
  let pitch = -0.2
  let shot: Shot | null = null
  let glide = 1
  let aside = 0
  let side = 1
  let startFov = FOV
  let shift: [number, number] = [0, 0]
  let startShift = shift
  const startPos = new THREE.Vector3()
  const startAim = new THREE.Vector3()
  const aim = new THREE.Vector3(0, 1, 0)
  const wantPos = new THREE.Vector3()
  const wantAim = new THREE.Vector3()
  const begin = () => {
    startPos.copy(camera.position)
    startAim.copy(aim)
    startFov = camera.fov
    startShift = shift
    glide = 0
  }
  const rig: CameraRig = {
    view: 'third',
    yaw: 0,
    aiming: false,
    toggle() {
      rig.view = rig.view === 'third' ? 'first' : 'third'
      pitch = rig.view === 'third' ? -0.2 : -0.05
    },
    focus(next) {
      shot = next
      begin()
    },
    update(w, look, solids, dt) {
      if (!shot) {
        rig.yaw += look.yaw
        pitch = THREE.MathUtils.clamp(pitch + look.pitch, -MAX_PITCH, MAX_PITCH)
      }
      const beside = (far: number) => new THREE.Vector3(w.x + Math.cos(rig.yaw) * far, SHOULDER, w.z - Math.sin(rig.yaw) * far)
      /** How far the view can move to one side before something is in the way. */
      const room = (way: number) => {
        let far = 0
        while (far < ASIDE && !blocked(beside(way * (far + 0.05)), solids)) far += 0.05
        return Math.min(ASIDE, far)
      }
      // It stays on its side until there is hardly room, so it does not swing back and forth.
      if (rig.aiming && room(side) < 0.3 && room(-side) > 0.4) side = -side
      aside += ((rig.aiming ? side * room(side) : 0) - aside) * Math.min(1, dt * 6)
      const most = aside ? room(Math.sign(aside)) : 0
      aside = Math.max(-most, Math.min(most, aside))
      const ahead = new THREE.Vector3(-Math.sin(rig.yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(rig.yaw) * Math.cos(pitch))
      if (shot) {
        wantPos.copy(shot.from)
        wantAim.copy(shot.target)
      } else if (rig.view === 'first') {
        wantPos.set(w.x, EYES, w.z)
        wantAim.copy(wantPos).add(ahead)
      } else {
        const pivot = beside(aside)
        wantPos.copy(pivot)
        // Move back from the player until something is in the way.
        for (let d = 0.1; d <= BEHIND; d += 0.1) {
          const p = pivot.clone().addScaledVector(ahead, -d)
          if (blocked(p, solids) || p.y < 0.25) break
          wantPos.copy(p)
        }
        wantAim.copy(pivot).addScaledVector(ahead, 1)
      }
      const wantFov = shot?.fov ?? FOV
      const wantShift = shot?.shift ?? [0, 0]
      if (glide < 1) {
        glide = Math.min(1, glide + dt / GLIDE_SECONDS)
        const k = THREE.MathUtils.smoothstep(glide, 0, 1)
        camera.position.lerpVectors(startPos, wantPos, k)
        aim.lerpVectors(startAim, wantAim, k)
        camera.fov = THREE.MathUtils.lerp(startFov, wantFov, k)
        shift = [THREE.MathUtils.lerp(startShift[0], wantShift[0], k), THREE.MathUtils.lerp(startShift[1], wantShift[1], k)]
      } else {
        camera.position.copy(wantPos)
        aim.copy(wantAim)
        camera.fov = wantFov
        shift = [wantShift[0], wantShift[1]]
      }
      camera.lookAt(aim)
      camera.updateProjectionMatrix()
      if (shift[0] || shift[1]) shiftLens(camera, shift)
    },
  }
  return rig
}
