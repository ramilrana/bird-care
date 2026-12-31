import { summary, type Shelf } from '../account/shelf'
import { STORED } from '../account/stored'
import type { Copy, Problem, Sync } from '../account/sync'
import { makeNickname, makePassword, nicknameProblem, passwordProblem, tidyCode, tidyNickname } from '../account/words'
import type { GameState } from '../sim/types'
import { button, count, h, heading, holdTaps, screen, setText } from './dom'

export type AccountPage = 'home' | 'create' | 'signin' | 'which' | 'signedOut' | 'mine' | 'shelf'
export interface AccountDeps {
  sync: Sync
  shelf: Pick<Shelf, 'list' | 'drop'>
  keys: {
    makeKey(nick: string, password: string): Promise<string>
    makeCodeKey(nick: string, code: string): Promise<string>
    makeCode(): string
    /** The number of a new account, by chance alone. */
    makeUid(): string
    /** Browsers protect passwords only on pages that came safely. */
    canProtect(): boolean
    /** Two numbers for the grown-up. */
    sum(): [number, number]
  }
  /** The game on this phone. */
  local(): GameState | null
  on: {
    close(): void
    /** Another game is on this phone now, so all is opened anew. */
    reload(): void
    saveFile(): void
    /** Saves all that is online to a file. */
    saveAll(all: object): void
    /** Saves the rescue code as a picture. */
    picture(nickname: string, code: string): void
  }
}
const WORDS: Record<Exclude<Problem, null>, string> = {
  taken: 'Somebody has that nickname already. Make up another one. Is it yours? Then close this, and press I have an account.',
  wrong: 'The nickname or password is not right. Try again.',
  wait: 'There were too many tries. Wait a while, then try again.',
  signedOut: 'This phone is no longer signed in.',
  newer: 'The online game changed just now. Try again.',
  tooBig: 'This game is too big to keep online.',
  notHere: 'Accounts are only for players in the Philippines for now. You can play on without one.',
  full: 'There is no room for new accounts just now. You can play on without one.',
  bad: 'That did not work. Try again.',
  offline: 'There is no answer. Check your internet, and try again later. Your game on this phone is safe.',
  update: 'The online game was saved by a newer version of Bird Care. Close the game, open it again after a minute, and try once more.',
  broken: 'That game could not be opened. Nothing was changed.',
  noRoom: 'This phone has no room to keep both games. Nothing was changed. You can throw away a game that was put aside.',
  others: 'That game belongs to another account. Sign out first, or sign in there, to play it.',
  unsent: 'Not all of your game is online yet. Sign out when there is internet.',
}
const date = (day: number) => new Date(day * 86_400_000).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
const describe = (x: { day: number; birds: number; dogs: number; coins: number }) => [`Day ${x.day}`, count(x.birds, 'bird'), ...(x.dogs ? [count(x.dogs, 'dog')] : []), count(x.coins, 'coin')].join(', ')

