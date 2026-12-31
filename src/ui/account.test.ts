// @vitest-environment jsdom
import { beforeEach, expect, test, vi } from 'vitest'
import { newGame } from '../sim/newGame'
import type { GameState } from '../sim/types'
import type { Status } from '../account/sync'
import { createAccount, type AccountPage } from './account'
import { accountNotice } from './accountNotice'
import { createCredits } from './credits'

let root: HTMLElement
beforeEach(() => {
  document.body.innerHTML = '<div id="ui"></div>'
  root = document.querySelector('#ui')!
})
const nameOf = (b: Element) => b.getAttribute('aria-label') ?? b.textContent ?? ''
const all = (name: RegExp) => [...root.querySelectorAll('button')].filter((b) => !b.closest('[hidden]') && name.test(nameOf(b)))
const button = (name: RegExp) => {
  const found = all(name)
  if (found.length !== 1) throw new Error(`${found.length} buttons match ${name}: ${[...root.querySelectorAll('button')].map(nameOf)}`)
  return found[0]
}
const field = (label: RegExp) => [...root.querySelectorAll('label')].find((l) => label.test(l.textContent!))!.querySelector('input')!
const type = (label: RegExp, text: string) => {
  const box = field(label)
  box.value = text
  box.dispatchEvent(new Event('input', { bubbles: true }))
}
const soon = async () => {
  for (let i = 0; i < 12; i++) await Promise.resolve()
}
const text = () => root.textContent!
const online: GameState = { ...newGame('girl', 3), day: 11.2, coins: 4321 }
const setUp = (page: AccountPage, more: { status?: Status; state?: GameState | null; nick?: string | null } = {}) => {
  const state = more.state === undefined ? { ...newGame('girl', 3), playerName: 'Maria', day: 2.5, coins: 77 } : more.state
  const sync = {
    status: vi.fn(() => more.status ?? 'off'), nick: vi.fn(() => (more.nick === undefined ? null : more.nick)),
    create: vi.fn(async (): Promise<any> => null), look: vi.fn(async (): Promise<any> => ({ ok: true, online, same: false, mayUpload: true })), take: vi.fn(async (): Promise<any> => null),
    here: vi.fn(async (): Promise<any> => null), codeOpen: vi.fn(() => false), codeKept: vi.fn(), refused: vi.fn(() => false), everything: vi.fn(async (): Promise<any> => ({ all: 1 })),
    signOut: vi.fn(async (): Promise<any> => null), goAlone: vi.fn(), rescue: vi.fn(async (): Promise<any> => null), newPassword: vi.fn(async (): Promise<any> => null), newCode: vi.fn(async (): Promise<any> => null), remove: vi.fn(async (): Promise<any> => null),
    see: vi.fn(async (): Promise<any> => ({ ok: true, nick: 'blueowl22', made: 20000, used: 20010, agreed: 20000, copies: [{ kind: 'now', revision: 5, day: 20010, size: 4000 }, { kind: 'replaced', revision: 3, day: 20009, size: 3900 }] })),
    copies: vi.fn(async (): Promise<any> => [{ kind: 'replaced', revision: 3, day: 20009, size: 3900 }]),
    compare: vi.fn(async (): Promise<any> => ({ ok: true, online, same: !state, mayUpload: true })), choose: vi.fn(async (): Promise<any> => null), bringBack: vi.fn(async (): Promise<any> => null), fromShelf: vi.fn((): any => null),
  }
  const on = { close: vi.fn(), reload: vi.fn(), saveFile: vi.fn(), saveAll: vi.fn(), picture: vi.fn() }
  const shelf = { list: vi.fn(() => [{ id: 's1', at: Date.now(), nick: null, why: 'You chose the online game', day: 4, birds: 3, dogs: 0, coins: 900 }]), drop: vi.fn(() => true) }
  const keys = { makeKey: vi.fn(async (n: string, p: string) => `key:${n}:${p}`), makeCodeKey: vi.fn(async (n: string, c: string) => `code:${n}:${c}`), makeCode: vi.fn(() => 'ABCD-EFGH-JKLM-NPQR'), makeUid: vi.fn(() => 'uid1'), canProtect: () => true, sum: () => [7, 8] as [number, number] }
  const panel = createAccount(root, { sync: sync as any, shelf, keys, local: () => state, on })
  panel.open(page)
  return { sync, on, panel, keys, shelf }
}
const grownUp = () => {
  type(/7 × 8/, '56')
  root.querySelector<HTMLInputElement>('input[type=checkbox]')!.click()
  button(/^Next$/).click()
}

