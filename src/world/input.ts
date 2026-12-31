export interface Input {
  /** Right and forward, each from -1 to 1. */
  move: { x: number; y: number }
  /** Where the joystick is being held, for drawing it. */
  stick: { x: number; y: number; dx: number; dy: number } | null
  /** Turning since the last call, in radians. */
  takeLook(): { yaw: number; pitch: number }
  /** `at` is where the tap was on the page. A key has no place. */
  onInteract(f: (at?: { x: number; y: number }) => void): void
  onToggleView(f: () => void): void
  /** Space, or a click that does not turn the view. A click then no longer opens things. */
  onShoot(f: () => void): void
  setShooting(on: boolean): void
  setEnabled(v: boolean): void
  dispose(): void
}
export const JOYSTICK = { radius: 52, deadZone: 0.1, side: 0.45 }
const LOOK_PER_PIXEL = 0.005
const TAP_PIXELS = 10
const KEYS: Record<string, [number, number]> = {
  KeyW: [0, 1], ArrowUp: [0, 1],
  KeyS: [0, -1], ArrowDown: [0, -1],
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
}

export function createInput(el: HTMLElement): Input {
  const held = new Set<string>()
  const interact: ((at?: { x: number; y: number }) => void)[] = []
  const toggle: (() => void)[] = []
  const shoot: (() => void)[] = []
  let shooting = false
  /** Space went down for a shot, and has not come up yet. */
  let spaceHeld = false
  let enabled = true
  let stick: { id: number; x: number; y: number; dx: number; dy: number; far: number } | null = null
  let look: { id: number; x: number; y: number; far: number } | null = null
  let yaw = 0
  let pitch = 0
  const stop = new AbortController()

  const input: Input = {
    move: { x: 0, y: 0 },
    stick: null,
    takeLook() {
      const turn = { yaw, pitch }
      yaw = pitch = 0
      return turn
    },
    onInteract: (f) => void interact.push(f),
    onToggleView: (f) => void toggle.push(f),
    onShoot: (f) => void shoot.push(f),
    setShooting: (v) => void (shooting = v),
    setEnabled(v) {
      enabled = v
      if (!v) release()
    },
    dispose: () => stop.abort(),
  }

  function refresh() {
    let x = 0
    let y = 0
    for (const k of held) {
      x += KEYS[k][0]
      y += KEYS[k][1]
    }
    if (stick) {
      const far = Math.hypot(stick.dx, stick.dy) / JOYSTICK.radius
      if (far > JOYSTICK.deadZone) {
        const k = Math.min(1, far) / far / JOYSTICK.radius
        x += stick.dx * k
        y -= stick.dy * k
      }
    }
    input.move = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }
    input.stick = stick && { x: stick.x, y: stick.y, dx: stick.dx, dy: stick.dy }
  }
  function release() {
    spaceHeld = false
    held.clear()
    stick = look = null
    yaw = pitch = 0
    refresh()
  }
  const call = (list: ((at?: { x: number; y: number }) => void)[], at?: { x: number; y: number }) => enabled && list.forEach((f) => f(at))

  const on = <K extends string>(target: EventTarget, type: K, f: (e: any) => void) => target.addEventListener(type, f, { signal: stop.signal })
  on(window, 'keydown', (e: KeyboardEvent) => {
    // A held key must not press the button that was used last, even once the fox is gone.
    if (e.code === 'Space' && spaceHeld) return e.preventDefault()
    if (!enabled || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return
    if (e.code in KEYS) {
      held.add(e.code)
      refresh()
    } else if (e.code === 'KeyE') call(interact)
    else if (e.code === 'KeyV') call(toggle)
    else if (e.code === 'Space' && shooting) {
      e.preventDefault()
      spaceHeld = true
      call(shoot)
    }
  })
  on(window, 'keyup', (e: KeyboardEvent) => {
    if (e.code === 'Space' && spaceHeld) {
      spaceHeld = false
      e.preventDefault()
    }
    if (held.delete(e.code)) refresh()
  })
  on(window, 'blur', release)
  on(el, 'pointerdown', (e: PointerEvent) => {
    if (!enabled || e.button > 0) return
    try {
      el.setPointerCapture?.(e.pointerId)
    } catch {
      // The finger may already be gone; its events still arrive on the page.
    }
    if (e.pointerType === 'touch' && !stick && e.clientX < el.clientWidth * JOYSTICK.side) stick = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, far: 0 }
    else if (!look) look = { id: e.pointerId, x: e.clientX, y: e.clientY, far: 0 }
    refresh()
  })
  on(el, 'pointermove', (e: PointerEvent) => {
    if (stick?.id === e.pointerId) {
      stick.dx = e.clientX - stick.x
      stick.dy = e.clientY - stick.y
      stick.far = Math.max(stick.far, Math.hypot(stick.dx, stick.dy))
      refresh()
    } else if (look?.id === e.pointerId) {
      const [dx, dy] = [e.clientX - look.x, e.clientY - look.y]
      look.far += Math.hypot(dx, dy)
      look.x = e.clientX
      look.y = e.clientY
      yaw -= dx * LOOK_PER_PIXEL
      pitch -= dy * LOOK_PER_PIXEL
    }
  })
  const lift = (e: PointerEvent, tapped: boolean) => {
    const finger = stick?.id === e.pointerId ? stick : look?.id === e.pointerId ? look : null
    if (!finger) return
    if (finger === stick) stick = null
    else look = null
    refresh()
    if (!tapped || finger.far >= TAP_PIXELS || (shooting && e.pointerType === 'touch')) return
    if (shooting) call(shoot)
    else call(interact, { x: e.clientX, y: e.clientY })
  }
  on(el, 'pointerup', (e: PointerEvent) => lift(e, true))
  on(el, 'pointercancel', (e: PointerEvent) => lift(e, false))
  return input
}
