import { helpAvailable, type Supply } from '../sim/actions'
import { cageOffer, homeName } from '../sim/cages'
import { CONFIG } from '../sim/config'
import { BREEDS, type HomeKind } from '../sim/breeds'
import { dogOffer } from '../sim/dog'
import { eggOffer } from '../sim/incubator'
import { mateOffer } from '../sim/trade'
import { BREED_IDS, type Breed, type Dog, type GameState } from '../sim/types'
import { button, count, h, heading, rebuild, screen, setText } from './dom'

export interface SuppliesEvents {
  buy(item: Supply): void
  takeHelp(): void
  takeMate(cageId: string): void
  buyDog(sex: Dog['sex']): void
  buyCage(kind: HomeKind): void
  buyIncubator(): void
  buyEggs(breed: Breed): void
  close(): void
}
const ITEMS: [Supply, string, string][] = [
  ['food', 'Food', 'A pair eats 2 a day'],
  ['water', 'Water', 'A pair drinks 2 a day'],
  ['treats', 'Treats', 'Use one each time you play'],
  ['medicine', 'Medicine', 'Cures one sick bird'],
  ['bones', 'Bones', 'Your dog eats one a day'],
]
export function createSupplies(root: HTMLElement, on: SuppliesEvents) {
  const s = screen(root, 'shop', 'Shop', on.close)
  const coins = h('p', { class: 'coins' })
  const rows = ITEMS.map(([item, name, note]) => {
    const { coins: price, amount } = CONFIG.prices[item]
    const have = h('span', { class: 'note' })
    const buy = button(count(price, 'coin'), () => on.buy(item), 'main')
    buy.setAttribute('aria-label', `Buy ${amount} ${item} for ${count(price, 'coin')}`)
    buy.dataset.step = `buy:${item}`
    return { item, have, el: h('div', { class: 'item' }, h('div', {}, h('b', {}, `${name} (${amount})`), h('span', { class: 'note' }, note), have), buy) }
  })
  const help = button("Ask your neighbor for help. It's free.", on.takeHelp, 'help')
  help.hidden = true
  help.dataset.step = 'help'
  /** One row for each bird on its own. */
  const mates = h('div', { class: 'rows' })
  let lonely = ''
  const forSale = (step: string, name: string, note: string, act: () => void) => {
    const [title, about, buy] = [h('b', {}, name), h('span', { class: 'note' }, note), button('', act, 'main')]
    buy.dataset.step = `buy:${step}`
    return { title, about, buy, el: h('div', { class: 'item' }, h('div', {}, title, about), buy) }
  }
  const cageRow = forSale('cage', '', `Room for ${CONFIG.cage.maxBirds} birds of one kind`, () => on.buyCage('cage'))
  const aviaryRow = forSale('aviary', '', '', () => on.buyCage('aviary'))
  const incubator = forSale('incubator', 'An incubator', 'Hatches the eggs of new kinds of birds', on.buyIncubator)
  const price = (b: HTMLElement, what: string, coins: number) => {
    setText(b, count(coins, 'coin'))
    b.setAttribute('aria-label', `Buy ${what} for ${count(coins, 'coin')}`)
  }
  price(incubator.buy, 'an incubator', CONFIG.prices.incubator)
  const eggs = BREED_IDS.filter((id) => CONFIG.breeds[id].eggs !== null).map((id) => ({ id, ...forSale(`eggs:${id}`, `Two ${BREEDS[id].one} eggs`, '', () => on.buyEggs(id)) }))
  const dogs = (['male', 'female'] as const).map((sex) => ({ sex, ...forSale(`dog:${sex}`, `A ${sex} dog`, '', () => on.buyDog(sex)) }))
  for (const d of dogs) price(d.buy, `a ${d.sex} dog`, CONFIG.dog.coins)
  const bones = rows.find((r) => r.item === 'bones')!.el
  s.el.append(heading('Shop', on.close), coins, help, mates, ...rows.map((r) => r.el), cageRow.el, aviaryRow.el, incubator.el, ...eggs.map((e) => e.el), ...dogs.map((d) => d.el))
  return {
    ...s,
    update(state: GameState) {
      setText(coins, `You have ${count(state.coins, 'coin')}`)
      for (const r of rows) setText(r.have, `You have ${state.stock[r.item]}`)
      const next = cageOffer(state)
      if (next) {
        setText(cageRow.title, `Cage ${next.number}`)
        price(cageRow.buy, `cage ${next.number}`, next.coins)
      }
      const large = cageOffer(state, 'aviary')
      setText(aviaryRow.title, large ? `Aviary ${large.number}` : 'An aviary')
      setText(aviaryRow.about, large ? `Large. Room for ${CONFIG.cage.maxBirds} African greys or macaws` : 'There is no free place. Sell an empty one first.')
      if (large) price(aviaryRow.buy, `aviary ${large.number}`, large.coins)
      const offers: [HTMLElement, boolean][] = [
        [aviaryRow.buy, !!large],
        [cageRow.el, !!next],
        [incubator.el, !state.incubator],
        [help, !!helpAvailable(state)],
        [bones, state.dogs.length > 0],
      ]
      for (const e of eggs) {
        // Missing coins are no reason to hide the price.
        const { coins, reason } = eggOffer({ ...state, coins: Infinity }, e.id)
        price(e.buy, `two ${BREEDS[e.id].one} eggs`, coins)
        setText(e.about, reason || `One male, one female. Grown, each sells for ${count(CONFIG.breeds[e.id].bird, 'coin')}`)
        offers.push([e.buy, !reason])
      }
      const { sexes } = dogOffer(state)
      const mate = state.dogs.some((d) => d.born) ? null : state.dogs[0]
      for (const d of dogs) {
        setText(d.about, mate ? `${d.sex === 'male' ? 'He' : 'She'} and ${mate.name} can have a pup` : `Chases the fox away${state.dogs.length ? '' : ', and comes with a bed and a bowl'}`)
        offers.push([d.el, sexes.includes(d.sex)])
      }
      // When an offer goes, the rows below move up.
      if (offers.some(([el, on]) => el.hidden === on)) rebuild(s.el, () => offers.forEach(([el, on]) => (el.hidden = !on)))
      const alone = state.cages.flatMap((c) => {
        const offer = mateOffer(state, c.id)
        return offer ? [{ id: c.id, bird: c.birds[0], ...offer }] : []
      })
      const key = JSON.stringify([state.cages.length > 1, alone.map((a) => [a.id, a.bird.id, a.bird.name, a.price])])
      if (key === lonely) return
      lonely = key
      rebuild(s.el, () =>
        mates.replaceChildren(
          ...alone.map(({ id, bird, price: coins, gift }) => {
            const cost = count(coins, 'coin')
            const buy = gift ? button(`Your neighbor has a mate for ${bird.name}. It's free.`, () => on.takeMate(id), 'help') : button(cost, () => on.takeMate(id), 'main')
            buy.dataset.step = `mate:${id}`
            if (gift) return buy
            buy.setAttribute('aria-label', `Find a mate for ${bird.name} for ${cost}`)
            const where = state.cages.length > 1 ? `, ${homeName(id)}` : ''
            return h('div', { class: 'item' }, h('div', {}, h('b', {}, `A mate for ${bird.name}${where}`), h('span', { class: 'note' }, `A grown ${BREEDS[bird.breed].one}${BREEDS[bird.breed].colors.length > 1 ? ' in a common color' : ''}`)), buy)
          }),
        ),
      )
      mates.hidden = !alone.length
    },
  }
}
