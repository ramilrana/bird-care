// Cuts, levels and shrinks the chosen recordings into public/sounds. Needs ffmpeg. Run: node tools/prepare-sounds.mjs
import { spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, statSync } from 'node:fs'

const IN = 'assets-src/sounds'
const OUT = 'public/sounds'
const LOVEBIRD = '701264__5ro4__agapornis-chirping-2.wav'
const BUDGIE = '620381__much_username__budgie_chirp1.wav'
/** Name, recording, first and last second to keep, seconds to fade out, and other filters. */
const CUTS = [
  ['lovebird-1', LOVEBIRD, 0.9, 1.4, 0.1],
  ['lovebird-2', LOVEBIRD, 7.53, 7.95, 0.12],
  ['lovebird-3', LOVEBIRD, 4.49, 5.4, 0.12],
  ['lovebird-4', LOVEBIRD, 10.11, 11.16, 0.12],
  ['budgie-1', BUDGIE, 0.5, 1.45, 0.12],
  ['budgie-2', BUDGIE, 4.94, 6.35, 0.12],
  ['budgie-3', BUDGIE, 6.43, 7.65, 0.12],
  ['budgie-4', BUDGIE, 8.02, 9.15, 0.12],
  ['cockatiel-1', '2776.mp3', 1.87, 3.2, 0.15],
  ['cockatiel-2', '2776.mp3', 3.27, 4.52, 0.12],
  ['cockatiel-3', '2776.mp3', 4.54, 5.65, 0.15],
  ['conure', '856994__samrad20__parrot-tweet.m4a', 0, 1.02, 0.1],
  ['africanGrey', '777593__thekingofgeeks360__parrots-african-gray-whistle.wav', 0, 1.1, 0.08],
  ['macaw', '879960__thekingofgeeks360__parrots-blue-and-gold-macaw-squawk.wav', 0, 0.6, 0.06],
  ['chicks-1', '730526__jonastisell__baby-chick-chirp.wav', 0.14, 1.2, 0.1],
  ['chicks-2', '730526__jonastisell__baby-chick-chirp.wav', 1.18, 2.15, 0.1],
  ['fox', '173208__setzilla__foxbark2.wav', 0.45, 1.5, 0.12, 'highpass=f=250,afftdn=nr=20:nf=-45'],
  ['dog', '2955.mp3', 0.03, 1.8, 0.3],
  ['coins', '129280__olver__coins.wav', 16.25, 17.1, 0.2],
  ['food', '727956__kostas_6__dropping-seeds-on-metal-bowl.m4a', 1.1, 2.7, 0.5],
  ['water', '700353__rudmer_rotteveel__water-pouring-into-glass-bowl-02.wav', 0.24, 2.7, 0.5],
  ['clean', '0024.mp3', 0.4, 2.6, 0.2],
  ['chime', '833630__nomagician__success-sound-effect.mp3', 0, 2.6, 0.8],
  ['wings', '424463__nicstage__birdwingflap.wav', 0, 1.4, 0.4],
]
/** Aimed at in every file: the average level, and the highest point allowed. In dB. */
const LEVEL = -20
const PEAK = -1.5

const ffmpeg = (...args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-y', ...args], { encoding: 'utf8' })
  if (r.status !== 0) throw new Error(r.stderr)
  return r.stderr
}
/** The gain that brings a cut to the wanted level. */
const gainFor = (input, filter) => {
  const told = ffmpeg(...input, '-af', `${filter},volumedetect`, '-f', 'null', '-')
  const [mean, max] = ['mean_volume', 'max_volume'].map((k) => Number(told.match(new RegExp(`${k}: (-?[\\d.]+)`))[1]))
  return Math.min(LEVEL - mean, PEAK - max)
}
const mp3 = (name, rate) => ['-ac', '1', '-ar', '44100', '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', `${OUT}/${name}.mp3`]

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
for (const [name, file, from, to, fade, more] of CUTS) {
  const input = ['-ss', String(from), '-t', String(to - from), '-i', `${IN}/${file}`]
  const filter = ['aformat=sample_fmts=s16:channel_layouts=mono', more, 'afade=t=in:d=0.008', `afade=t=out:st=${(to - from - fade).toFixed(3)}:d=${fade}`].filter(Boolean).join(',')
  ffmpeg(...input, '-af', `${filter},volume=${gainFor(input, filter).toFixed(2)}dB`, ...mp3(name, '64k'))
}

// The garden repeats every 44 seconds. Its end is blended into what came before its start, and then
// half a second of the other end is added at each side, so that the jump is not heard: see GARDEN in src/sound/sounds.ts.
const [LOOP, BLEND, EDGE] = [44, 4, 0.5]
const garden = ['-ss', '36', '-t', String(LOOP + BLEND), '-i', `${IN}/260634__lwdickens__outdoor-winter-ambience-birds-light-wind-trees.wav`]
const wind = 'aformat=sample_fmts=s16:channel_layouts=mono:sample_rates=44100,highpass=f=120'
const gain = gainFor(garden, wind)
ffmpeg(
  ...garden,
  '-filter_complex',
  `[0]${wind},volume=${gain.toFixed(2)}dB,asplit=2[a][b];` +
    `[a]atrim=${BLEND}:${LOOP + BLEND},asetpts=PTS-STARTPTS[main];[b]atrim=0:${BLEND},asetpts=PTS-STARTPTS,afade=t=in:d=${BLEND}:curve=qsin,adelay=${(LOOP - BLEND) * 1000}[lead];` +
    `[main]afade=t=out:st=${LOOP - BLEND}:d=${BLEND}:curve=qsin[out];[out][lead]amix=inputs=2:normalize=0:duration=longest,atrim=0:${LOOP},asplit=3[x][y][z];` +
    `[x]atrim=${LOOP - EDGE}:${LOOP},asetpts=PTS-STARTPTS[before];[z]atrim=0:${EDGE},asetpts=PTS-STARTPTS[after];[before][y][after]concat=n=3:v=0:a=1[all]`,
  '-map',
  '[all]',
  ...mp3('garden', '64k'),
)
const names = [...CUTS.map(([n]) => n), 'garden']
console.log(`${names.length} files, ${Math.round(names.reduce((sum, n) => sum + statSync(`${OUT}/${n}.mp3`).size, 0) / 1000)} kB`)
