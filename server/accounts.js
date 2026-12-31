// The accounts of Bird Care: a Cloudflare Worker with a D1 database. It stands apart from the page of the game, so that a
// fault or a full server never stops anyone from playing. Paste this whole file.
//
// It needs: DB (the database, made with schema.sql), PEPPER (a secret, 64 signs from tools/make-secret.ps1) and PAGE (the address of the
// game, such as https://example.pages.dev). It never gets a password, a name of a child, or an email address, and logs nothing.

const DAY = 86_400_000
/** The largest game that can be played is about half of this. */
const MOST_BYTES = 50_000
const MOST_ACCOUNTS = 20_000
/** For one account in a day: far more than anyone plays. */
const MOST_SAVES = 600
const KEEP = { days: 3, replacedDays: 30, replaced: 5, unusedDays: 365 }
/** [how often, in how many milliseconds] */
const LIMITS = { nickPlace: [10, 15 * 60_000], nick: [100, DAY], place: [60, 3_600_000], codePlace: [20, DAY], own: [20, 15 * 60_000], create: [30, DAY] }

/** The day in the Philippines, where the players are. */
const today = () => Math.floor((Date.now() + 8 * 3_600_000) / DAY)
const no = (why) => ({ ok: false, why })
const isKey = (x) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x)
/** The game checks more kindly; here only what can never be right is refused: capitals, signs, and what looks like a phone number. */
const isNick = (x) => typeof x === 'string' && /^[a-z0-9]{3,16}$/.test(x) && !/\d{7}/.test(x)
const isUid = (x) => typeof x === 'string' && /^[0-9a-f]{32}$/.test(x)
const isMark = (x) => typeof x === 'string' && x.length > 0 && x.length <= 64
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)))
const text = new TextEncoder()

/** Cannot be turned back, and not without the secret of this server. The slow work was done on the phone already. */
async function scramble(env, ...parts) {
  const key = await crypto.subtle.importKey('raw', text.encode(env.PEPPER), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, text.encode(parts.join('\n'))))
}
/** Takes as long for a near miss as for a far one. */
function same(a, b) {
  let differ = a.length ^ b.length
  for (let i = 0; i < a.length; i++) differ |= a.charCodeAt(i) ^ b.charCodeAt(i % b.length)
  return differ === 0
}
/** A game as text, or why not. The name that the child typed must have been taken out on the phone. */
function gameProblem(state) {
  if (typeof state !== 'string') return 'bad'
  if (state.length > MOST_BYTES) return 'tooBig'
  try {
    const game = JSON.parse(state)
    return game && typeof game === 'object' && !Array.isArray(game) && Number.isInteger(game.version) && !game.playerName ? null : 'bad'
  } catch {
    return 'bad'
  }
}

/** Where a request comes from. One home has many IPv6 addresses, which begin the same. */
function placeOf(request) {
  const ip = request.headers.get('cf-connecting-ip') ?? 'none'
  if (!ip.includes(':')) return ip
  const [head, tail = ''] = ip.split('::')
  const front = head.split(':').filter(Boolean)
  const back = tail.split(':').filter(Boolean)
  const all = ip.includes('::') ? [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill('0'), ...back] : front
  return all.slice(0, 4).map((x) => x.replace(/^0+(?=.)/, '')).join(':')
}
/**
 * Counts one more try for each of these, and gives a way to take that back when it was a good one. Null when any had too many.
 * What is blocked already writes nothing.
 */
async function mayTry(env, list) {
  const now = Date.now()
  const rows = await Promise.all(list.map(async ([limit, ...what]) => ({ who: (await scramble(env, 'try', today(), limit, ...what)).slice(0, 40), most: LIMITS[limit][0], ends: now + LIMITS[limit][1] })))
  const seen = await env.DB.prepare(`SELECT who, count FROM tries WHERE ends > ? AND who IN (${rows.map(() => '?').join()})`)
    .bind(now, ...rows.map((r) => r.who))
    .all()
  if (seen.results.some((x) => x.count >= rows.find((r) => r.who === x.who).most)) return null
  const counted = await env.DB.batch([
    ...rows.map((r) =>
      env.DB.prepare(
        'INSERT INTO tries (who, count, ends) VALUES (?1, 1, ?2) ON CONFLICT (who) DO UPDATE SET count = CASE WHEN ends > ?3 THEN count + 1 ELSE 1 END, ends = CASE WHEN ends > ?3 THEN ends ELSE ?2 END RETURNING count',
      ).bind(r.who, r.ends, now),
    ),
    // Those that have ended go at once, and not only with the daily run.
    env.DB.prepare('DELETE FROM tries WHERE ends <= ?').bind(now),
  ])
  if (rows.some((r, i) => counted[i].results[0].count > r.most)) return null
  return () => env.DB.prepare(`UPDATE tries SET count = count - 1 WHERE count > 0 AND who IN (${rows.map(() => '?').join()})`).bind(...rows.map((r) => r.who)).run()
}
const accountOf = (env, nick) => env.DB.prepare('SELECT * FROM accounts WHERE nick = ?').bind(nick).first()
/** Whether this is the password (or the rescue code) of the account. As much work when there is no such account. */
async function fits(env, account, kind, key) {
  const wanted = await scramble(env, kind, account?.salt ?? 'nobody', key)
  return same(wanted, account?.[kind] ?? '0'.repeat(64)) && !!account
}
/** The account of a signed-in phone, or null. */
async function phoneOf(env, request) {
  const [, nick, secret] = /^Bearer ([a-z0-9]{3,16})\.([0-9a-f]{64})$/.exec(request.headers.get('authorization') ?? '') ?? []
  if (!nick) return null
  const account = await accountOf(env, nick)
  return account?.phone && same(await scramble(env, 'phone', account.salt, secret), account.phone) ? account : null
}
const gameNow = (env, id) => env.DB.prepare("SELECT revision, text FROM games WHERE account = ? AND kind = 'now'").bind(id).first()