test('making an account: a grown-up, a nickname, a password, and the rescue code', async () => {
  const { sync, on, keys } = setUp('create')
  await soon()
  // What is kept is said before anything is asked.
  expect(text()).toMatch(/nickname/)
  expect(text()).toMatch(/names of birds and dogs/)
  expect(text()).toMatch(/12 months/)
  button(/^Next$/).click()
  expect(text()).toContain('7 × 8')
  expect(text()).toMatch(/not right|grown-up/i)
  grownUp()

  type(/Nickname/, 'Maria2015')
  button(/^Next$/).click()
  expect(text()).toContain('real name')
  button(/^Make one up$/).click()
  expect(field(/Nickname/).value).toMatch(/^[A-Z][a-z]+[A-Z][a-z]+\d\d$/)
  type(/Nickname/, 'BlueOwl22')
  button(/^Next$/).click()

  const box = field(/^Password/)
  expect(box.type).toBe('password')
  expect(box.autocomplete).toBe('new-password')
  button(/^Show$/).click()
  expect(box.type).toBe('text')
  type(/^Password/, 'short')
  button(/^Make my account$/).click()
  expect(text()).toContain('10 letters')
  type(/^Password/, 'kite-lemon-river')
  button(/^Make my account$/).click()
  await soon()
  expect(keys.makeKey).toHaveBeenCalledWith('blueowl22', 'kite-lemon-river')
  expect(sync.create).toHaveBeenCalledWith('blueowl22', 'key:blueowl22:kite-lemon-river', 'code:blueowl22:ABCD-EFGH-JKLM-NPQR', 'uid1')

  expect(text()).toContain('ABCD-EFGH-JKLM-NPQR')
  button(/^Save as a picture$/).click()
  expect(on.picture).toHaveBeenCalledWith('BlueOwl22', 'ABCD-EFGH-JKLM-NPQR')
  // It cannot be passed by without having looked at it.
  type(/last four/, 'XXXX')
  button(/^I have kept it$/).click()
  expect(on.close).not.toHaveBeenCalled()
  expect(sync.codeKept).not.toHaveBeenCalled()
  type(/last four/, 'npqr')
  button(/^I have kept it$/).click()
  expect(sync.codeKept).toHaveBeenCalled()
  expect(on.close).toHaveBeenCalled()
})
test('a nickname that is taken brings back to that page, with all that was typed', async () => {
  const { sync } = setUp('create')
  sync.create.mockResolvedValueOnce('taken')
  await soon()
  grownUp()
  type(/Nickname/, 'BlueOwl22')
  button(/^Next$/).click()
  type(/^Password/, 'kite-lemon-river')
  button(/^Make my account$/).click()
  await soon()
  expect(text()).toContain('Somebody has that nickname already')
  expect(field(/Nickname/).value).toBe('BlueOwl22')
})
test('from another country it says so kindly, before anything is typed', async () => {
  const { sync } = setUp('create')
  sync.here.mockResolvedValue('notHere')
  root.replaceChildren()
  const second = createAccount(root, { sync: sync as any, shelf: { list: () => [], drop: () => true }, keys: { canProtect: () => true, sum: () => [7, 8] } as any, local: () => null, on: {} as any })
  second.open('create')
  await soon()
  expect(text()).toContain('Accounts are only for players in the Philippines for now')
  expect(root.querySelector('input')).toBeNull()
})
const signIn = async () => {
  type(/Nickname/, ' BlueOwl22 ')
  type(/^Password/, 'kite-lemon-river')
  button(/^Sign in$/).click()
  await soon()
}
test('signing in shows both games, and only the choice signs in', async () => {
  const { sync, on } = setUp('signin')
  expect(field(/^Password/).autocomplete).toBe('current-password')
  await signIn()
  expect(sync.look).toHaveBeenCalledWith('blueowl22', 'key:blueowl22:kite-lemon-river')
  expect(sync.take).not.toHaveBeenCalled()
  expect(text()).toContain('Which game do you want?')
  expect(text()).toMatch(/On this phone.*Day 3.*77 coins/)
  expect(text()).toMatch(/Online.*Day 12.*4,321 coins/)
  expect(text()).toMatch(/other one is kept/)
  button(/^Take the online game$/).click()
  await soon()
  expect(sync.take).toHaveBeenCalledWith('blueowl22', 'key:blueowl22:kite-lemon-river', 'online')
  expect(on.reload).toHaveBeenCalled()
})
test('with nothing to choose it goes straight on, also for a game in its first day', async () => {
  for (const state of [null, { ...newGame('girl'), day: 0.6 }]) {
    const { sync, on } = setUp('signin', { state })
    if (!state) sync.look.mockResolvedValueOnce({ ok: true, online, same: true, mayUpload: true })
    await signIn()
    expect(sync.take).toHaveBeenCalledWith('blueowl22', expect.any(String), 'online')
    expect(on.reload).toHaveBeenCalled()
    root.replaceChildren()
  }
})
test('a game of another child cannot be chosen for this account', async () => {
  const { sync } = setUp('signin')
  sync.look.mockResolvedValueOnce({ ok: true, online, same: false, mayUpload: false })
  await signIn()
  expect(all(/^Keep the game of this phone$/)).toHaveLength(0)
  expect(text()).toContain('belongs to another account')
  button(/^Take the online game$/)
})
test.each([['wrong', /nickname or password is not right/], ['wait', /too many tries/i], ['offline', /no answer/i], ['update', /newer version/i]])('what went wrong is said in plain words: %s', async (why, words) => {
  const { sync } = setUp('signin')
  sync.look.mockResolvedValueOnce({ ok: false, why })
  await signIn()
  expect(text()).toMatch(words)
  // It can be tried again at once.
  expect(button(/^Sign in$/).hasAttribute('aria-disabled')).toBe(false)
})
test('while it works, a second press does nothing', async () => {
  const { sync } = setUp('signin')
  type(/Nickname/, 'BlueOwl22')
  type(/^Password/, 'kite-lemon-river')
  button(/^Sign in$/).click()
  expect(button(/^One moment/).getAttribute('aria-disabled')).toBe('true')
  button(/^One moment/).click()
  await soon()
  expect(sync.look).toHaveBeenCalledTimes(1)
})
test('a forgotten password is helped with the rescue code, and a new code is given', async () => {
  const { sync } = setUp('signin')
  button(/^I forgot my password$/).click()
  type(/Nickname/, 'BlueOwl22')
  type(/Rescue code/, 'abcd efgh jklm npq')
  type(/New password/, 'river-lemon-kite')
  button(/^Set the new password$/).click()
  await soon()
  expect(text()).toContain('16 letters and digits')
  type(/Rescue code/, 'abcd efgh jklm npqr')
  button(/^Set the new password$/).click()
  await soon()
  expect(sync.rescue).toHaveBeenCalledWith('blueowl22', 'code:blueowl22:ABCD-EFGH-JKLM-NPQR', 'key:blueowl22:river-lemon-kite', 'code:blueowl22:ABCD-EFGH-JKLM-NPQR')
  expect(text()).toContain('new rescue code')
  type(/last four/, 'NPQR')
  button(/^I have kept it$/).click()
  // This phone was not signed in, so the child does that now.
  button(/^Sign in$/)
})
test('on a phone that was signed out: play here, or without the account', () => {
  const { sync, on } = setUp('signedOut', { status: 'signedOut', nick: 'blueowl22' })
  expect(text()).toContain('This phone is signed out')
  button(/^Play without an account$/).click()
  expect(sync.goAlone).toHaveBeenCalled()
  expect(on.close).toHaveBeenCalled()
  root.replaceChildren()
  setUp('signedOut', { status: 'signedOut', nick: 'blueowl22' })
  button(/^Play it here$/).click()
  expect(field(/Nickname/).value).toBe('blueowl22')
})
test('two games that went different ways are shown, and either can be taken', async () => {
  const { sync, on } = setUp('which', { status: 'asks', nick: 'blueowl22' })
  await soon()
  button(/^Keep the game of this phone$/).click()
  await soon()
  expect(sync.choose).toHaveBeenCalledWith('here')
  expect(on.close).toHaveBeenCalled()
})
test('when the game of the phone is gone, the online one is offered', async () => {
  const { sync, on } = setUp('which', { status: 'asks', nick: 'blueowl22', state: null })
  await soon()
  expect(text()).toMatch(/Day 12/)
  expect(all(/^Keep the game of this phone$/)).toHaveLength(0)
  button(/^Take the online game$/).click()
  await soon()
  expect(sync.choose).toHaveBeenCalledWith('online')
  expect(on.reload).toHaveBeenCalled()
})
test('my account shows what is stored, and brings an earlier game back', async () => {
  const { sync, on } = setUp('mine', { status: 'sent', nick: 'blueowl22' })
  await soon()
  expect(text()).toContain('blueowl22')
  expect(text()).toMatch(/Your game is online/)
  button(/^What is stored$/).click()
  await soon()
  expect(text()).toMatch(/Made on.*2024/)
  button(/^Back$/).click()
  button(/^Earlier games$/).click()
  await soon()
  button(/^Bring back the game that was replaced/).click()
  await soon()
  // It asks first.
  expect(sync.bringBack).not.toHaveBeenCalled()
  button(/^Yes, bring it back$/).click()
  await soon()
  expect(sync.bringBack).toHaveBeenCalledWith(expect.objectContaining({ kind: 'replaced', revision: 3 }))
  expect(on.reload).toHaveBeenCalled()
})
test('deleting asks for the password, and says what stays', async () => {
  const { sync } = setUp('mine', { status: 'sent', nick: 'blueowl22' })
  await soon()
  button(/^Delete my account$/).click()
  expect(text()).toContain('The game on this phone stays')
  sync.remove.mockResolvedValueOnce('wrong')
  type(/^Password/, 'nonsense-word')
  button(/^Yes, delete it$/).click()
  await soon()
  expect(text()).toMatch(/password is not right/)
  type(/^Password/, 'kite-lemon-river')
  button(/^Yes, delete it$/).click()
  await soon()
  expect(sync.remove).toHaveBeenLastCalledWith('key:blueowl22:kite-lemon-river')
  expect(text()).toContain('Your account is deleted')
})
test('a new password and a new rescue code', async () => {
  const { sync } = setUp('mine', { status: 'sent', nick: 'blueowl22' })
  await soon()
  button(/^New password$/).click()
  type(/^Password now/, 'kite-lemon-river')
  type(/^New password/, 'river-lemon-kite')
  button(/^Change it$/).click()
  await soon()
  expect(sync.newPassword).toHaveBeenCalledWith('key:blueowl22:kite-lemon-river', 'key:blueowl22:river-lemon-kite')
  expect(text()).toContain('Your password is changed')
  button(/^New rescue code$/).click()
  type(/^Password/, 'river-lemon-kite')
  button(/^Give me a new code$/).click()
  await soon()
  expect(sync.newCode).toHaveBeenCalledWith('key:blueowl22:river-lemon-kite', 'code:blueowl22:ABCD-EFGH-JKLM-NPQR')
  expect(text()).toContain('ABCD-EFGH-JKLM-NPQR')
})
test('signing out sends first, and says why when it cannot', async () => {
  const { sync, on } = setUp('mine', { status: 'waiting', nick: 'blueowl22' })
  await soon()
  sync.signOut.mockResolvedValueOnce('unsent')
  button(/^Sign out$/).click()
  await soon()
  expect(text()).toMatch(/not all of your game is online yet/i)
  button(/^Sign out$/).click()
  await soon()
  expect(on.reload).toHaveBeenCalled()
})
test('games put aside on the phone can be taken back', async () => {
  const { sync, on } = setUp('shelf')
  expect(text()).toMatch(/Day 4, 3 birds, 900 coins/)
  button(/^Take back the game of day 4/).click()
  button(/^Yes, bring it back$/).click()
  await soon()
  expect(sync.fromShelf).toHaveBeenCalledWith('s1')
  expect(on.reload).toHaveBeenCalled()
})
test('on a page that did not come safely it does not ask for a password', () => {
  const { keys } = setUp('home')
  root.replaceChildren()
  const panel = createAccount(root, { sync: { status: () => 'off', nick: () => null } as any, shelf: { list: () => [], drop: () => true }, keys: { ...keys, canProtect: () => false }, local: () => null, on: { close: vi.fn(), reload: vi.fn(), saveFile: vi.fn(), saveAll: vi.fn(), picture: vi.fn() } })
  panel.open('signin')
  expect(root.querySelector('input')).toBeNull()
  expect(text()).toMatch(/cannot protect a password/)
})
test('nothing typed stays behind when the window is closed', () => {
  const { panel } = setUp('signin')
  type(/^Password/, 'kite-lemon-river')
  panel.hide()
  expect([...root.querySelectorAll('input')].map((i) => i.value).join('')).toBe('')
})
test('parents read what is true: with accounts and without', () => {
  createCredits(root, { back: vi.fn(), close: vi.fn() }, []).show()
  expect(text()).toContain('no accounts')
  root.replaceChildren()
  createCredits(root, { back: vi.fn(), close: vi.fn() }, [], accountNotice()).show()
  expect(text()).not.toContain('no accounts')
  expect(text()).toMatch(/without an account.*stays on this device/i)
  expect(text()).toMatch(/nickname.*rescue code.*12 months.*delete/is)
  expect(text()).toContain('For children')
})

