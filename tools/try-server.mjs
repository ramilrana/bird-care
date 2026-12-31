// Tries an account server from outside: node tools/try-server.mjs https://SERVER https://PAGE
// It makes an account of its own and deletes it again. Use it on the trial server; on the real one only right after setting it up.
import { randomBytes } from 'node:crypto'

const [url, page] = process.argv.slice(2)
if (!url || !page) throw new Error('Give the address of the server, and that of the page')
const key = () => randomBytes(32).toString('hex')
const nick = `try${randomBytes(4).toString('hex').replace(/\d/g, (d) => 'abcdefghij'[d])}`
const state = (coins) => JSON.stringify({ version: 10, playerName: '', coins })
const send = (name, body, phone, origin = page) => fetch(`${url}/v1/${name}`, { method: 'POST', body: JSON.stringify(body), headers: { 'content-type': 'application/json', ...(origin ? { origin } : {}), ...(phone ? { authorization: `Bearer ${phone}` } : {}) } })
const call = async (...x) => (await send(...x)).json()
let failed = false
const check = (what, good, seen) => {
  console.log(`${good ? 'good ' : 'WRONG'} ${what}${good ? '' : `: ${JSON.stringify(seen)}`}`)
  if (!good) failed = true
}
const [pass, code] = [key(), key()]
const here = await call('here', {})
check('accounts can be made from this country', here.ok === true, here)
const stranger = await send('load', {}, null, 'https://evil.example')
check('another website gets nothing', stranger.status === 403 && !stranger.headers.get('access-control-allow-origin'), stranger.status)
const ask = await fetch(`${url}/v1/save`, { method: 'OPTIONS', headers: { origin: page, 'access-control-request-method': 'POST', 'access-control-request-headers': 'authorization,content-type' } })
check('the page may ask', ask.status === 204 && ask.headers.get('access-control-allow-origin') === page, ask.status)
const made = await call('create', { nick, key: pass, code, agreed: true, state: state(1), mark: 'a', uid: randomBytes(16).toString('hex') })
check('an account can be made from here', made.ok === true, made)
/** The phone that is signed in now, for tidying up. */
let phone = made.phone
if (made.ok) try {
  const saved = await call('save', { revision: 1, mark: 'b', state: state(2), replaces: true }, made.phone)
  check('a game is saved', saved.revision === 2, saved)
  const late = await call('save', { revision: 1, mark: 'c', state: state(3), replaces: false }, made.phone)
  check('an overtaken game is not', late.why === 'newer', late)
  const wrong = await call('signin', { nick, key: key(), take: true })
  check('a wrong password is refused', wrong.why === 'wrong', wrong)
  const other = await call('signin', { nick, key: pass, take: true })
  phone = other.phone ?? phone
  check('another phone can sign in', other.ok === true && other.state === state(2), other)
  const old = await call('load', {}, made.phone)
  check('and the first one is signed out', old.why === 'signedOut', old)
  const see = await call('see', {}, other.phone)
  check('the replaced game is kept', see.copies?.some((c) => c.kind === 'replaced'), see)
  const helped = await call('rescue', { nick, code, newKey: pass, newCode: code })
  check('the rescue code helps', helped.ok === true, helped)
  phone = helped.phone ?? phone
  const again = await call('signin', { nick, key: pass, take: true })
  phone = again.phone ?? phone
  const gone = await call('delete', { key: pass }, again.phone)
  check('the account is deleted', gone.ok === true && (await call('load', {}, again.phone)).why === 'signedOut', gone)
  let waits = null
  for (let i = 0; i < 12 && waits !== 'wait'; i++) waits = (await call('signin', { nick, key: key(), take: false })).why
  check('too many tries have to wait', waits === 'wait', waits)
} finally {
  // Nothing is left behind, also when a step went wrong.
  await call('delete', { key: pass }, phone).catch(() => {})
}
process.exit(failed ? 1 : 0)