const CALLS = {
  /** Whether accounts can be made from here, so that nobody fills in everything in vain. Nothing is kept of it. */
  async here(_env, _body, request) {
    return request.cf?.country === 'PH' ? { ok: true } : no('notHere')
  },

  /** `uid` is made by the phone, which so knows its own account again when the answer was lost. */
  async create(env, { nick, key, code, agreed, state, mark, uid }, request) {
    if (!isNick(nick) || !isKey(key) || !isKey(code) || agreed !== true || !isMark(mark) || !isUid(uid)) return no('bad')
    const problem = gameProblem(state)
    if (problem) return no(problem)
    if (request.cf?.country !== 'PH') return no('notHere')
    if (!(await mayTry(env, [['create', placeOf(request)]]))) return no('wait')
    if (await accountOf(env, nick)) return no('taken')
    if ((await env.DB.prepare('SELECT count(*) AS n FROM accounts').first()).n >= MOST_ACCOUNTS) return no('full')
    const [salt, secret, day] = [random(), random(), today()]
    const hashes = await Promise.all([scramble(env, 'pass', salt, key), scramble(env, 'code', salt, code), scramble(env, 'phone', salt, secret)])
    try {
      await env.DB.batch([
        env.DB.prepare('INSERT INTO accounts (nick, salt, pass, code, phone, revision, mark, made, used, agreed, uid, saves, saves_day) VALUES (?1, ?2, ?3, ?4, ?5, 1, ?6, ?7, ?7, ?7, ?8, 0, ?7)').bind(nick, salt, ...hashes, mark, day, uid),
        env.DB.prepare("INSERT INTO games (account, kind, revision, day, text) SELECT id, 'now', 1, ?2, ?3 FROM accounts WHERE nick = ?1").bind(nick, day, state),
      ])
    } catch (e) {
      // Somebody took it at the same moment.
      if (/UNIQUE/i.test(String(e?.message))) return no('taken')
      throw e
    }
    return { ok: true, uid, revision: 1, phone: `${nick}.${secret}` }
  },

  /** First with `take: false`, to see the game; then with `take: true`, which signs the phone before out. */
  async signin(env, { nick, key, take }, request) {
    if (!isNick(nick) || !isKey(key) || typeof take !== 'boolean') return no('bad')
    const good = await mayTry(env, passTries(nick, request))
    if (!good) return no('wait')
    const account = await accountOf(env, nick)
    if (!(await fits(env, account, 'pass', key))) return no('wrong')
    let phone = null
    if (take) {
      const secret = random()
      // Only while that password is still the one: a rescue may have come in between.
      const done = await env.DB.prepare('UPDATE accounts SET phone = ?, used = ? WHERE id = ? AND pass = ?').bind(await scramble(env, 'phone', account.salt, secret), today(), account.id, account.pass).run()
      if (!done.meta.changes) return no('wrong')
      phone = `${nick}.${secret}`
    }
    await good()
    // After the taking over, so that nothing the other phone just sent is missed.
    const game = await gameNow(env, account.id)
    return { ok: true, uid: account.uid, revision: game.revision, state: game.text, phone }
  },

  async rescue(env, { nick, code, newKey, newCode }, request) {
    if (!isNick(nick) || ![code, newKey, newCode].every(isKey)) return no('bad')
    // Not for the nickname alone: a code cannot be guessed, but somebody could shut the child out with wrong ones.
    const good = await mayTry(env, [['codePlace', nick, placeOf(request)]])
    if (!good) return no('wait')
    const account = await accountOf(env, nick)
    // The new code fits already when this was done before, and only the answer was lost.
    if (!(await fits(env, account, 'code', code)) && !(await fits(env, account, 'code', newCode))) return no('wrong')
    const secret = random()
    const [pass, fresh, phone] = await Promise.all([scramble(env, 'pass', account.salt, newKey), scramble(env, 'code', account.salt, newCode), scramble(env, 'phone', account.salt, secret)])
    // Only while that code is still the one: each can be used once.
    const done = await env.DB.prepare('UPDATE accounts SET pass = ?, code = ?, phone = ?, used = ? WHERE id = ? AND code = ?').bind(pass, fresh, phone, today(), account.id, account.code).run()
    if (!done.meta.changes) return no('wrong')
    await good()
    // This phone is signed in with it, as signing in may be blocked by somebody's wrong tries.
    return { ok: true, uid: account.uid, revision: account.revision, phone: `${nick}.${secret}` }
  },
}
const passTries = (nick, request) => [
  ['nickPlace', nick, placeOf(request)],
  ['nick', nick],
  ['place', placeOf(request)],
]

