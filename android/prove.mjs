// After signing: checks the finished app, and only then puts it and its proof on the website. node android/prove.mjs
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { assetLinks, PACKAGE } from '../tools/android-files.mjs'

const TOOLS = process.env.ANDROID_TOOLS ?? join(homedir(), 'android-tools')
const [app = join(TOOLS, 'bird-care-signed.apk'), site = 'public'] = process.argv.slice(2)
const stop = (why) => {
  console.error(`STOP: ${why}. Nothing was put on the website.`)
  process.exit(1)
}
if (!existsSync(app)) stop('there is no signed app')
const run = (file, ...args) => execFileSync(join(TOOLS, file), args, { encoding: 'utf8' })
const signed = run('jdk/jdk-17.0.21.1+2/bin/java.exe', '-jar', join(TOOLS, 'sdk/build-tools/36.1.0/lib/apksigner.jar'), 'verify', '--print-certs', app)
const digest = signed.match(/certificate SHA-256 digest: ([0-9a-f]{64})/)?.[1]
if (!digest) stop('the key of the app could not be read')
const mark = digest.toUpperCase().match(/../g).join(':')
const links = assetLinks(mark)
const proof = join(site, 'app/assetlinks.json')
// Phones refuse an update with another key, and the app would lose its full screen.
if (existsSync(proof) && readFileSync(proof, 'utf8').replaceAll('\r', '') !== links) stop('this app was signed with another key than before')

const about = run('sdk/build-tools/36.1.0/aapt2.exe', 'dump', 'badging', app)
if (!about.includes(`package: name='${PACKAGE}'`)) stop('the app has another name')
const asks = [...about.matchAll(/uses-permission(?:-sdk-\d+)?: name='([^']+)'/g)].map((m) => m[1]).filter((p) => !p.startsWith(`${PACKAGE}.`))
const wrong = asks.filter((p) => !['android.permission.INTERNET', 'android.permission.ACCESS_NETWORK_STATE'].includes(p))
if (wrong.length) stop(`the app asks for ${wrong.join(', ')}`)

mkdirSync(join(site, 'app'), { recursive: true })
writeFileSync(proof, links)
copyFileSync(app, join(site, 'bird-care.apk'))
console.log(about.split('\n').filter((l) => /^(package|minSdk|targetSdk|application-label:)/.test(l)).join('\n'))
console.log(`Asks for: ${asks.join(', ') || 'nothing'}\nKey: ${mark}\nOn the website now: bird-care.apk and app/assetlinks.json`)
