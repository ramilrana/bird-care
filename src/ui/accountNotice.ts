import { MAKER, STORED } from '../account/stored'
import { h } from './dom'

/** The word for parents, and one for children, in a game with accounts. It has to be true: change it together with the server. */
export const accountNotice = (): HTMLElement[] => [
  h('p', {}, 'This game has no advertisements and no purchases with real money. Without an account it collects nothing about your child: the saved game, with the name that was typed, stays on this device.'),
  h('p', {}, 'An account is a choice, for which the game asks you first. Then this is kept on the internet, with Cloudflare, which may be outside your country:'),
  h('ul', {}, ...STORED.map((x) => h('li', {}, x))),
  h('p', {}, 'Other players cannot see it. The maker of the game can. The name your child typed in the game is not sent. Against guessing of passwords, a scrambled form of the internet address is kept for up to two days. When an account is made, the server looks at the country the call comes from, and does not keep it.'),
  h('p', {}, 'You can see what is kept, save all of it to a file, and delete it at any time: Settings, Keep my game online. An account that is not used for 12 months is deleted by itself. Copies for repairs, which Cloudflare keeps, are gone 7 days after that.'),
  ...(MAKER ? [h('p', {}, `Questions, or help with deleting an account: ${MAKER}`)] : []),
  h('h3', {}, 'For children'),
  h('p', {}, 'You can play without an account. If you want one, ask your parents. Make up a nickname, and never use your real name. Tell nobody your password but your parents.'),
]
