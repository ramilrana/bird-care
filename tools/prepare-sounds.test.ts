import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { expect, test } from 'vitest'
import { SOUND_IDS, SOUNDS, filesOf, GARDEN } from '../src/sound/sounds'

const FOLDER = 'public/sounds'
const wanted = [...SOUND_IDS.flatMap(filesOf), GARDEN.file]

test('every sound the game plays is there, and nothing else', () => {
  expect(readdirSync(FOLDER).sort()).toEqual([...wanted].sort())
})
test('all sounds together are under 1 MB', () => {
  expect(wanted.reduce((sum, f) => sum + statSync(`${FOLDER}/${f}`).size, 0)).toBeLessThan(1_000_000)
})
test('no file is empty or something other than an MP3', () => {
  for (const f of wanted) {
    const b = readFileSync(`${FOLDER}/${f}`)
    expect(b.length, f).toBeGreaterThan(1500)
    expect(b.subarray(0, 3).toString() === 'ID3' || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0), f).toBe(true)
  }
})
/** Page and maker of each recording. These two may only be used with their maker's name and license. */
const RECORDINGS = [
  ['https://freesound.org/people/5ro4/sounds/701264/', '5ro4'],
  ['https://freesound.org/people/much_username/sounds/620381/', 'much_username'],
  ['https://bigsoundbank.com/cockatiel-parakeet-8-s2776.html', 'BigSoundBank'],
  ['https://freesound.org/people/samrad20/sounds/856994/', 'samrad20'],
  ['https://freesound.org/people/TheKingOfGeeks360/sounds/777593/', 'TheKingOfGeeks360'],
  ['https://freesound.org/people/TheKingOfGeeks360/sounds/879960/', 'TheKingOfGeeks360'],
  ['https://freesound.org/people/JonasTisell/sounds/730526/', 'Fernanda Tisell'],
  ['https://freesound.org/people/Setzilla/sounds/173208/', 'Setzilla'],
  ['https://bigsoundbank.com/barking-dog-3-s2955.html', 'BigSoundBank'],
  ['https://freesound.org/people/lwdickens/sounds/260634/', 'lwdickens'],
  ['https://freesound.org/people/olver/sounds/129280/', 'olver'],
  ['https://freesound.org/people/kostas_6/sounds/727956/', 'kostas_6'],
  ['https://freesound.org/people/Rudmer_Rotteveel/sounds/700353/', 'Rudmer_Rotteveel'],
  ['https://freesound.org/people/Nomagician/sounds/833630/', 'Nomagician'],
  ['https://freesound.org/people/nicStage/sounds/424463/', 'nicStage'],
  ['https://bigsoundbank.com/broom-s0024.html', 'BigSoundBank'],
]
const NAMED = ['Fernanda Tisell', 'nicStage']
test.each(RECORDINGS)('the credits name %s, its maker and its license', (page, maker) => {
  const row = readFileSync('CREDITS.md', 'utf8').split('\n').find((l) => l.includes(`(${page})`))
  expect(row).toContain(`by ${maker} |`)
  expect(row).toContain(NAMED.includes(maker) ? 'https://creativecommons.org/licenses/by/4.0/' : 'https://creativecommons.org/publicdomain/zero/1.0/')
})
test('the original recordings are not in the game', () => {
  expect(existsSync('public/sounds/2776.mp3')).toBe(false)
  expect(SOUNDS.lovebird.takes).toBeGreaterThan(1)
})
