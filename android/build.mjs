// Makes the Android app, not yet signed: node android/build.mjs. Signing is android/make-app.ps1, which the owner runs.
// The tools are not part of this project. They are a JDK, the Android SDK and Bubblewrap, in the folder ANDROID_TOOLS.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { PACKAGE } from '../tools/android-files.mjs'

const TOOLS = process.env.ANDROID_TOOLS ?? join(homedir(), 'android-tools')
const JAVA = join(TOOLS, 'jdk/jdk-17.0.21.1+2')
const SDK = join(TOOLS, 'sdk')
const PLACE = join(TOOLS, 'build')
const { TwaGenerator, TwaManifest, ConsoleLog } = createRequire(join(TOOLS, 'bubblewrap/package.json'))('@bubblewrap/core')

const manifest = new TwaManifest(JSON.parse(readFileSync('android/twa-manifest.json', 'utf8')))
if (manifest.packageId !== PACKAGE) throw new Error('The name of the app may never change')
const wrong = manifest.validate()
if (wrong) throw new Error(wrong)

// So that an older app is never signed by mistake.
for (const old of ['bird-care-unsigned.apk', 'bird-care-signed.apk', 'bird-care-version.txt']) rmSync(join(TOOLS, old), { force: true })
rmSync(PLACE, { recursive: true, force: true })
mkdirSync(PLACE, { recursive: true })
await new TwaGenerator().createTwaProject(PLACE, manifest, new ConsoleLog('app'))
copyFileSync('android/LauncherActivity.java', join(PLACE, 'app/src/main/java', ...PACKAGE.split('.'), 'LauncherActivity.java'))
// To see whether there is internet at the first start. Phones do not ask the player about this.
const xml = join(PLACE, 'app/src/main/AndroidManifest.xml')
const text = readFileSync(xml, 'utf8')
const withNet = text.replace('android:allowBackup="true"', 'android:allowBackup="false"').replace(/<application\b/, '<uses-permission android:name="android.permission.ACCESS_NETWORK_STATE"/>\n    <application')
// Only the garden itself opens in the app. A link to the app file must go to the browser, which can fetch it.
const done = withNet.replace(/(android:host="@string\/hostName")\s*\/>/, '$1 android:path="/" />')
if (done === withNet || !withNet.includes('ACCESS_NETWORK_STATE') || withNet.includes('allowBackup="true"')) throw new Error('The app template has changed')
writeFileSync(xml, done)

const env = { ...process.env, JAVA_HOME: JAVA, ANDROID_HOME: SDK, ANDROID_SDK_ROOT: SDK, GRADLE_USER_HOME: join(TOOLS, 'gradle'), PATH: `${join(JAVA, 'bin')};${process.env.PATH}` }
execFileSync('cmd.exe', ['/c', join(PLACE, 'gradlew.bat'), 'assembleRelease', '--no-daemon', '--console=plain', '-q'], { cwd: PLACE, env, stdio: 'inherit' })
execFileSync(join(SDK, 'build-tools/36.1.0/zipalign.exe'), ['-f', '-p', '4', join(PLACE, 'app/build/outputs/apk/release/app-release-unsigned.apk'), join(TOOLS, 'bird-care-unsigned.apk')])
writeFileSync(join(TOOLS, 'bird-care-version.txt'), `Bird Care ${manifest.appVersionName} (${manifest.appVersionCode})`)
console.log(`Made version ${manifest.appVersionName} (${manifest.appVersionCode}), ready to sign`)