/** Only for a signed-in phone. */
const PHONE_CALLS = {
  async load(env, account) {
    const [game] = await Promise.all([gameNow(env, account.id), account.used === today() ? null : env.DB.prepare('UPDATE accounts SET used = ? WHERE id = ?').bind(today(), account.id).run()])
    return { ok: true, revision: game.revision, state: game.text }
  },

  /** `revision` is that of the game the phone last had from here. `mark` is new for each sending, and the same when it is sent again. */
  async save(env, account, { revision, mark, state, replaces }) {
    if (!Number.isInteger(revision) || revision < 1 || !isMark(mark) || typeof replaces !== 'boolean') return no('bad')
    const problem = gameProblem(state)
    if (problem) return no(problem)
    const day = today()
    if (account.saves_day === day && account.saves >= MOST_SAVES) return no('wait')
    /** Each step asks this again, and the last one ends it. The database does them all or none. */
    const mine = 'EXISTS (SELECT 1 FROM accounts WHERE id = ?1 AND revision = ?2 AND phone = ?5)'
    const steps = [
      // The copy of an earlier day, or of a game that is now replaced by another one, is put aside.
      env.DB.prepare(`INSERT OR IGNORE INTO games (account, kind, revision, day, text) SELECT account, ?3, revision, CASE WHEN ?3 = 'replaced' THEN ?4 ELSE day END, text FROM games WHERE account = ?1 AND kind = 'now' AND (?3 = 'replaced' OR day < ?4) AND ${mine}`).bind(account.id, revision, replaces ? 'replaced' : 'day', day, account.phone),
      env.DB.prepare(`UPDATE games SET revision = ?2 + 1, day = ?3, text = ?4 WHERE account = ?1 AND kind = 'now' AND ${mine}`).bind(account.id, revision, day, state, account.phone),
      env.DB.prepare(
        "DELETE FROM games WHERE account = ?1 AND ((kind = 'day' AND revision NOT IN (SELECT revision FROM games WHERE account = ?1 AND kind = 'day' ORDER BY revision DESC LIMIT ?2)) OR (kind = 'replaced' AND (day < ?4 OR revision NOT IN (SELECT revision FROM games WHERE account = ?1 AND kind = 'replaced' ORDER BY revision DESC LIMIT ?3))))",
      ).bind(account.id, KEEP.days, KEEP.replaced, day - KEEP.replacedDays),
      env.DB.prepare('UPDATE accounts SET revision = revision + 1, mark = ?3, used = ?4, saves = CASE WHEN saves_day = ?4 THEN saves + 1 ELSE 1 END, saves_day = ?4 WHERE id = ?1 AND revision = ?2 AND phone = ?5 RETURNING revision').bind(account.id, revision, mark, day, account.phone),
    ]
    const done = (await env.DB.batch(steps)).at(-1).results[0]
    if (done) return { ok: true, revision: done.revision }
    // It may have arrived before, and only the answer was lost.
    const now = await env.DB.prepare('SELECT revision, mark, phone FROM accounts WHERE id = ?').bind(account.id).first()
    if (now?.phone !== account.phone) return no('signedOut')
    return now.mark === mark && now.revision === revision + 1 ? { ok: true, revision: now.revision } : no('newer')
  },

  async copy(env, account, { kind, revision }) {
    if (!['day', 'replaced'].includes(kind) || !Number.isInteger(revision)) return no('bad')
    const game = await env.DB.prepare('SELECT text FROM games WHERE account = ? AND kind = ? AND revision = ?').bind(account.id, kind, revision).first()
    return game ? { ok: true, state: game.text } : no('bad')
  },

  async see(env, account) {
    const { results } = await env.DB.prepare("SELECT kind, revision, day, length(text) AS size FROM games WHERE account = ? ORDER BY kind = 'now' DESC, kind, revision DESC").bind(account.id).all()
    const { uid, nick, made, used, agreed } = account
    return { ok: true, uid, nick, made, used, agreed, copies: results }
  },

  async signout(env, account) {
    await env.DB.prepare('UPDATE accounts SET phone = NULL WHERE id = ? AND phone = ?').bind(account.id, account.phone).run()
    return { ok: true }
  },

  password: withPassword(async (env, account, { newKey }) => {
    if (!isKey(newKey)) return no('bad')
    return changed(await env.DB.prepare('UPDATE accounts SET pass = ? WHERE id = ? AND pass = ?').bind(await scramble(env, 'pass', account.salt, newKey), account.id, account.pass).run())
  }),
  code: withPassword(async (env, account, { newCode }) => {
    if (!isKey(newCode)) return no('bad')
    return changed(await env.DB.prepare('UPDATE accounts SET code = ? WHERE id = ? AND pass = ?').bind(await scramble(env, 'code', account.salt, newCode), account.id, account.pass).run())
  }),
  delete: withPassword(async (env, account) => {
    const [, done] = await env.DB.batch([
      env.DB.prepare('DELETE FROM games WHERE account = ?1 AND EXISTS (SELECT 1 FROM accounts WHERE id = ?1 AND pass = ?2)').bind(account.id, account.pass),
      env.DB.prepare('DELETE FROM accounts WHERE id = ? AND pass = ?').bind(account.id, account.pass),
    ])
    return changed(done)
  }),
}
/** Nothing changed when the password was changed by somebody else in between. */
const changed = (done) => (done.meta.changes ? { ok: true } : no('wrong'))
/** Whoever holds the phone still has to know the password. Wrong tries by strangers do not stand in the way here. */
function withPassword(act) {
  return async (env, account, body) => {
    if (!isKey(body.key)) return no('bad')
    const good = await mayTry(env, [['own', account.uid]])
    if (!good) return no('wait')
    if (!(await fits(env, account, 'pass', body.key))) return no('wrong')
    await good()
    return act(env, account, body)
  }
}

