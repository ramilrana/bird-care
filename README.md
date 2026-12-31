![Bird Care: feed, play and raise a happy bird family](public/icons/share.jpg)

# Bird Care

A realistic 3D bird-care game for phone and laptop. Feed, play with and clean your birds, raise their chicks, and grow one cage of lovebirds into a garden full of budgies, cockatiels, conures, African greys and macaws.

**[Play it here: bird-care-garden.pages.dev](https://bird-care-garden.pages.dev)**

| ![A lovebird](public/book/lovebird.webp) | ![A budgie](public/book/budgie.webp) | ![A cockatiel](public/book/cockatiel.webp) | ![A macaw](public/book/macaw.webp) |
|---|---|---|---|

## What you can do

- **Care for your birds.** Give them food and water, keep the cage clean, pet them and give every one a name.
- **Raise a family.** A happy pair lays eggs, and the chicks grow up. You can keep them or sell them.
- **Build your garden.** Coins buy more cages, aviaries, an incubator for new kinds of birds, and ten upgrades, such as a swing the birds really use.
- **Guard them.** Now and then a fox comes. Drive it off with your slingshot, or save up for a guard dog.
- **Learn.** The bird book has real care facts, each checked against a trusted source, and a quiz that pays coins.

## For parents

No advertisements, no purchases with real money, and no accounts. The game collects nothing about your child: the saved game stays on the device. The files here also hold a part for optional accounts. It is not switched on in the game.

## Run it on your own computer

You need [Node.js](https://nodejs.org) 24 or newer.

```
npm install
npm run dev
```

Then open http://localhost:5188.

| | Laptop | Phone |
|---|---|---|
| Walk | W A S D or arrow keys | Slide your left thumb |
| Look | Drag the mouse | Slide your right thumb |
| Open cage, shop or table | E, or the green button | The green button |
| Change view | V | View button |
| Shoot, while the fox is out | Space or click | Shoot button |

## How it is made

TypeScript and [three.js](https://threejs.org), built with Vite.

- `src/sim` holds the rules of the game, `src/world` draws them, `src/ui` has the windows, and `src/main.ts` joins them.
- All prices and rates are in `src/sim/config.ts`, and the facts of the bird book, with their sources, in `src/book`.
- `npm test` runs the tests, `npm run check` checks the types, and `npm run build` makes the files to publish.
- While developing, `/?practice` starts a practice game with 30,000 coins, `/look.html` shows the people, birds and eggs, and `/speed.html` measures how fast a phone draws the game.
- The tools named `prepare-…` need the original downloads, which are not kept here.

## May I use this?

You are welcome to look and to play. Please ask before you copy or change our own work: see [LICENSE](LICENSE). The parts made by others have their own licenses, listed in [CREDITS.md](CREDITS.md).

This project does not take pull requests.
