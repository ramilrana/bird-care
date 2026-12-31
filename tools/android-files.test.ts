import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test } from 'vitest'
import { assetLinks, checkLinks, PACKAGE } from './android-files.mjs'
import { checkFiles, listFiles } from './offline-files.mjs'

const MARK = Array.from({ length: 32 }, (_, i) => (i * 7).toString(16).padStart(2, '0').toUpperCase()).join(':')
const folder = (files: Record<string, string>) => {
  const dir = mkdtempSync(join(tmpdir(), 'app-'))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}
const APP = { 'index.html': 'page', _redirects: '/.well-known/assetlinks.json /app/assetlinks.json 200\n', _headers: 'x', 'app/assetlinks.json': assetLinks(MARK), 'bird-care.apk': 'app' }

test('the proof file names the app and its key', () => {
  expect(JSON.parse(assetLinks(MARK))).toEqual([{ relation: ['delegate_permission/common.handle_all_urls'], target: { namespace: 'android_app', package_name: 'dev.pages.birdcaregarden', sha256_cert_fingerprints: [MARK] } }])
  expect(checkLinks(assetLinks(MARK))).toEqual([])
  expect(() => assetLinks('12:34')).toThrow()
})
test.each([
  ['the page of the game', '<!doctype html>'],
  ['nothing', '[]'],
  ['another app', assetLinks(MARK).replace(PACKAGE, 'com.other')],
  ['a mark cut short', assetLinks(MARK).replace(MARK, MARK.slice(0, 50))],
  ['another right', assetLinks(MARK).replace('handle_all_urls', 'get_login_creds')],
])('a proof file with %s is found out', (_, text) => expect(checkLinks(text)).toHaveLength(1))

test('the app and its proof may be published, and are not kept on phones', () => {
  expect(checkFiles(folder(APP))).toEqual([])
  expect(Object.keys(listFiles(folder(APP)))).toEqual([''])
})
test('an app without its proof, or with a wrong one, stops the build', () => {
  const { 'app/assetlinks.json': _, ...without } = APP
  expect(checkFiles(folder(without))).toHaveLength(1)
  expect(checkFiles(folder({ ...APP, 'app/assetlinks.json': '{}' }))).toHaveLength(1)
  expect(checkFiles(folder({ ...APP, _redirects: '/a /b 301' }))).toHaveLength(1)
})
test('the proof may go first, without the app', () => {
  const { 'bird-care.apk': _, ...first } = APP
  expect(checkFiles(folder(first))).toEqual([])
})
test('keys and other app files are never published', () => {
  for (const name of ['bird-care.keystore', 'app/key.jks', 'app/other.json', 'other.apk', 'app/bird-care.apk', 'bird-care.apk.idsig']) expect(checkFiles(folder({ ...APP, [name]: 'x' })), name).toHaveLength(1)
})
test('the website sends both in the right way', () => {
  expect(readFileSync('public/_redirects', 'utf8')).toMatch(/^\/\.well-known\/assetlinks\.json \/app\/assetlinks\.json 200$/m)
  const headers = readFileSync('public/_headers', 'utf8').replaceAll('\r', '')
  expect(headers).toContain('/bird-care.apk\n  Content-Type: application/vnd.android.package-archive')
  expect(headers).toContain('/.well-known/assetlinks.json\n  Content-Type: application/json')
})

test('the website names its app, so that the browser can tell who has it', () => {
  const { related_applications, prefer_related_applications } = JSON.parse(readFileSync('public/manifest.webmanifest', 'utf8'))
  expect(related_applications).toEqual([{ platform: 'play', id: PACKAGE }])
  // Otherwise the browser would no longer offer to install the game itself.
  expect(prefer_related_applications).toBeUndefined()
})
