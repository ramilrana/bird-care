// Writes CREDITS.md from the list the game itself shows. Run: node tools/write-credits.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const link = (text, url) => (url ? `[${text}](${url.startsWith('http') ? url : `public/${url}`})` : text)
export function creditsPage(credits) {
  const groups = [...new Set(credits.map((c) => c.group))]
  const row = (c) => `| ${c.what} | ${c.title ? `${link(`"${c.title}"`, c.url)} by ${c.by}` : c.by} | ${link(c.license, c.licenseUrl)} | ${c.changed ?? ''} |`
  return [
    '# Credits',
    '',
    'Made by `node tools/write-credits.mjs` from `src/credits/credits.json`, which the game shows under Settings, Credits. Change that list, not this page.',
    '',
    'The facts in the bird book are written in our own words. Each one names its source in `src/book/facts.json` and `src/book/questions.json`.',
    ...groups.flatMap((g) => ['', `## ${g}`, '', '| In the game | Made from | License | Changed |', '|---|---|---|---|', ...credits.filter((c) => c.group === g).map(row)]),
    '',
  ].join('\n')
}
if (process.argv[1]?.endsWith('write-credits.mjs')) writeFileSync('CREDITS.md', creditsPage(JSON.parse(readFileSync('src/credits/credits.json', 'utf8'))))
