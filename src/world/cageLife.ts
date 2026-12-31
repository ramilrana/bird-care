import * as THREE from 'three'
import { CONFIG } from '../sim/config'
import { isSick } from '../sim/health'
import type { Bird, Cage, ItemId } from '../sim/types'
import type { BirdMood } from './bird/animate'
import { BIRD_LOOKS } from './bird/looks'
import { chickStage, createChick, type ChickStage } from './bird/chick'
import { createBird, type BirdView } from './bird/model'
import type { CageView, Seat } from './cage'
import { loft } from './loft'
import { disposeTree, instances, makeRandom, standard, type Placed } from './materials'
import { restingShade } from './nest'
import type { Quality } from './quality'

export type Place = 'perch' | 'feeder' | 'bottle' | 'nest' | 'toy'
export interface Activity {
  mood: BirdMood
  place: Place
  seconds: number
  /** Which one, when it plays. */
  toy?: ItemId
}

/** How many feeders or bottles have something in them. The first fills up before the second. */
const filled = (portions: number) => Math.ceil(portions / CONFIG.cage.capacity)
type Busy = Record<'feeder' | 'bottle', number>
/** What a bird does at each toy. */
const PLAY: Partial<Record<ItemId, BirdMood>> = { swing: 'idle', hoop: 'idle', ladder: 'hop', shelf: 'hop', forage: 'eat', bath: 'drink' }
const PLAYS = 0.22
/** What a bird does next. `busy` counts the other birds at the feeders and bottles, and `toys` are those with nobody at them. */
export function nextActivity(bird: Bird, cage: Cage, busy: Busy, random: () => number, toys: ItemId[] = []): Activity {
  const eat: Activity = { mood: 'eat', place: 'feeder', seconds: 5 + random() * 4 }
  const drink: Activity = { mood: 'drink', place: 'bottle', seconds: 4 + random() * 3 }
  const canEat = cage.feeder > 0 && busy.feeder < filled(cage.feeder)
  const canDrink = cage.bottle > 0 && busy.bottle < filled(cage.bottle)
  if (canEat && bird.hunger < 60) return eat
  if (canDrink && bird.thirst < 60) return drink
  if (bird.sex === 'female' && bird.place === 'parent' && !isSick(bird) && cage.eggs.length && random() < 0.7) return { mood: 'idle', place: 'nest', seconds: 9 + random() * 9 }
  const well = bird.health > 50 && !isSick(bird) && Math.min(bird.hunger, bird.thirst) >= 40
  if (toys.length && well && random() < PLAYS) {
    const toy = toys[Math.floor(random() * toys.length)]
    return { mood: PLAY[toy] ?? 'idle', place: 'toy', toy, seconds: 6 + random() * 8 }
  }
  const roll = random()
  if (canEat && roll < 0.14) return eat
  if (canDrink && roll > 0.9) return drink
  const seconds = 5 + random() * 8
  if (bird.health <= 50 || isSick(bird)) return { mood: 'sick', place: 'perch', seconds }
  const mood: BirdMood = roll < 0.24 ? 'sleep' : roll < 0.34 ? 'hop' : 'idle'
  return { mood, place: 'perch', seconds: mood === 'hop' ? 2.5 + random() * 2 : seconds }
}

export const TREAT_SECONDS = 10
const PARTY_ENDS = 6

/** A sprig of millet to hold out to the birds. */
function millet() {
  const { next, range } = makeRandom(31)
  const g = new THREE.Group()
  g.add(loft([[0, -0.11, 0, 0.0013, 0.0013], [0, -0.03, 0, 0.0012, 0.0012], [0, 0.05, 0.004, 0.0008, 0.0008]], standard('#b59a55', 0.9), 10, 8))
  const seeds: Placed[] = []
  for (let i = 0; i < 260; i++) {
    const t = next()
    const a = next() * 6.283
    const r = 0.0095 * Math.sin(Math.PI * (0.12 + 0.84 * t)) * range(0.7, 1)
    seeds.push({
      m: new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, -0.03 + 0.085 * t, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3().setScalar(range(0.0014, 0.0022))),
      c: new THREE.Color('#d9b257').lerp(new THREE.Color('#f0d68c'), next()),
    })
  }
  g.add(instances(new THREE.SphereGeometry(1, 6, 5), standard('#fff', 0.7), seeds))
  g.rotation.z = Math.PI / 2.4
  return g
}

