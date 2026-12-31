import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { Plugin } from 'vite'
import { defineConfig } from 'vitest/config'
import { MAKER } from './src/account/stored.ts'
import { accountsProblem, checkFiles, outDir, writeWorker } from './tools/offline-files.mjs'

/** Keeps results sent by speed.html. Only the development server has this. */
const speedReports: Plugin = {
  name: 'speed-reports',
  apply: 'serve',
  configureServer(server) {
    server.middlewares.use('/speed-report', (req, res) => {
      const done = (code: number) => {
        res.statusCode = code
        res.end()
      }
      if (req.method !== 'POST') return done(405)
      let text = ''
      req.on('data', (part) => {
        text += part
        if (text.length > 100_000) req.destroy()
      })
      req.on('end', () => {
        try {
          const report = JSON.stringify(JSON.parse(text), null, 1)
          mkdirSync('.superpowers/speed', { recursive: true })
          writeFileSync(`.superpowers/speed/${Date.now()}.json`, report)
          done(204)
        } catch {
          done(400)
        }
      })
    })
  },
}

/** The address the game is published at, such as https://example.pages.dev. Pictures for shared links need it in full. */
const site = process.env.SITE_URL?.replace(/\/$/, '')
/** The server for accounts. Without it the game has none, and no trace of them. */
const accounts = process.env.ACCOUNTS_URL ?? ''
const problem = accountsProblem(process.env, MAKER)
if (problem) throw new Error(problem)
const out = outDir(process.env)
const publishing: Plugin = {
  name: 'publishing',
  apply: 'build',
  transformIndexHtml: () => (site ? [{ tag: 'meta', attrs: { property: 'og:image', content: `${site}/icons/share.jpg` } }, { tag: 'meta', attrs: { property: 'og:url', content: `${site}/` } }] : []),
  closeBundle() {
    const wrong = checkFiles(out, !!accounts)
    if (wrong.length) {
      // So that it cannot be uploaded by mistake.
      rmSync(out, { recursive: true, force: true })
      throw new Error(wrong.join('\n'))
    }
    writeWorker(out)
    if (!site) console.warn('\nNot for publishing: build with SITE_URL set to the address of the game, or shared links show no picture.')
  },
}

export default defineConfig({
  // The original models may not be handed on, not even over the home network.
  server: { port: 5188, strictPort: true, fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/assets-src/**'] } },
  build: { outDir: out },
  define: { __ACCOUNTS__: JSON.stringify(accounts) },
  plugins: [speedReports, publishing],
  test: { include: ['src/**/*.test.ts', 'tools/**/*.test.ts', 'server/**/*.test.ts'] },
})
