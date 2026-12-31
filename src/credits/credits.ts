import credits from './credits.json'

export interface Credit {
  group: string
  /** What it is in the game. */
  what: string
  /** What its maker calls it. */
  title?: string
  by: string
  url?: string
  license: string
  licenseUrl?: string
  changed?: string
  /** In `public`. A test checks that every model and sound belongs to a credit. */
  files?: string[]
}
/** The window in the game and CREDITS.md both come from this list. After a change run: node tools/write-credits.mjs */
export const CREDITS = credits as Credit[]