/** How many birds sit on the perch: the grown ones, and feathered young when there are eggs in the nest. */
const isOut = (b: Bird, c: Cage) => !b.grown && c.eggs.length > 0 && chickStage(b.ageDays) === 'fledgling'
export const onPerch = (c: Cage) => [...c.birds.filter((b) => b.grown), ...c.birds.filter((b) => isOut(b, c))]
export const perched = (c: Cage) => onPerch(c).length
/** Closer than this, birds show their feathers. */
const NEAR: Record<Quality, number> = { low: 1.6, medium: 2.4, high: 4 }

export interface CageLife {
  /** Matches the birds shown to the birds in the cage. */
  sync(cage: Cage): void
  /** Keeps the birds on their perch, for the close-up. */
  setAttention(v: boolean): void
  /** Opens the nest box. The mother steps out, so the eggs and chicks can be seen. */
  setNestOpen(open: boolean): void
  giveTreat(): void
  /** How far the viewer is from the birds, in meters. */
  setDistance(metres: number): void
  update(dt: number): void
  /** Just over the head of a grown bird, in the world. Null when it cannot be seen. */
  headOf(birdId: string, out: THREE.Vector3): THREE.Vector3 | null
  /** The middle of a bird on the perch, also of a young one that had to leave the nest. */
  bodyOf(birdId: string, out: THREE.Vector3): THREE.Vector3 | null
}

interface Grown {
  view: BirdView
  home: Seat
  activity: Activity
  left: number
  sick: boolean
  /** Which of the feeders or bottles it is at. */
  slot: number
  /** Seconds since the current activity began. */
  since: number
}
interface Young {
  view: BirdView
  stage: ChickStage
  spot: Seat
  shade: THREE.Mesh | null
  /** On the perch, because the nest box has new eggs in it. */
  out: boolean
}
/** A bird takes this long to reach the hole and slip inside. */
const ENTER_SECONDS = 0.6

