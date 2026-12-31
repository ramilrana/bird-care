/** Slow on purpose: whoever steals the database has to do all this for each guess. */
const ROUNDS = 600_000
/** Browsers do this only on pages that came safely, so not over the home Wi-Fi. */
export const canProtect = () => typeof crypto !== 'undefined' && !!crypto.subtle

/** What is sent in place of a password or a rescue code. It cannot be turned back. `nickname` is the tidied one. */
export async function makeKey(nickname: string, secret: string, rounds = ROUNDS): Promise<string> {
  const text = new TextEncoder()
  // Some keyboards write é as one sign, others as two.
  const key = await crypto.subtle.importKey('raw', text.encode(secret.normalize('NFC')), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: text.encode(`bird-care:${nickname}`), iterations: rounds }, key, 256)
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('')
}
/** A rescue code is made by chance and long, so it needs no slowness. */
export const makeCodeKey = (nickname: string, code: string) => makeKey(nickname, code, 1000)
