/** Seconds between redraws. Redrawing is slow on a phone, and almost everything that casts a shadow stands still. */
const USUAL = 0.12
const CALM = 0.5

/** Says when to redraw the shadows. `x` is where they are along the garden; `calm` is for the close-up of the birds. */
export function createShadowClock() {
  let age = Infinity
  let lastX = 0
  let wasCalm = false
  return (dt: number, x: number, calm: boolean): boolean => {
    age += dt
    if (age <= (calm ? CALM : USUAL) && x === lastX && calm === wasCalm) return false
    age = 0
    lastX = x
    wasCalm = calm
    return true
  }
}
