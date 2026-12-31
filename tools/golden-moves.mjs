// Makes the eight movements of the game out of the five that came with the Golden Retriever: it puts the paws on the
// ground, keeps the seated and the eating part, and makes the trot, lying down and barking with the same bones.
import { NodeIO } from '@gltf-transform/core'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

const LEGS = {
  rearL: ['rearLegL_01', 'rearLwrL', 'rearHorselinkL', 'rearFootL', 'rearToeL'],
  rearR: ['rearLegR_01', 'rearLwrR', 'rearHorselinkR', 'rearFootR', 'rearToeR'],
  frontL: ['frontUprL', 'frontLwrL', 'frontHorselinkL', 'frontFootL', 'frontToeL'],
  frontR: ['frontUprR', 'frontLwrR', 'frontHorselinkR', 'frontFootR', 'frontToeR'],
}
/** Height of the last bone of a paw that stands on the ground. */
const TOE = 0.012
const RATE = 24
const X = new THREE.Vector3(1, 0, 0)
const Y = new THREE.Vector3(0, 1, 0)

export async function makeMoves(doc) {
  const io = new NodeIO()
  const copy = await io.readBinary(await io.writeBinary(doc))
  for (const t of copy.getRoot().listTextures()) t.dispose()
  const bytes = await io.writeBinary(copy)
  const gltf = await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength), '')
  const { scene } = gltf
  const bones = {}
  let skin
  scene.traverse((o) => {
    if (o.isBone) bones[o.name] = o
    if (o.isSkinnedMesh) skin = o
  })
  const all = Object.values(bones)
  const fresh = () => scene.updateMatrixWorld(true)
  const where = (n) => bones[n].getWorldPosition(new THREE.Vector3())
  const facing = (o) => o.getWorldQuaternion(new THREE.Quaternion())

  // --- Poses: the turn of every bone, and its place in its parent.
  const take = () => all.map((b) => [b.quaternion.clone(), b.position.clone()])
  const put = (pose) => {
    all.forEach((b, i) => (b.quaternion.copy(pose[i][0]), b.position.copy(pose[i][1])))
    fresh()
  }
  const built = take()
  /** A movement as poses, `from` and `to` in seconds. */
  const sample = (name, from = 0, to = Infinity, rate = RATE) => {
    const clip = gltf.animations.find((c) => c.name === name)
    const mixer = new THREE.AnimationMixer(scene)
    mixer.clipAction(clip).play()
    const end = Math.min(to, clip.duration)
    const n = Math.round((end - from) * rate)
    const poses = Array.from({ length: n + 1 }, (_, k) => (mixer.setTime(Math.min(from + ((end - from) * k) / n, clip.duration * 0.9999)), take()))
    mixer.stopAllAction()
    return poses
  }
  const thereAndBack = (poses) => [...poses, ...poses.slice(0, -1).reverse()]

  // --- Moving bones by hand
  const setFacing = (b, q) => {
    b.quaternion.copy(facing(b.parent).invert().multiply(q))
    b.updateMatrixWorld(true)
  }
  const turn = (name, axis, angle) => setFacing(bones[name], facing(bones[name]).premultiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)))
  /** Points a bone so that the next one lies in this direction. */
  const aim = (name, next, to) => {
    const now = where(next).sub(where(name)).normalize()
    setFacing(bones[name], facing(bones[name]).premultiply(new THREE.Quaternion().setFromUnitVectors(now, to.clone().normalize())))
  }
  /** Moves a paw to a place by bending the leg. The paw keeps its own direction. */
  const reach = (leg, target) => {
    const [a, b, c, foot] = LEGS[leg]
    const kept = facing(bones[foot])
    for (let i = 0; i < 60; i++) {
      for (const n of [c, b, a]) {
        const from = where(n)
        const now = where(foot).sub(from).normalize()
        const to = target.clone().sub(from).normalize()
        const q = new THREE.Quaternion().setFromUnitVectors(now, to)
        // The hock gives way least.
        setFacing(bones[n], facing(bones[n]).premultiply(n === c ? new THREE.Quaternion().slerp(q, 0.25) : q))
      }
      if (where(foot).distanceTo(target) < 0.0005) break
    }
    setFacing(bones[foot], kept)
  }
  const raise = (y) => {
    bones.root.position.y += y
    fresh()
  }
  /** Moves a paw so that its last bone comes to `toe`. */
  const plant = (leg, toe) => reach(leg, where(LEGS[leg][3]).add(toe).sub(where(LEGS[leg][4])))
  const toes = () => Object.fromEntries(Object.entries(LEGS).map(([leg, l]) => [leg, where(l[4])]))
  /** How much lower the body has to be for this paw to get to `toe` without stretching the leg out. */
  const tooFar = (leg, toe) => {
    const [a, b, c, foot, last] = LEGS[leg].map(where)
    const long = 0.985 * (a.distanceTo(b) + b.distanceTo(c) + c.distanceTo(foot))
    const to = foot.clone().add(toe).sub(last)
    const flat = Math.hypot(a.x - to.x, a.z - to.z)
    return flat < long ? Math.max(0, a.y - to.y - Math.sqrt(long * long - flat * flat)) : 0
  }
  const mean = (list) => list.reduce((s, v) => s + v, 0) / list.length

  /** Stands or sits: the paws stay where they are. `by` are the legs that carry it. */
  const planted = (poses, by = Object.keys(LEGS)) => {
    const seen = poses.map((p) => (put(p), toes()))
    const spot = Object.fromEntries(Object.keys(LEGS).map((leg) => [leg, new THREE.Vector3(mean(seen.map((s) => s[leg].x)), TOE, mean(seen.map((s) => s[leg].z)))]))
    const up = (k) => TOE - mean(by.map((leg) => seen[k][leg].y))
    const sink = Math.max(...poses.map((p, k) => (put(p), raise(up(k)), Math.max(...by.map((leg) => tooFar(leg, spot[leg]))))))
    return poses.map((p, k) => {
      put(p)
      raise(up(k) - sink)
      for (const leg of Object.keys(LEGS)) plant(leg, spot[leg])
      return take()
    })
  }
  /** Bends the joint `b` and swings `a` until `end` is at the target. `way` is 1 for elbows and -1 for knees. */
  const bend = (a, b, end, target, way) => {
    // The leg is not quite flat, so it takes a few rounds.
    for (let i = 0; i < 6; i++) {
      const [A, B, F] = [a, b, end].map(where)
      const [upper, lower] = [A.distanceTo(B), B.distanceTo(F)]
      const angle = (d) => Math.acos(Math.max(-1, Math.min(1, (upper * upper + lower * lower - d * d) / (2 * upper * lower))))
      turn(b, X, way * (angle(Math.min(A.distanceTo(target), 0.998 * (upper + lower))) - angle(A.distanceTo(F))))
      aim(a, end, target.clone().sub(A))
    }
  }
  const moves = {}
  moves.idle = { poses: planted(thereAndBack(sample('idle', 0, 2.95))), speed: 0 }
  {
    // Seated, its hocks went into the ground. They are lifted onto it, and the body with them, but only a little.
    const seated = planted(thereAndBack(sample('sit', 2, 3.3)), ['frontL', 'frontR'])
    const spot = (put(seated[0]), toes())
    const [UP, HOCK] = [0.014, 0.039]
    const LONG = where('chest').z - where('root').z
    moves.sit = {
      poses: seated.map((p) => {
        put(p)
        raise(UP)
        turn('root', X, Math.asin(UP / LONG))
        turn('neck1', X, -Math.asin(UP / LONG))
        for (const leg of Object.keys(LEGS)) plant(leg, spot[leg])
        for (const leg of ['rearL', 'rearR']) {
          const [a, b, hock, foot] = LEGS[leg]
          const [kept, F, H] = [facing(bones[foot]), where(foot), where(hock)]
          const long = F.distanceTo(H)
          const back = new THREE.Vector3(H.x - F.x, 0, H.z - F.z).setLength(Math.sqrt(long * long - (HOCK - F.y) ** 2))
          bend(a, b, hock, new THREE.Vector3(F.x + back.x, HOCK, F.z + back.z), -1)
          aim(hock, foot, F.sub(where(hock)))
          setFacing(bones[foot], kept)
        }
        return take()
      }),
    }
  }
  {
    // The bowl stands on a block, so it eats with its head a little higher.
    const eating = planted(thereAndBack(sample('eat', 1.4, 2.9)))
    moves.eat = {
      poses: eating.map((p) => {
        put(p)
        turn('head', X, 0.6)
        for (let i = 0; i < 12; i++) turn('neck1', X, (where('jaw').y - 0.265) * 1.5)
        return take()
      }),
    }
  }
  {
    const poses = sample('run')
    const low = Math.min(...poses.map((p) => (put(p), Math.min(...Object.values(toes()).map((t) => t.y)))))
    const made = poses.map((p) => (put(p), raise(TOE - low), take()))
    // It did not end where it began: about half a step is missing.
    const last = gltf.animations.find((c) => c.name === 'run').duration
    const step = last / (made.length - 1)
    moves.run = { poses: [...made, made[0]], times: [...made.map((_, k) => k * step), last + 0.55 * step] }
  }
  // The walk that came with the dog bounced, and buckled at the wrists. So the walk and the trot are made here, from the
  // pose it was built in: each paw follows a path, and each leg is bent the way a dog bends it.
  const smooth = (x) => x * x * (3 - 2 * x)
  /** A value that glides through `keys`, pairs of time and value over one round from 0 to 1. */
  const glide = (keys, t) => {
    const all = [...keys, [1 + keys[0][0], keys[0][1]]]
    const u = t < keys[0][0] ? t + 1 : t
    const k = all.findIndex(([at], n) => n && u <= at)
    const [[a, x], [b, y]] = [all[k - 1], all[k]]
    return x + (y - x) * smooth((u - a) / (b - a))
  }
  const wrap = (x) => x - Math.floor(x)
  let worst = 0
  let which = ''
  /** Bends elbow or knee until the paw is as far away as the target, and then swings the leg toward it. */
  const step = (leg, target, stands) => {
    const [a, b, , foot] = LEGS[leg]
    // Elbows point back and knees forward, so they open in opposite directions.
    const way = leg.startsWith('front') ? 1 : -1
    bend(a, b, foot, target, way)
    const off = where(foot).distanceTo(target)
    // In the air a leg may well be stretched out.
    if (stands && off > worst) [worst, which] = [off, `${leg}, a leg of ${LEGS[leg].slice(1, 4).reduce((s, n, i) => s + where(n).distanceTo(where(LEGS[leg][i])), 0).toFixed(3)} for ${where(a).distanceTo(target).toFixed(3)}`]
  }
  const gait = ({ seconds, lands, duty, reach: far, drop, lift, bob, yaw, nod, wag }) => {
    const steps = Math.round(seconds * 48)
    put(built)
    const home = Object.fromEntries(Object.entries(LEGS).map(([leg, l]) => [leg, { toe: where(l[4]), paw: facing(bones[l[3]]), offset: where(l[4]).sub(where(l[3])) }]))
    // It was not built quite even: left and right get the same place.
    for (const pair of [['frontL', 'frontR'], ['rearL', 'rearR']]) {
      const [l, r] = pair.map((leg) => home[leg].toe)
      const [x, z] = [(l.x - r.x) / 2, (l.z + r.z) / 2]
      l.set(x, l.y, z)
      r.set(-x, r.y, z)
    }
    const wave = (t, turns, late = 0) => Math.sin(2 * Math.PI * (turns * t - late))
    const poses = Array.from({ length: steps + 1 }, (_, k) => {
      const t = k / steps
      put(built)
      raise(-drop + bob * -Math.cos(4 * Math.PI * (t - duty / 2)))
      // The hips swing with the hind legs, the shoulders against them, and the head stays quiet.
      const swing = Math.cos(2 * Math.PI * (t - lands.rearL))
      turn('root', Y, -yaw * swing)
      turn('spine2', Y, yaw * 1.1 * swing)
      turn('spine_04', Y, yaw * 0.6 * swing)
      turn('neck1', Y, -yaw * 0.4 * swing)
      turn('neck1', X, 0.04 + nod * wave(t, 2, 0.1))
      turn('head', X, -0.02 - nod * 0.7 * wave(t, 2, 0.1))
      ;['tail2', 'tail3', 'tail4', 'tail_04'].forEach((n, i) => {
        turn(n, Y, wag * wave(t, 1, 0.12 * i))
        turn(n, X, 0.03 * wave(t, 2, 0.12 * i))
      })
      for (const [leg, [, , c, foot]] of Object.entries(LEGS)) {
        const front = leg.startsWith('front')
        const at = wrap(t - lands[leg])
        const u = Math.max(0, (at - duty) / (1 - duty))
        // On the ground it goes back as fast as the ground does. It leaves and meets the ground at that same speed.
        const slope = (-2 * far * (1 - duty)) / duty
        const z = at < duty ? far - (2 * far * at) / duty : -far * (2 * u ** 3 - 3 * u * u + 1) + slope * (u ** 3 - 2 * u * u + u) + far * (3 * u * u - 2 * u ** 3) + slope * (u ** 3 - u * u)
        const up = lift * Math.sin(Math.PI * u) ** 1.5
        const off = duty
        const fly = (part) => off + (1 - off) * part
        // The heel comes up first, the paw folds back on its way forward, and is flat again to land.
        const roll = glide(front ? [[0, 0], [off * 0.6, 0], [off, 0.55], [fly(0.4), 1.15], [fly(0.9), 0.02]] : [[0, 0], [off * 0.55, 0], [off, 0.6], [fly(0.35), 0.95], [fly(0.9), 0.02]], at)
        const fold = glide(front ? [[0, 0], [off * 0.85, 0], [fly(0.45), 1.05], [fly(0.95), 0.02]] : [[0, 0], [off * 0.5, 0.1], [off, 0.22], [fly(0.4), -0.45], [fly(0.92), 0]], at)
        if (front) turn(`clavicle${leg.at(-1)}`, X, -0.27 * (z / far))
        turn(c, X, fold)
        const lean = new THREE.Quaternion().setFromAxisAngle(X, roll)
        const { toe, paw, offset } = home[leg]
        // A paw that stands on its tip has to be higher for the tip not to go into the ground.
        const to = new THREE.Vector3(toe.x * 0.85, TOE + up + 0.042 * Math.sin(roll), toe.z + (front ? 0 : 0.03) + z)
        step(leg, to.sub(offset.clone().applyQuaternion(lean)), at < duty)
        setFacing(bones[foot], paw.clone().premultiply(lean))
      }
      return take()
    })
    return { poses, seconds, pace: (2 * far) / (duty * seconds) }
  }
  moves.walk = gait({ seconds: 0.64, lands: { rearL: 0, frontL: 0.25, rearR: 0.5, frontR: 0.75 }, duty: 0.6, reach: 0.155, drop: 0.038, lift: 0.045, bob: 0.004, yaw: 0.05, nod: 0.02, wag: 0.1 })
  moves.trot = gait({ seconds: 0.47, lands: { rearL: 0, frontR: 0.01, rearR: 0.5, frontL: 0.51 }, duty: 0.43, reach: 0.158, drop: 0.042, lift: 0.06, bob: 0.007, yaw: 0.035, nod: 0.012, wag: 0.07 })
  if (worst > 0.008) throw new Error(`A paw misses its place by ${worst.toFixed(3)} (${which}). Lower the body or shorten the step.`)
  const standing = moves.idle.poses[Math.round(2.4 * RATE)]
  {
    // Two barks, then a breath. Its mouth was made shut, so the head and chest have to show it.
    const bump = (t, from, long) => (t > from && t < from + long ? Math.sin((Math.PI * (t - from)) / long) ** 2 : 0)
    const n = Math.round(1.3 * RATE)
    const spot = (put(standing), toes())
    moves.bark = {
      poses: Array.from({ length: n + 1 }, (_, k) => {
        const t = (k / n) * 1.3
        const loud = bump(t, 0.1, 0.3) + bump(t, 0.5, 0.32)
        put(standing)
        bones.root.position.z += 0.03 * loud
        fresh()
        turn('spine_04', X, -0.11 * loud)
        turn('neck1', X, -0.05 - 0.26 * loud)
        turn('head', X, 0.1 - 0.22 * loud)
        turn('jaw_01', X, 0.42 * loud)
        turn('tail2', Y, 0.22 * Math.sin((4 * Math.PI * t) / 1.3))
        for (const leg of Object.keys(LEGS)) plant(leg, spot[leg])
        return take()
      }),
    }
  }
  {
    put(standing)
    // Down until the chest and belly touch the ground.
    const trunk = /^(root|spine|hips|chest)/
    skin.skeleton.update()
    const { position, skinIndex, skinWeight } = skin.geometry.attributes
    let low = Infinity
    for (let i = 0; i < position.count; i += 7) {
      const most = [0, 1, 2, 3].reduce((a, b) => (skinWeight.getComponent(i, b) > skinWeight.getComponent(i, a) ? b : a))
      if (trunk.test(skin.skeleton.bones[skinIndex.getComponent(i, most)].name)) low = Math.min(low, skin.localToWorld(skin.getVertexPosition(i, new THREE.Vector3())).y)
    }
    raise(0.005 - low)
    const level = (from, to, y, side, way) => {
      const a = where(from)
      const long = where(to).distanceTo(a)
      const down = Math.max(-0.97 * long, Math.min(0.97 * long, y - a.y))
      const flat = Math.sqrt(long * long - down * down)
      const across = new THREE.Vector3(side, 0, way).normalize().multiplyScalar(flat)
      aim(from, to, new THREE.Vector3(across.x, down, across.z))
    }
    for (const [s, out] of [['L', 1], ['R', -1]]) {
      level(`frontUpr${s}`, `frontLwr${s}`, 0.07, 0.12 * out, -1)
      level(`frontLwr${s}`, `frontHorselink${s}`, 0.058, 0, 1)
      level(`frontHorselink${s}`, `frontFoot${s}`, 0.045, 0, 1)
      level(`frontFoot${s}`, `frontToe${s}`, TOE, 0, 1)
      level(`rearLeg${s}_01`, `rearLwr${s}`, 0.1, 0.3 * out, 1)
      level(`rearLwr${s}`, `rearHorselink${s}`, 0.035, 0.1 * out, -1)
      level(`rearHorselink${s}`, `rearFoot${s}`, 0.03, 0.05 * out, 1)
      level(`rearFoot${s}`, `rearToe${s}`, TOE, 0, 1)
    }
    for (const [a, b, y] of [['tail2', 'tail3', 0.13], ['tail3', 'tail4', 0.085], ['tail4', 'tail_04', 0.075]]) level(a, b, y, 0.35, -1)
    const lying = take()
    const n = 4 * RATE
    moves.lie = {
      poses: Array.from({ length: n / 2 + 1 }, (_, k) => {
        const breath = Math.sin((4 * Math.PI * k) / n)
        put(lying)
        turn('neck1', X, 0.12 + 0.02 * breath)
        turn('head', Y, 0.05 * Math.sin((4 * Math.PI * k) / n + 1))
        return take()
      }),
      seconds: 4,
    }
  }

  // --- How fast the ground goes by. In the run that is how fast the paws go back while they are low.
  const running = moves.run.poses.map((p) => (put(p), toes()))
  const back = Object.keys(LEGS).flatMap((leg) => {
    const level = [...running.map((t) => t[leg].y)].sort((a, b) => a - b)[Math.floor(running.length / 3)]
    return running.slice(1).flatMap((t, k) => (t[leg].y <= level + 0.02 && t[leg].z < running[k][leg].z ? [(running[k][leg].z - t[leg].z) / (moves.run.times[k + 1] - moves.run.times[k])] : []))
  })
  back.sort((a, b) => a - b)
  const paces = { walk: moves.walk.pace, trot: moves.trot.pace, run: back[back.length >> 1] }

  // --- Back into the file
  const root = doc.getRoot()
  const buffer = root.listBuffers()[0]
  for (const a of root.listAnimations()) {
    for (const x of [...a.listChannels(), ...a.listSamplers()]) x.dispose()
    a.dispose()
  }
  const nodes = new Map(root.listNodes().map((n) => [THREE.PropertyBinding.sanitizeNodeName(n.getName()), n]))
  const accessor = (type, list) => doc.createAccessor().setType(type).setArray(new Float32Array(list)).setBuffer(buffer)
  for (const [name, { poses, seconds, times: given }] of Object.entries(moves)) {
    const long = seconds ?? (poses.length - 1) / RATE
    const times = accessor('SCALAR', given ?? poses.map((_, k) => (long * k) / (poses.length - 1)))
    const made = doc.createAnimation(name)
    all.forEach((b, i) => {
      for (const [path, type, part] of [['rotation', 'VEC4', 0], ['translation', 'VEC3', 1]]) {
        // Most bones only turn, and stay where they are in their parent.
        if (path === 'translation' && poses.every((p) => p[i][1].distanceTo(built[i][1]) < 0.0003)) continue
        const s = doc.createAnimationSampler().setInput(times).setOutput(accessor(type, poses.flatMap((p) => p[i][part].toArray())))
        made.addSampler(s).addChannel(doc.createAnimationChannel().setTargetNode(nodes.get(b.name)).setTargetPath(path).setSampler(s))
      }
    })
  }
  return paces
}
