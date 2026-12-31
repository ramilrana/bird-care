const pick = <T>(list: readonly T[]): T => {
  // Numbers that would make some words likelier than others are thrown away.
  const most = Math.floor(2 ** 32 / list.length) * list.length
  for (;;) {
    const [n] = crypto.getRandomValues(new Uint32Array(1))
    if (n < most) return list[n % list.length]
  }
}
const FIRST = ['Blue', 'Red', 'Green', 'Pink', 'Gold', 'Sunny', 'Happy', 'Lucky', 'Fluffy', 'Quick', 'Merry', 'Brave', 'Tiny', 'Jolly', 'Silver', 'Purple', 'Cozy', 'Misty', 'Snowy', 'Minty'] as const
const THEN = ['Parrot', 'Robin', 'Finch', 'Dove', 'Swan', 'Duck', 'Wren', 'Owl', 'Conure', 'Macaw', 'Budgie', 'Puffin', 'Heron', 'Lark', 'Toucan', 'Kiwi', 'Magpie', 'Gull', 'Crane', 'Stork'] as const
const WORDS =
  'sunny kite feather river apple cloud button garden rocket pebble lemon candle bridge basket violin window ladder pillow magnet pocket ribbon saddle teapot tunnel wagon zebra anchor banana camera dragon engine forest guitar hammer island jacket kettle lantern marble needle orange pencil quilt rabbit sailor ticket umbrella velvet walnut yogurt acorn bubble carrot dolphin eagle falcon ginger helmet igloo jungle koala lizard mango noodle'.split(' ')
const DIGITS = '23456789'.split('')
const SIGNS = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'.split('')

export const makeNickname = () => `${pick(FIRST)}${pick(THEN)}${pick(DIGITS)}${pick(DIGITS)}`
export const makePassword = () => `${pick(WORDS)}-${pick(WORDS)}-${pick(WORDS)}-${pick(WORDS)}-${pick(DIGITS)}${pick(DIGITS)}`
/** Four times four letters and digits, without those that look alike. */
export const makeCode = () => [0, 1, 2, 3].map(() => [0, 1, 2, 3].map(() => pick(SIGNS)).join('')).join('-')
/** The number of a new account. */
export const makeUid = () => [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('')
/** A typed rescue code as it was given, or null when it cannot be one. */
export function tidyCode(text: string): string | null {
  const signs = text.toUpperCase().replace(/[^0-9A-Z]/g, '')
  return signs.length === 16 && [...signs].every((c) => SIGNS.includes(c)) ? signs.match(/.{4}/g)!.join('-') : null
}

export const tidyNickname = (text: string) => text.trim().toLowerCase()
/** What is wrong with a nickname, or nothing. `playerName` is the name typed in the game, which may be the real one. */
export function nicknameProblem(text: string, playerName: string): string {
  const nick = text.trim()
  if (!/^[a-z0-9]*$/i.test(nick)) return 'Use only letters A to Z and digits, without spaces.'
  if (nick.length < 3) return 'It needs 3 letters or more.'
  if (nick.length > 16) return 'It can have 16 letters at the most.'
  if (/\d{7}/.test(nick)) return 'That looks like a phone number. Make up a name instead.'
  // Each part of the name, as Maria is in Maria Santos.
  const small = nick.toLowerCase()
  const plain = playerName.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
  if ([...plain.split(/[^a-z0-9]+/), plain.replace(/[^a-z0-9]/g, '')].some((part) => part.length > 2 && small.includes(part))) return 'That looks like your real name. Make up another one.'
  return ''
}
const COMMON =
  'password passw0rd iloveyou ilovegod loveme qwerty asdfgh zxcvbn 1q2w3e q1w2e3 abc123 abcdef letmein welcome sunshine princess football basketball volleyball superman spiderman batman minecraft roblox pokemon fortnite mobilelegends axie butterfly dragon monkey birdcare jollibee pilipinas philippines manila cebu mahalkita mahal123 mahalko tagalog pinoy pinay bulaklak paruparo secret computer internet google facebook tiktok youtube 12345 54321 11111 00000 147258 123123'.split(' ')
export function passwordProblem(password: string, nickname: string): string {
  if ([...password].length < 10) return 'It needs 10 letters or more, such as three words.'
  if (password.length > 100) return 'That is too long.'
  if (new Set(password.toLowerCase()).size < 5) return 'Use more different letters.'
  const small = password.toLowerCase()
  if (nickname && small.includes(tidyNickname(nickname))) return 'Do not use your nickname in it.'
  // A common word is no harm in a long password.
  if (small.length < 16 && COMMON.some((c) => small.replace(/[^\p{L}\d]/gu, '').includes(c))) return 'Too easy to guess. Try three words, like kite-lemon-river.'
  const words = new Set(small.split(/[^\p{L}]+/u).filter((w) => w.length > 2))
  // Or one that a password keeper made up.
  const mixed = [/[a-z]/, /[A-Z]/, /\d/].every((x) => x.test(password)) && new Set(password).size >= 10 && !/[a-z]{5}/i.test(password)
  return words.size > 1 || mixed ? '' : 'One word is easy to guess. Try three words, like kite-lemon-river.'
}
