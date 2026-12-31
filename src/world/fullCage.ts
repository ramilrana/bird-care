import type * as THREE from 'three'
import type { HomeKind } from '../sim/breeds'
import { cageNumber, homeKind } from '../sim/cages'
import type { Cage } from '../sim/types'
import type { CageLife } from './cageLife'
import { onPerch } from './cageLife'
import type { FarCages } from './farCages'
import { CAGE_SPACES } from './garden'

const placeOf = (id: string) => CAGE_SPACES[cageNumber(id) - 1]
/** Another cage has to be this much nearer, in meters, so nothing changes back and forth between two. */
const NEARER = 0.4

/** Which cage is drawn in full: that of the open window, or else the one nearest to the player. */
export function whichCage(openId: string | null, x: number, now: string, owned: string[]): string {
  if (openId && owned.includes(openId)) return openId
  const far = (id: string) => Math.abs(placeOf(id).x - x)
  const nearest = owned.reduce((best, id) => (far(id) < far(best) ? id : best), owned[0])
  return !owned.includes(now) || far(nearest) < far(now) - NEARER ? nearest : now
}

/** Moves the one full cage or aviary to where it is wanted. Its birds take time to make, so they come one for each picture. `homeOf` gives the full view of each kind, and may make it when it is first needed. */
export function createFullCage(homeOf: (kind: HomeKind) => { root: THREE.Object3D; life: Pick<CageLife, 'sync'> }, far: Pick<FarCages, 'sync'>) {
  let shown: { root: THREE.Object3D; life: Pick<CageLife, 'sync'> } | null = null
  let id = 'cage-1'
  let made = Infinity
  const sync = (cages: Cage[]) => {
    let cage = cages.find((c) => c.id === id)
    if (!cage) {
      // It was sold. The first one takes over, bird by bird, until the nearest is asked for.
      cage = cages[0]
      id = cage.id
      made = 0
    }
    const { root, life } = homeOf(homeKind(id))
    if (shown && shown.root !== root) {
      shown.root.visible = false
      // Nobody sees it now: its birds make way, and a treat ends.
      shown.life.sync({ ...cage, id: '', birds: [], eggs: [] })
    }
    shown = { root, life }
    root.visible = true
    root.position.copy(placeOf(id))
    if (made >= cage.birds.length) made = Infinity
    if (made === Infinity) life.sync(cage)
    else {
      const seen = onPerch(cage)
      const first = [...seen, ...cage.birds.filter((b) => !seen.includes(b))].slice(0, made)
      life.sync({ ...cage, birds: first })
    }
    far.sync(cages, id, made === Infinity ? cage.birds.length : made)
  }
  return {
    get id() {
      return id
    },
    sync,
    follow(next: string, cages: Cage[]) {
      if (next === id) return
      id = next
      made = 0
      sync(cages)
    },
    /** Call once for each picture. */
    step(cages: Cage[]) {
      if (made === Infinity) return
      made++
      sync(cages)
    },
  }
}
