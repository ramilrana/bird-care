/** Shown once to everyone with a game. Before each upload that players will notice, change both: a new `id`, and at most 5 short lines. */
export const NEWS: { id: string; lines: string[] } = {
  id: '2027-01-02',
  lines: ['Buy a second dog, and wait for the hearts!', 'One pup at a time. It grows up slowly.', 'Your dogs talk, and love to be petted.', 'A hungry dog waits for you. It never dies.'],
}
/** What to tell someone who last saw the news of `seen`, or null when there is nothing new for them. */
export const newsFor = (seen: string | null, hasGame: boolean): string[] | null => (hasGame && seen !== NEWS.id ? NEWS.lines : null)

/** The window after Continue, or after the one before it is closed. */
export const afterStart = (x: { over: boolean; news: boolean; away: boolean }): 'over' | 'news' | 'away' | null => (x.over ? 'over' : x.news ? 'news' : x.away ? 'away' : null)
