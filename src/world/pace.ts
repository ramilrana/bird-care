const SETTLE_SECONDS = 3
const WINDOW_SECONDS = 2
const TOO_SLOW = 27
const STEP = 0.15
const SMALLEST = 0.55

/** Watches how fast pictures are drawn. Returns how sharp they should be: 1 is full, less is softer and faster. */
export function createPace() {
  let scale = 1
  let settling = SETTLE_SECONDS
  let time = 0
  let frames = 0
  return (dt: number) => {
    // The first seconds, and those after a change, are slow for other reasons.
    if (settling > 0) {
      settling -= dt
      return scale
    }
    time += dt
    frames++
    if (time < WINDOW_SECONDS) return scale
    if (frames / time < TOO_SLOW && scale > SMALLEST) {
      scale = Math.max(SMALLEST, scale - STEP)
      settling = 1
    }
    time = frames = 0
    return scale
  }
}