/** Everything about accounts, in one window with pages. */
export function createAccount(root: HTMLElement, { sync, shelf, keys, local, on }: AccountDeps) {
  /** While something is on its way the window stays, so that no answer is missed. */
  let busy = false
  /** Said once when somebody closes the rescue code without having kept it. */
  let unkept: (() => boolean) | null = null
  const close = () => {
    if (busy || unkept?.()) return
    on.close()
  }
  const s = screen(root, 'account', 'My account', close)
  const head = heading('My account', close)
  const title = head.querySelector('h2')!
  title.tabIndex = -1
  const body = h('div', { class: 'pages' })
  s.el.append(head, body)

  /** Counts the pages, so that a late answer does not change another one. */
  let turn = 0
  const page = (name: string, ...parts: (Node | string)[]) => {
    turn++
    unkept = null
    setText(title, name)
    s.el.setAttribute('aria-label', name)
    body.replaceChildren(...parts)
    s.el.scrollTop = 0
    holdTaps()
    ;(body.querySelector<HTMLElement>('input') ?? body.querySelector<HTMLElement>('button') ?? head.querySelector('button'))?.focus({ preventScroll: true })
  }
  const p = (text: string, kind = '') => h('p', kind ? { class: kind } : {}, text)
  const row = (...buttons: Node[]) => h('div', { class: 'choices' }, ...buttons)
  /** A box with its label, and a place for what is wrong. */
  const box = (label: string, props: Record<string, string>, enter: () => void) => {
    const input = h('input', { type: 'text', spellcheck: 'false', autocapitalize: 'none', autocorrect: 'off', ...props })
    const problem = h('span', { class: 'warning', role: 'alert' })
    input.addEventListener('input', () => setText(problem, ''))
    input.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing) return
      e.preventDefault()
      enter()
    })
    return {
      el: h('label', { class: 'name' }, h('span', {}, label), input, problem),
      input,
      /** Says what is wrong with it. True when nothing is. */
      check(text: string) {
        setText(problem, text)
        if (text) input.focus()
        return !text
      },
    }
  }
  const passwordBox = (label: string, isNew: boolean, enter: () => void) => {
    const b = box(label, { type: 'password', autocomplete: isNew ? 'new-password' : 'current-password' }, enter)
    const show = button('Show', () => {
      const hidden = b.input.type === 'password'
      b.input.type = hidden ? 'text' : 'password'
      setText(show, hidden ? 'Hide' : 'Show')
    }, 'quiet')
    return { ...b, show }
  }
  /** A button for something that takes a while. The answer is told below it, unless `then` deals with it. */
  const worker = (label: string, act: () => Promise<Problem>, then: () => void, kind = 'main', words: Partial<typeof WORDS> = {}) => {
    const said = h('p', { class: 'warning', role: 'alert' })
    const b = button(label, () => void go(), kind)
    async function go() {
      if (busy) return
      busy = true
      const mine = turn
      // Not `disabled`, which would throw the keyboard off it.
      b.setAttribute('aria-disabled', 'true')
      setText(b, 'One moment…')
      setText(said, '')
      let problem: Problem
      try {
        problem = await act()
      } catch {
        problem = 'offline'
      }
      busy = false
      b.removeAttribute('aria-disabled')
      setText(b, label)
      if (mine !== turn) return
      if (problem) setText(said, words[problem] ?? WORDS[problem])
      else then()
    }
    return { b, said, go: () => void go() }
  }

  // --- Making an account
  const typed = { nick: '', password: '' }
  /** The number and the rescue code of each account that was tried, by its key. They stay the same when an answer was lost and it is tried again. */
  const tried = new Map<string, { uid: string; code: string }>()
  async function create() {
    if (!keys.canProtect()) return unsafe()
    page('One moment…', p('Asking whether it can be done from here.'))
    const mine = turn
    const why = await sync.here().catch((): Problem => 'offline')
    if (mine !== turn) return
    if (why) return page('Make an account', p(WORDS[why], 'warning'), row(...(why === 'notHere' ? [] : [button('Try again', () => void create(), 'main')]), button('Close', close, 'quiet')))
    const [a, b] = keys.sum()
    const next = () => {
      if (!agree.checked) return void setText(wrong, 'A grown-up has to agree first.')
      if (answer.input.value.trim() !== String(a * b)) return void answer.check('That is not right. Ask a grown-up to help.')
      nickname()
    }
    const answer = box(`For the grown-up: what is ${a} × ${b}?`, { inputmode: 'numeric', autocomplete: 'off' }, next)
    const agree = h('input', { type: 'checkbox' })
    const wrong = h('span', { class: 'warning', role: 'alert' })
    agree.addEventListener('change', () => setText(wrong, ''))
    page(
      'Ask a grown-up',
      p('With an account the game is also kept on the internet, so your child can play it on another phone too. This is what is kept:'),
      h('ul', {}, ...STORED.map((x) => h('li', {}, x))),
      p('No real name, email address, age or place. No advertisements. Other players cannot see it; the maker of the game can. You can delete it at any time, and it is deleted by itself after 12 months without use. Copies for repairs are gone 7 days later. Please use no real names for the birds and dogs.', 'note'),
      answer.el,
      h('label', { class: 'agree' }, agree, h('span', {}, 'I am a parent or guardian, and I allow this.')),
      wrong,
      row(button('Next', next, 'main'), button('Not now', close, 'quiet')),
    )
    // The question for the child to think about is above it, so nothing is typed by accident.
    head.querySelector('button')!.focus({ preventScroll: true })
  }
  function nickname(problem = '') {
    const next = () => {
      const text = nick.input.value.trim()
      if (!nick.check(nicknameProblem(text, local()?.playerName ?? ''))) return
      typed.nick = text
      password()
    }
    const nick = box('Nickname', { autocomplete: 'username', maxlength: '20' }, next)
    nick.input.value = typed.nick
    page('A nickname', p('Make up a name to sign in with. Not your real name!'), nick.el, row(button('Next', next, 'main'), button('Make one up', () => ((nick.input.value = makeNickname()), nick.check('')), 'quiet')))
    if (problem) nick.check(problem)
  }
  function password() {
    let code = ''
    let why: Problem = null
    const go = worker(
      'Make my account',
      async () => {
        const nick = tidyNickname(typed.nick)
        const key = await keys.makeKey(nick, typed.password)
        const mine = tried.get(key) ?? { uid: keys.makeUid(), code: keys.makeCode() }
        tried.set(key, mine)
        code = mine.code
        why = await sync.create(nick, key, await keys.makeCodeKey(nick, code), mine.uid)
        return why === 'taken' ? null : why
      },
      () => {
        if (why === 'taken') return nickname(WORDS.taken)
        typed.password = ''
        rescueCode(typed.nick, code, 'Your game is online now.', on.close)
      },
    )
    const next = () => {
      if (busy) return
      typed.password = pass.input.value
      if (pass.check(passwordProblem(typed.password, typed.nick))) go.go()
    }
    const pass = passwordBox('Password', true, next)
    const press = button('Make my account', next, 'main')
    // One button to be seen, which checks first and then works.
    follow(press, go.b)
    page('A password', p(`For ${typed.nick}. Make up one that nobody can guess, such as three words. Do not use one from somewhere else.`), pass.el, row(press, pass.show, button('Make one up', () => ((pass.input.value = makePassword()), (pass.input.type = 'text'), setText(pass.show, 'Hide'), pass.check('')), 'quiet')), go.said, row(button('Back', () => busy || nickname(), 'quiet')))
  }
  /** Shows on one button what another one that is not on the page is doing. */
  function follow(shown: HTMLButtonElement, real: HTMLButtonElement) {
    const label = shown.textContent!
    new MutationObserver(() => {
      const works = real.hasAttribute('aria-disabled')
      shown.toggleAttribute('aria-disabled', works)
      if (works) shown.setAttribute('aria-disabled', 'true')
      setText(shown, works ? real.textContent! : label)
    }).observe(real, { attributes: true, childList: true, characterData: true, subtree: true })
  }
  function rescueCode(nick: string, code: string, good: string, then: () => void) {
    const done = () => {
      if (!last.check(last.input.value.trim().toUpperCase() === code.slice(-4) ? '' : 'Look at the last four signs of the code.')) return
      unkept = null
      sync.codeKept()
      then()
    }
    const shown = h('p', { class: 'code', tabindex: '-1' }, code)
    const last = box('To be sure: the last four of the code', { autocomplete: 'off', maxlength: '4' }, done)
    page(
      'Your rescue code',
      p(good, 'good'),
      shown,
      p('Write it down, or save it as a picture, and keep it somewhere else than on this phone. If you forget your password, only this code can help. Show it to nobody but your parents.'),
      row(button('Save as a picture', () => on.picture(nick, code), 'quiet')),
      last.el,
      row(button('I have kept it', done, 'main')),
    )
    // So that it is read out, and the keyboard of the phone does not cover it.
    shown.focus({ preventScroll: true })
    unkept = () => {
      unkept = null
      last.check('You have not kept the code yet. Close again to go on without it.')
      return true
    }
  }

  // --- Signing in
  function signIn(nick = '') {
    if (!keys.canProtect()) return unsafe()
    let key = ''
    let seen: Extract<Awaited<ReturnType<Sync['look']>>, { ok: true }> | null = null
    const go = worker(
      'Sign in',
      async () => {
        const name = tidyNickname(who.input.value)
        key = await keys.makeKey(name, pass.input.value)
        const a = await sync.look(name, key)
        if (!a.ok) return a.why
        seen = a
        const mine = local()
        // Nothing to choose: all of it is online, or it is hardly begun.
        if (a.same || !mine || mine.day < 1) return sync.take(name, key, 'online')
        return null
      },
      () => {
        const mine = local()
        if (!seen || seen.same || !mine || mine.day < 1) return on.reload()
        const name = tidyNickname(who.input.value)
        which(seen.online, seen.mayUpload, (w) => sync.take(name, key, w))
      },
    )
    const who = box('Nickname', { autocomplete: 'username', maxlength: '20' }, () => pass.input.focus())
    const pass = passwordBox('Password', false, go.go)
    who.input.value = nick
    page('Sign in', who.el, pass.el, row(go.b, pass.show), go.said, row(button('I forgot my password', () => busy || forgot(who.input.value), 'quiet')))
    if (nick) pass.input.focus({ preventScroll: true })
  }
  function which(online: GameState, mayKeep: boolean, choose: (w: 'here' | 'online') => Promise<Problem>) {
    const mine = local()
    /** Each game with its button beside it, so that both fit a low phone. */
    const card = (name: string, x: GameState, ...b: Node[]) => h('div', { class: 'item' }, h('div', {}, h('b', {}, name), h('span', { class: 'note' }, describe(summary(x)))), ...b)
    const take = worker('Take the online game', () => choose('online'), on.reload)
    const keep = worker('Keep the game of this phone', () => choose('here'), on.close, 'main')
    page(
      mine ? 'Which game do you want?' : 'Your game is online',
      ...(mine ? [card('On this phone', mine, ...(mayKeep ? [keep.b] : []))] : []),
      card('Online', online, take.b),
      p(!mine ? 'It is not on this phone any more. You can get it back.' : mayKeep ? 'The other one is kept for 30 days, so nothing is lost.' : 'The game on this phone belongs to another account. It is kept here for 30 days.', 'note'),
      take.said,
      keep.said,
    )
    // Neither answer is chosen for the child.
    title.focus({ preventScroll: true })
  }
  async function compare() {
    page('One moment…', p('Looking at your online game.'))
    const mine = turn
    const a = await sync.compare()
    if (mine !== turn) return
    if (a.ok) return which(a.online, true, (w) => sync.choose(w))
    if (a.why === 'signedOut') return signedOut()
    page('Your online game', p(WORDS[a.why], 'warning'), row(button('Try again', () => void compare(), 'main'), button('Later', close, 'quiet')))
  }
  /** The new code for each old one that was tried: it stays the same when an answer was lost. */
  const rescued = new Map<string, string>()
  function forgot(nick = '') {
    let fresh = ''
    const go = worker(
      'Set the new password',
      async () => {
        const name = tidyNickname(who.input.value)
        const old = await keys.makeCodeKey(name, tidyCode(code.input.value)!)
        fresh = rescued.get(old) ?? keys.makeCode()
        rescued.set(old, fresh)
        return sync.rescue(name, old, await keys.makeKey(name, pass.input.value), await keys.makeCodeKey(name, fresh))
      },
      () => {
        const name = who.input.value.trim()
        rescueCode(name, fresh, 'Your password is changed. This is your new rescue code. The old one no longer works.', () => {
          const how = sync.status()
          if (how === 'asks') void compare()
          else if (how === 'sent' && sync.nick() === tidyNickname(name)) mine('You are signed in.')
          else signIn(name)
        })
      },
      'main',
      { wrong: 'The nickname or the rescue code is not right. Look at both again.', offline: 'There is no answer. Try again in a while, with the same rescue code.' },
    )
    const next = () => {
      if (busy || !code.check(tidyCode(code.input.value) ? '' : 'It has 16 letters and digits. There is no 0, 1, I or O in it.')) return
      if (pass.check(passwordProblem(pass.input.value, who.input.value))) go.go()
    }
    const who = box('Nickname', { autocomplete: 'username', maxlength: '20' }, () => code.input.focus())
    const code = box('Rescue code', { autocomplete: 'off', maxlength: '30' }, () => pass.input.focus())
    const pass = passwordBox('New password', true, next)
    who.input.value = nick
    const press = button('Set the new password', next, 'main')
    follow(press, go.b)
    page('A new password', p('Your rescue code was given when the account was made. Without it nobody can help, not even the maker of the game.', 'note'), who.el, code.el, pass.el, row(press, pass.show), go.said, row(button('Back', () => busy || signIn(who.input.value), 'quiet')))
  }

  // --- With an account
  function signedOut() {
    page('This phone is signed out', p('Your account is used on another phone now, or it was deleted. What was played here is still here.'), row(button('Play it here', () => signIn(sync.nick() ?? ''), 'main'), button('Play without an account', () => (sync.goAlone(), on.close()), 'quiet')), p('Was that not you? Then play it here, and change your password.', 'note'))
  }
  function mine(good = '') {
    const status = sync.status()
    if (status === 'off') return home()
    if (status === 'signedOut') return signedOut()
    if (status === 'asks') return void compare()
    const out = worker('Sign out', () => sync.signOut(), on.reload, 'quiet')
    const saved = h('p', { class: 'good', role: 'status' })
    const save = () => {
      on.saveFile()
      setText(saved, 'Your save file is in your downloads.')
    }
    page(
      `Account ${sync.nick()}`,
      ...(good ? [p(good, 'good')] : []),
      p(status === 'sent' ? 'Your game is online. It follows by itself while you play.' : sync.refused() ? 'This game cannot be kept online just now. It is safe on this phone.' : 'Something is still waiting to go online. It goes by itself as soon as it can.'),
      ...(sync.codeOpen() ? [p('You have not kept your rescue code yet. Without it a forgotten password cannot be helped.', 'warning'), row(button('Get a rescue code', () => busy || newCode(), 'main'))] : []),
      row(button('What is stored', () => void stored(), 'quiet'), button('Earlier games', () => void earlier(), 'quiet'), button('Put aside on this phone', () => aside(), 'quiet'), button('Save the game to a file', save, 'quiet')),
      row(button('New password', () => busy || newPassword(), 'quiet'), button('New rescue code', () => busy || newCode(), 'quiet'), out.b, button('Delete my account', () => busy || remove(), 'quiet')),
      out.said,
      saved,
    )
  }
  const back = () => row(button('Back', () => busy || mine(), 'quiet'))
  async function stored() {
    page('What is stored', p('One moment…'), back())
    const mine = turn
    const a = await sync.see()
    if (mine !== turn) return
    if (!a.ok) return page('What is stored', p(WORDS[a.why], 'warning'), back())
    const copies = a.copies as { size: number }[]
    const all = worker(
      'Save all of it to a file',
      async () => {
        const x = await sync.everything()
        if (x) on.saveAll(x)
        return x ? null : 'offline'
      },
      () => setText(all.said, 'It is in your downloads.'),
      'quiet',
    )
    page(
      'What is stored',
      h('ul', {}, h('li', {}, `Your nickname: ${a.nick}`), h('li', {}, `Made on ${date(a.made as number)}, last used on ${date(a.used as number)}`), h('li', {}, `A grown-up agreed on ${date(a.agreed as number)}`), h('li', {}, `${count(copies.length, 'saved game')}, ${Math.ceil(copies.reduce((n, c) => n + c.size, 0) / 1000)} kilobytes together`), h('li', {}, 'Your password, your rescue code and the key of this phone, in a scrambled form'), h('li', {}, 'Technical numbers that keep the copies in order')),
      row(all.b),
      all.said,
      back(),
    )
  }
  /** Asks once more before one game takes the place of another. */
  const sure = (text: string, act: () => Promise<Problem>, no: () => void) => {
    const yes = worker('Yes, bring it back', act, on.reload)
    page('Bring back this game?', p(text), p('The game that is here now is put aside on this phone for 30 days.', 'note'), row(yes.b, button('No', () => busy || no(), 'quiet')), yes.said)
  }
  async function earlier() {
    page('Earlier games', p('One moment…'), back())
    const mine = turn
    const copies = await sync.copies()
    if (mine !== turn) return
    const name = (c: Copy) => (c.kind === 'day' ? `the game as it was on ${date(c.day)}` : `the game that was replaced on ${date(c.day)}`)
    page('Earlier games', p(!copies ? WORDS.offline : copies.length ? 'These are kept online: the last three days, and games that were replaced.' : 'There are none yet.', copies ? '' : 'warning'), ...(copies ?? []).map((c) => row(button(`Bring back ${name(c)}`, () => sure(`This is ${name(c)}.`, () => sync.bringBack(c), () => void earlier()), 'quiet'))), back())
  }
  function aside() {
    const list = shelf.list()
    page('Put aside on this phone', p(list.length ? 'Games stay here for 30 days.' : 'There are none.'), ...list.map((x) => h('div', { class: 'item' }, h('div', {}, h('b', {}, describe(x)), h('span', { class: 'note' }, `${x.why}.${x.nick ? ` Of account ${x.nick}.` : ''}`)), named(button('Take back', () => sure(`${describe(x)}.`, async () => sync.fromShelf(x.id), aside), 'quiet'), `Take back the game of day ${x.day}`), named(button('Throw away', () => discard(x.id, describe(x)), 'quiet'), `Throw away the game of day ${x.day}`))), back())
  }
  function discard(id: string, text: string) {
    page('Throw away this game?', p(`${text}.`), p('It cannot be brought back from here.', 'warning'), row(button('Yes, throw it away', () => (shelf.drop(id), aside()), 'danger'), button('No', aside, 'quiet')))
  }
  const named = (b: HTMLButtonElement, label: string) => (b.setAttribute('aria-label', label), b)
  const myKey = (password: string) => keys.makeKey(sync.nick() ?? '', password)
  /** The nickname is known here, so only the password can be wrong. */
  const ONLY = { wrong: 'That password is not right. Try again.' }
  function newPassword() {
    const go = worker('Change it', async () => sync.newPassword(await myKey(now.input.value), await myKey(next.input.value)), () => mine('Your password is changed.'), 'main', ONLY)
    const press = button('Change it', () => next.check(passwordProblem(next.input.value, sync.nick() ?? '')) && go.go(), 'main')
    const now = passwordBox('Password now', false, () => next.input.focus())
    const next = passwordBox('New password', true, () => press.click())
    follow(press, go.b)
    page('New password', now.el, next.el, row(press, next.show), go.said, back())
  }
  /** The same until it was shown, as the server may have it already. */
  let fresh = ''
  function newCode() {
    fresh ||= keys.makeCode()
    const go = worker('Give me a new code', async () => sync.newCode(await myKey(pass.input.value), await keys.makeCodeKey(sync.nick() ?? '', fresh)), () => {
      const code = fresh
      fresh = ''
      rescueCode(sync.nick() ?? '', code, 'The old code no longer works.', () => mine())
    }, 'main', { ...ONLY, offline: 'There is no answer. The old code may no longer work, so try again when there is internet.' })
    const pass = passwordBox('Password', false, go.go)
    page('New rescue code', p('For when the old one is lost, or somebody has seen it.'), pass.el, row(go.b, pass.show), go.said, back())
  }
  function remove() {
    const go = worker('Yes, delete it', async () => sync.remove(await myKey(pass.input.value)), () => page('Deleted', p('Your account is deleted, with all that was online. The game on this phone stays.', 'good'), row(button('Close', close, 'main'))), 'danger', ONLY)
    const pass = passwordBox('Password', false, go.go)
    page('Delete my account', p('This deletes the nickname and every game that is online, for good. Copies for repairs are gone after 7 more days. The game on this phone stays.', 'warning'), pass.el, row(go.b, pass.show, button('Keep my account', () => busy || mine(), 'quiet')), go.said)
  }

  function home() {
    page('Keep my game online', p('With an account your birds are safe when a phone is lost or changed. You do not need one to play.'), row(button('Make an account', () => void create(), 'main'), button('I have an account', () => signIn(), 'quiet'), ...(shelf.list().length ? [button('Put aside on this phone', aside, 'quiet')] : [])))
  }
  function unsafe() {
    page('Not on this page', p('This page cannot protect a password. Open the game at its own address, which begins with https.'), row(button('Close', close, 'main')))
  }
  return {
    ...s,
    /** The page to begin with. Asking again while something is on its way changes nothing. */
    open(name: AccountPage) {
      if (!busy) {
        if (name === 'create') void create()
        else if (name === 'signin') signIn()
        else if (name === 'which') void compare()
        else if (name === 'signedOut') signedOut()
        else if (name === 'shelf') aside()
        else mine()
      }
      s.show()
    },
    hide() {
      turn++
      // No password stays behind in the page.
      body.replaceChildren()
      typed.password = ''
      unkept = null
      s.hide()
    },
  }
}