/** The body as an object, or why not. It stops reading as soon as it is too much. */
async function readBody(request) {
  const most = MOST_BYTES * 1.5
  const reader = request.body?.getReader()
  const parts = []
  let size = 0
  while (reader) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > most) {
      await reader.cancel()
      return no('tooBig')
    }
    parts.push(value)
  }
  const bytes = new Uint8Array(size)
  let at = 0
  for (const p of parts) {
    bytes.set(p, at)
    at += p.length
  }
  try {
    const body = JSON.parse(new TextDecoder().decode(bytes))
    return body && typeof body === 'object' && !Array.isArray(body) ? { ok: true, body } : no('bad')
  } catch {
    return no('bad')
  }
}
async function answer(env, request) {
  // Exactly what tools/make-secret.ps1 makes, so that nothing else is pasted there by mistake.
  if (!isKey(env.PEPPER)) return no('later')
  const name = new URL(request.url).pathname.replace(/^\/v1\//, '')
  const read = await readBody(request)
  if (!read.ok) return read
  if (Object.hasOwn(CALLS, name)) return CALLS[name](env, read.body, request)
  if (!Object.hasOwn(PHONE_CALLS, name)) return no('bad')
  const account = await phoneOf(env, request)
  return account ? PHONE_CALLS[name](env, account, read.body) : no('signedOut')
}

export default {
  async fetch(request, env) {
    // Other websites get nothing that a browser would let them read.
    if (!env.PAGE || request.headers.get('origin') !== env.PAGE) return new Response(null, { status: 403 })
    const headers = { 'access-control-allow-origin': env.PAGE, vary: 'origin', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'access-control-allow-methods': 'POST', 'access-control-allow-headers': 'authorization, content-type', 'access-control-max-age': '86400' } })
    if (request.method !== 'POST') return Response.json(no('bad'), { status: 405, headers })
    try {
      return Response.json(await answer(env, request), { headers })
    } catch {
      // What went wrong is not told, as it could say something about an account.
      return Response.json(no('later'), { status: 500, headers })
    }
  },
  /** Once a day: accounts that nobody used for a year, and old counts of tries. */
  async scheduled(_event, env) {
    const old = today() - KEEP.unusedDays
    await env.DB.batch([
      env.DB.prepare('DELETE FROM games WHERE account IN (SELECT id FROM accounts WHERE used < ?)').bind(old),
      env.DB.prepare('DELETE FROM accounts WHERE used < ?').bind(old),
      env.DB.prepare("DELETE FROM games WHERE kind = 'replaced' AND day < ?").bind(today() - KEEP.replacedDays),
      env.DB.prepare('DELETE FROM tries WHERE ends < ?').bind(Date.now()),
    ])
  },
}
