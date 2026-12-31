/** Every number that tunes the game. Rates are per game day. */
export const CONFIG = {
  dayMs: 2.5 * 60_000,
  start: { coins: 500, food: 10, water: 10, treats: 5, medicine: 1 },
  /** `maxBirds` counts eggs too. */
  cage: { capacity: 4, maxBirds: 6, maxDroppings: 10, /** Places along the wall. */ most: 6 },
  needs: {
    fall: 100,
    /** A bird at an open feeder regains this much, using one portion for every 100. */
    regain: 1000,
    happinessFall: 25,
    starving: 25,
    parched: 25,
    heal: 20,
  },
  play: { happiness: 30 },
  breeding: {
    layDays: 2,
    hatchDays: 1,
    growDays: 2,
    /** Both birds need this much wellbeing, and no single value under `minValue`. */
    minWellbeing: 60,
    minValue: 40,
    /** With both birds this happy, laying takes `happyTime` of the usual time. */
    happyAt: 80,
    happyTime: 0.8,
    fastestLayDays: 1.25,
    rareChance: 0.1,
    /** What a chick eats, compared with a grown bird. */
    chickAppetite: 0.5,
  },
  sickness: {
    /** Chances for each bird in a day: in a clean enough cage, and in the dirtiest. */
    base: 0.01,
    dirtiest: 0.2,
    cleanEnough: 50,
    /** Added when a cage mate is sick. */
    mate: 0.05,
    most: 0.95,
    /** Nobody falls sick this early in a game. */
    freeDays: 3,
    /** Without medicine, this many days of good care in a row. */
    recoverDays: 3,
    healthFall: 25,
    checksPerDay: 20,
  },
  /** Each of a dirty cage and an unhappy bird takes `fall` health a day, down to `floor`. */
  poorCare: { fall: 10, dirtyAt: 50, unhappyUnder: 40, floor: 30 },
  away: {
    /** Real time passes this many times slower for the birds. */
    slowdown: 30,
    /** At most this much of one absence counts: 12 and a half hours. */
    maxDays: 10,
    /** Hunger, thirst and boredom go this much slower still, so a full feeder lasts a pair through the night. */
    needPace: 0.25,
    needFloor: 40,
    happinessFloor: 40,
    /** Beyond this, droppings go into the basket. */
    floorDroppings: 4,
    graceDays: 0.8,
    minMsForGrace: 5 * 60_000,
  },
  prices: {
    food: { coins: 20, amount: 10 },
    water: { coins: 5, amount: 10 },
    treats: { coins: 10, amount: 5 },
    medicine: { coins: 60, amount: 1 },
    bones: { coins: 30, amount: 5 },
    dropping: 10,
    /** The second cage, the third, and so on. The second is cheap, so new players reach it sooner. */
    cages: [1000, 2000, 2500, 3000, 3500],
    aviary: 3500,
    incubator: 800,
    /** A rare color sells for this many times the price. */
    rareBonus: 1.5,
  },
  /** For each species: a pair of eggs to buy, and what an egg, a grown bird and a mate cost. */
  breeds: {
    lovebird: { eggs: null, egg: 100, bird: 300, mate: 400 },
    budgie: { eggs: 500, egg: 150, bird: 450, mate: 600 },
    cockatiel: { eggs: 850, egg: 250, bird: 700, mate: 950 },
    conure: { eggs: 1600, egg: 400, bird: 1200, mate: 1600 },
    africanGrey: { eggs: 2500, egg: 650, bird: 1900, mate: 2500 },
    macaw: { eggs: 3800, egg: 950, bird: 2800, mate: 3700 },
  },
  /** For one cage each. Shares of the same kind add up: of the joy lost, the chance of sickness, and the time to lay. */
  items: {
    feeder2: { coins: 100 },
    bottle2: { coins: 100 },
    ladder: { coins: 100, joy: 0.1 },
    shelf: { coins: 100, joy: 0.1 },
    swing: { coins: 150, joy: 0.15 },
    hoop: { coins: 150, joy: 0.15 },
    forage: { coins: 200, joy: 0.2 },
    bath: { coins: 250, sickness: 0.3 },
    covers: { coins: 300, sickness: 0.3 },
    nest2: { coins: 400, laying: 0.25 },
  },
  fox: {
    /** The first visit is at least this far into a game: 8 minutes. */
    firstDays: 3.2,
    /** Least and most between visits: 5 and 12 minutes. */
    everyDays: [2, 4.8],
    /** The bush shakes 10 seconds before. */
    warnDays: 1 / 15,
    /** It never takes longer than this to walk to the cage. */
    walkDays: 0.2,
    /** Two minutes at the cage before it takes a bird. */
    stayDays: 0.8,
    hits: 3,
    /** After an absence it keeps away for 2 minutes. */
    backDays: 0.8,
    /** A guarding dog needs 20 seconds. */
    dogDays: 2 / 15,
  },
  slingshot: {
    everySeconds: 0.6,
    /** Meters from the middle of the fox. Generous, so that a thumb on a small screen is good enough. */
    reach: 0.5,
  },
  dog: {
    coins: 4000,
    /** Half the price for a bought one, and what a dog brings that grew up here. */
    sells: 2000,
    bornSells: 1500,
    /** Two bought ones and one born here. */
    most: 3,
    /** Bones in the bowl for one dog, and for a family. */
    bowl: 5,
    familyBowl: 10,
    /** From full to starving with an empty bowl. */
    starveDays: 3,
    /** Hungrier than this, it does not chase the fox. */
    guardsAt: 40,
    awayFloor: 40,
    /** What a pup eats, compared with a grown dog. */
    pupEats: 0.5,
    /** Both parents need this much food for a pup, and this long: 10 minutes of play. */
    happyAt: 60,
    waitDays: 4,
    /** An hour of play, or 30 hours away. */
    growDays: 24,
  },
  quiz: { coins: 10, everyDays: 1 },
  /** A goal that was paid comes back after this long, 12 and a half minutes, so that quick ones cannot be done again and again for coins. */
  goals: { restDays: 5 },
  /** One for each calendar day, in turn. */
  gifts: [{ coins: 50 }, { food: 10 }, { treats: 5 }, { coins: 100 }, { medicine: 1 }, { water: 10 }, { coins: 200 }],
  /** For a new color, for the last of a species, and for the last of all. */
  album: { sticker: 100, species: 300, all: 2000 },
  /** What a touch adds, and how often in a game day. */
  petting: { happiness: 5, timesADay: 2 },
  help: { below: 20, food: 4, water: 4, treats: 2, everyDays: 1, mateEveryDays: 3 },
} as const
