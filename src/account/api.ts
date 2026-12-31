/** `offline` stands for every kind of no answer: no internet, a full server, or a fault there. */
export type Why = 'taken' | 'wrong' | 'wait' | 'signedOut' | 'newer' | 'tooBig' | 'notHere' | 'full' | 'bad' | 'offline'
export type Answer = { ok: true; [more: string]: unknown } | { ok: false; why: Why }
export interface CallOptions {
  /** The key of a signed-in phone. */
  phone?: string
  /** The page is closing: the browser sends it on its own. */
  leaving?: boolean
}
export type Api = (name: string, body: object, options?: CallOptions) => Promise<Answer>
const PATIENCE = 15_000
const WHYS: Why[] = ['taken', 'wrong', 'wait', 'signedOut', 'newer', 'tooBig', 'notHere', 'full', 'bad']
/** Browsers send no more than 64 KB for a page that closes. */
const LAST_WORDS = 60_000

/** Talks to the server of the accounts. Whatever goes wrong is an answer, never an exception. */
export function createApi(url: string, get: typeof fetch): Api {
  return async (name, body, { phone, leaving = false } = {}) => {
    const stop = new AbortController()
    const timer = setTimeout(() => stop.abort(), PATIENCE)
    try {
      const text = JSON.stringify(body)
      const r = await get(`${url}/v1/${name}`, {
        method: 'POST',
        body: text,
        headers: { 'content-type': 'application/json', ...(phone ? { authorization: `Bearer ${phone}` } : {}) },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        keepalive: leaving && text.length < LAST_WORDS,
        signal: stop.signal,
      })
      const answer = await r.json()
      if (answer?.ok === true) return answer
      return { ok: false, why: WHYS.includes(answer?.why) ? answer.why : 'offline' }
    } catch {
      return { ok: false, why: 'offline' }
    } finally {
      clearTimeout(timer)
    }
  }
}