// --- What the review found
const toPassword = async () => {
  await soon()
  grownUp()
  type(/Nickname/, 'BlueOwl22')
  button(/^Next$/).click()
  type(/^Password/, 'kite-lemon-river')
}
test('when an answer was lost and it is tried again, the code and the number stay the same', async () => {
  const { sync, keys } = setUp('create')
  let n = 0
  keys.makeCode.mockImplementation(() => `CODE-CODE-CODE-CDE${++n + 1}`)
  keys.makeUid.mockImplementation(() => `uid${n}`)
  sync.create.mockResolvedValueOnce('offline')
  await toPassword()
  button(/^Make my account$/).click()
  await soon()
  expect(text()).toMatch(/no answer/)
  button(/^Make my account$/).click()
  await soon()
  const [first, second] = sync.create.mock.calls as unknown[][]
  expect(second).toEqual(first)
  expect(text()).toContain('CODE-CODE-CODE-CDE2')
})
test('a rescue that is tried again asks for the same new code, and says what is wrong in its own words', async () => {
  const { sync, keys } = setUp('signin')
  let n = 1
  keys.makeCode.mockImplementation(() => `CODE-CODE-CODE-CDE${++n}`)
  button(/^I forgot my password$/).click()
  type(/Nickname/, 'BlueOwl22')
  type(/Rescue code/, 'abcd efgh jklm npqr')
  type(/New password/, 'river-lemon-kite')
  for (const why of ['offline', 'wrong', null]) {
    sync.rescue.mockResolvedValueOnce(why)
    button(/^Set the new password$/).click()
    await soon()
    if (why === 'wrong') expect(text()).toMatch(/rescue code is not right/)
  }
  expect(new Set((sync.rescue.mock.calls as unknown[][]).map((c) => c[3])).size).toBe(1)
  expect(text()).toContain('CODE-CODE-CODE-CDE2')
})
test('after a rescue the child chooses the game', async () => {
  const { sync } = setUp('signin')
  button(/^I forgot my password$/).click()
  type(/Nickname/, 'BlueOwl22')
  type(/Rescue code/, 'abcd efgh jklm npqr')
  type(/New password/, 'river-lemon-kite')
  button(/^Set the new password$/).click()
  await soon()
  sync.status.mockReturnValue('asks')
  type(/last four/, 'NPQR')
  button(/^I have kept it$/).click()
  await soon()
  expect(text()).toContain('Which game do you want?')
  // Neither answer has the keyboard on it.
  expect(document.activeElement!.tagName).toBe('H2')
})
test('a rescue code that was not kept is offered again', async () => {
  const { sync } = setUp('mine', { status: 'sent', nick: 'blueowl22' })
  sync.codeOpen.mockReturnValue(true)
  button(/^What is stored$/).click()
  await soon()
  button(/^Back$/).click()
  expect(text()).toMatch(/not kept your rescue code/)
  button(/^Get a rescue code$/).click()
  button(/^Give me a new code$/)
})
test('the rescue code itself has the focus, so that it is read out', async () => {
  setUp('create')
  await toPassword()
  button(/^Make my account$/).click()
  await soon()
  expect(document.activeElement!.textContent).toBe('ABCD-EFGH-JKLM-NPQR')
  expect(root.querySelector('[role=dialog]')!.getAttribute('aria-label')).toBe('Your rescue code')
})
test('all that is stored can be saved, and saving a game is confirmed', async () => {
  const { on } = setUp('mine', { status: 'sent', nick: 'blueowl22' })
  button(/^Save the game to a file$/).click()
  expect(on.saveFile).toHaveBeenCalled()
  expect(text()).toContain('in your downloads')
  button(/^What is stored$/).click()
  await soon()
  button(/^Save all of it to a file$/).click()
  await soon()
  expect(on.saveAll).toHaveBeenCalledWith({ all: 1 })
})
test('a game put aside can be thrown away, after a question', () => {
  const { shelf } = setUp('shelf')
  button(/^Throw away the game of day 4/).click()
  expect(shelf.drop).not.toHaveBeenCalled()
  button(/^Yes, throw it away$/).click()
  expect(shelf.drop).toHaveBeenCalledWith('s1')
})