export function createCageLife(view: CageView, q: Quality): CageLife {
  const { next } = makeRandom(77)
  const homes = view.perchSeats
  const birds = new Map<string, Grown>()
  const chicks = new Map<string, Young>()
  const spots: Record<Place, (b: Grown) => Seat> = { perch: (b) => b.home, feeder: (b) => view.feederSpots[b.slot], bottle: (b) => view.bottleSpots[b.slot], nest: () => view.nestDoor, toy: (b) => view.toySpots[b.activity.toy!] ?? b.home }
  const sprig = millet()
  sprig.name = 'sprig'
  // It is held out to the birds from in front of them, along the perch.
  const { yaw } = homes[0]
  const forward = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
  const along = new THREE.Vector3(-Math.cos(yaw), 0, Math.sin(yaw))
  sprig.rotation.y = yaw - Math.PI / 2
  sprig.visible = false
  view.root.add(sprig)
  let cage: Cage | null = null
  let attention = false
  let nestOpen = false
  let treat = 0
  let far = false

  const begin = (b: Grown, a: Activity) => {
    b.activity = a
    b.left = a.seconds
    b.since = 0
    b.view.root.visible = true
    b.slot = [...birds.values()].some((o) => o !== b && o.activity.place === a.place && o.slot === 0) ? 1 : 0
    b.view.moveTo(spots[a.place](b))
    b.view.setMood(a.mood)
    b.view.root.userData.mood = a.mood
  }
  const toPerch = () => {
    for (const b of birds.values()) if (b.activity.place !== 'perch') begin(b, { mood: 'idle', place: 'perch', seconds: 3 })
  }
  const remove = (root: THREE.Object3D) => {
    root.removeFromParent()
    disposeTree(root)
  }
  const lookOf = (bird: Bird) => (Object.hasOwn(BIRD_LOOKS, bird.look) ? BIRD_LOOKS[bird.look] : BIRD_LOOKS['lovebird-green'])
  /** Keeps a bird's own feather pattern when its model is made again. */
  const seedOf = (bird: Bird) => Number(bird.id.replace(/\D/g, '')) || 1

  const syncChicks = (list: Bird[]) => {
    for (const [id, c] of chicks) {
      const bird = list.find((b) => b.id === id)
      if (bird && chickStage(bird.ageDays) === c.stage) continue
      remove(c.view.root)
      if (c.shade) remove(c.shade)
      chicks.delete(id)
    }
    for (const bird of list) {
      if (chicks.has(bird.id)) continue
      const spot = view.nest.chickSpots.find((p) => ![...chicks.values()].some((c) => c.spot === p)) ?? view.nest.chickSpots[0]
      const stage = chickStage(bird.ageDays)
      const inNest = 1 / view.nestPlace.scale
      const made: Young = { view: createChick(lookOf(bird), stage, q, seedOf(bird)), stage, spot, shade: stage === 'hatchling' ? restingShade(spot.position, 0.015, 0.026, spot.yaw) : null, out: false }
      made.view.root.name = `bird:${bird.id}`
      made.view.moveTo(spot)
      made.view.setFar(far)
      // The box may be drawn larger than it was made, but its chicks have their own size.
      made.view.root.scale.setScalar(inNest)
      view.nest.contents.add(made.view.root)
      if (made.shade) view.nest.contents.add(made.shade)
      chicks.set(bird.id, made)
    }
  }
  /** A place on a grown bird, as a part of its height. */
  const placeOn = (part: number) => (birdId: string, out: THREE.Vector3) => {
    const b = birds.get(birdId)
    if (!b?.view.root.visible) return null
    b.view.root.getWorldPosition(out)
    out.y += b.view.height * part
    return out
  }
  const middle = placeOn(0.45)
  return {
    headOf: placeOn(1.05),
    bodyOf(birdId, out) {
      const chick = chicks.get(birdId)
      if (!chick) return middle(birdId, out)
      if (!chick.out) return null
      chick.view.root.getWorldPosition(out)
      out.y += chick.view.height * chick.view.root.scale.y * 0.45
      return out
    },
    sync(c) {
      // A treat is for the birds it was given to.
      if (cage && cage.id !== c.id) {
        treat = 0
        sprig.visible = false
      }
      cage = c
      view.setItems(c.items)
      // Nobody stays at a toy that was sold.
      for (const b of birds.values()) if (b.activity.toy && !c.items.includes(b.activity.toy)) begin(b, { mood: 'idle', place: 'perch', seconds: 3 })
      view.setLevels(c.feeder / CONFIG.cage.capacity, c.bottle / CONFIG.cage.capacity, c.droppings)
      view.nest.setEggs(c.eggs.map((e) => e.progress))
      syncChicks(c.birds.filter((b) => !b.grown))
      const grown = c.birds.filter((b) => b.grown)
      c.birds
        .filter((b) => isOut(b, c))
        .forEach((b, i) => {
          const chick = chicks.get(b.id)!
          if (!chick.out) view.root.add(chick.view.root)
          chick.view.root.scale.setScalar(1)
          chick.out = true
          chick.view.moveTo(homes[Math.min(grown.length + i, homes.length - 1)])
        })
      for (const chick of chicks.values()) {
        if (!chick.out || (c.eggs.length && chick.stage === 'fledgling')) continue
        chick.out = false
        view.nest.contents.add(chick.view.root)
        chick.view.root.scale.setScalar(1 / view.nestPlace.scale)
        chick.view.root.position.copy(chick.spot.position)
        chick.view.moveTo(chick.spot)
      }
      for (const [id, b] of birds)
        if (!grown.some((x) => x.id === id)) {
          remove(b.view.root)
          birds.delete(id)
        }
      grown.forEach((bird, i) => {
        if (birds.has(bird.id)) return
        const home = homes.find((h) => ![...birds.values()].some((b) => b.home === h)) ?? homes[i % homes.length]
        const made: Grown = { view: createBird(lookOf(bird), q, seedOf(bird)), home, activity: { mood: 'idle', place: 'perch', seconds: 0 }, left: isSick(bird) ? 0 : 2 + i * 3, sick: isSick(bird), slot: 0, since: 0 }
        made.view.root.name = `bird:${bird.id}`
        made.view.moveTo(home)
        made.view.setFar(far)
        view.root.add(made.view.root)
        birds.set(bird.id, made)
      })
      // A bird that falls sick, or is cured, shows it at once, unless it is busy eating or drinking.
      for (const bird of grown) {
        const b = birds.get(bird.id)!
        if (b.sick === isSick(bird)) continue
        b.sick = isSick(bird)
        if (b.activity.place !== 'feeder' && b.activity.place !== 'bottle') b.left = 0
      }
      // The birds sit together where the close-up and the treat are, so a gap is filled, parents first.
      const together = Math.min(grown.length, homes.length)
      for (const seat of homes.slice(0, together)) {
        if ([...birds.values()].some((b) => b.home === seat)) continue
        const waiting = [...grown].sort((a, b) => Number(b.place === 'parent') - Number(a.place === 'parent')).map((b) => birds.get(b.id)!).find((b) => homes.indexOf(b.home) >= together)
        if (!waiting) continue
        waiting.home = seat
        if (waiting.activity.place === 'perch') waiting.view.moveTo(seat)
      }
    },
    setAttention(v) {
      attention = v
      if (v) toPerch()
    },
    setNestOpen(v) {
      nestOpen = v
      view.nest.setOpen(v)
      if (v) toPerch()
    },
    giveTreat() {
      treat = TREAT_SECONDS
      for (const b of birds.values()) begin(b, { mood: 'treat', place: 'perch', seconds: TREAT_SECONDS })
    },
    setDistance(m) {
      // A little slack, so nothing flickers at the border.
      const next = m > NEAR[q] + (far ? -0.1 : 0.1)
      if (next === far) return
      far = next
      for (const b of [...birds.values(), ...chicks.values()]) b.view.setFar(far)
    },
    update(dt) {
      if (treat > 0) {
        const before = treat
        treat = Math.max(0, treat - dt)
        const elapsed = TREAT_SECONDS - treat
        if (before > TREAT_SECONDS - PARTY_ENDS && treat <= TREAT_SECONDS - PARTY_ENDS) for (const b of birds.values()) b.view.setMood('eat')
        // The sprig swings from bird to bird, then comes in to be nibbled.
        const { size } = view
        const used = homes.slice(0, Math.max(2, Math.min(6, birds.size))).map((s) => s.position.dot(along))
        const [first, last] = [Math.min(...used), Math.max(...used)]
        const aside = birds.size > 1 ? ((last - first) / 2 + 0.015) * Math.sin(elapsed * 1.6) : 0
        const mid = homes[0].position.clone().lerp(homes[1].position, 0.5)
        mid.addScaledVector(along, (first + last) / 2 - mid.dot(along))
        const near = THREE.MathUtils.smoothstep(elapsed, PARTY_ENDS - 1, PARTY_ENDS)
        sprig.position.copy(mid).addScaledVector(forward, size * THREE.MathUtils.lerp(0.12, 0.075, near)).addScaledVector(along, aside * (1 - near * 0.4))
        sprig.position.y += size * THREE.MathUtils.lerp(0.058 + 0.01 * Math.sin(elapsed * 5), 0.062, near)
        sprig.scale.setScalar(size * THREE.MathUtils.smoothstep(elapsed, 0, 0.4) * THREE.MathUtils.smoothstep(treat, 0, 0.5) || 0.001)
        sprig.visible = treat > 0
      }
      view.nest.update(dt)
      for (const c of chicks.values()) if (c.out || view.nest.contents.visible) c.view.update(dt)
      for (const [id, b] of birds) {
        b.since += dt
        // Inside the closed box nobody can see her.
        b.view.root.visible = !(b.activity.place === 'nest' && b.since > ENTER_SECONDS)
        if (b.view.root.visible) b.view.update(dt)
        b.left -= dt
        if (b.left > 0 || !cage || treat > 0) continue
        const bird = cage.birds.find((x) => x.id === id)
        if (!bird) continue
        const at = (place: Place) => (attention ? Infinity : [...birds.values()].filter((o) => o !== b && o.activity.place === place).length)
        const busy = { feeder: at('feeder'), bottle: at('bottle') }
        const playing = [...birds.values()].flatMap((o) => (o !== b && o.activity.toy ? [o.activity.toy] : []))
        const toys = attention || nestOpen ? [] : cage.items.filter((id) => view.toySpots[id] && !playing.includes(id))
        const wanted = nextActivity(bird, cage, busy, next, toys)
        begin(b, wanted.place === 'nest' && (nestOpen || attention) ? { mood: 'idle', place: 'perch', seconds: 4 } : wanted)
      }
    },
  }
}
