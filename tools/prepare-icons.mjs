// Makes the icon of the game and the picture for shared links. Run: node tools/prepare-icons.mjs lovebird (or budgie, or macaw)
import { statSync } from 'node:fs'
import sharp from 'sharp'

/** Where the head is in each 640x640 picture: left, top and size of the part to keep. */
const PARTS = { lovebird: [118, 62, 510], budgie: [122, 104, 480], macaw: [140, 124, 460] }
const name = process.argv[2] ?? 'lovebird'
const part = PARTS[name]
if (!part) throw new Error(`Choose one of: ${Object.keys(PARTS).join(', ')}`)
const [left, top, size] = part
const bird = await sharp(`assets-src/icons/${name}.webp`).extract({ left, top, width: size, height: size }).toBuffer()
const out = process.argv[3] ?? 'public/icons'
for (const px of [180, 192, 512]) await sharp(bird).resize(px, px).png({ palette: true, quality: 90 }).toFile(`${out}/icon-${px}.png`)

const round = Buffer.from('<svg width="330" height="330"><circle cx="165" cy="165" r="165"/></svg>')
const face = await sharp(bird).resize(330, 330).composite([{ input: round, blend: 'dest-in' }]).png().toBuffer()
const words = Buffer.from(`<svg width="1200" height="630" font-family="Segoe UI, Arial, sans-serif" fill="#f4f1e8">
  <rect x="60" y="150" width="1080" height="330" rx="165" fill="#161a14" fill-opacity="0.88"/>
  <text x="430" y="305" font-size="92" font-weight="700">Bird Care</text>
  <text x="432" y="375" font-size="38">Feed, play and raise a happy bird family</text>
</svg>`)
await sharp('public/book/garden.webp').resize(1200, 630, { fit: 'cover' }).composite([{ input: words }, { input: face, left: 60, top: 150 }]).jpeg({ quality: 82 }).toFile(`${out}/share.jpg`)
for (const f of ['icon-180.png', 'icon-192.png', 'icon-512.png', 'share.jpg']) console.log(f, Math.round(statSync(`${out}/${f}`).size / 1000), 'kB')
