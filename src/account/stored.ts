/** What is kept online with an account, for the page of the grown-up and for parents. It has to be true: see server/schema.sql. */
export const STORED = [
  'The made-up nickname.',
  'The password, the rescue code and a key for the phone, only in a scrambled form that is made so that it cannot be turned back.',
  'The saved game, with the names of birds and dogs, and some earlier copies.',
  'The days on which the account was made and last used, and on which a grown-up agreed, and technical numbers that keep the copies in order.',
]
/** Who makes the game, and how parents can reach them. The owner has to fill it in: without it no game with accounts can be built for real players. */
export const MAKER = ''
