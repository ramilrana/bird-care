/** Explains in plain words why the game could not open. */
export function loadProblem(e: unknown, online: boolean): string {
  const text = e instanceof Error ? e.message : String(e)
  if (/webgl/i.test(text)) return 'This browser cannot show 3D. Try updating it, or use Chrome, Edge or Safari.'
  if (!online || /fetch|network|load failed/i.test(text)) return 'Check your connection, then try again.'
  return 'Something went wrong while opening it. Your saved game is safe. Try again.'
}
