// The small file that proves that the Android app and the website belong together. Without it the app shows a browser bar.

/** The app is known by this name on every phone. It can never change. */
export const PACKAGE = 'dev.pages.birdcaregarden'
const RIGHT = 'delegate_permission/common.handle_all_urls'
const isMark = (x) => typeof x === 'string' && /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(x)

/** `mark` is the SHA-256 fingerprint of the key, which anyone may see. */
export function assetLinks(mark) {
  if (!isMark(mark)) throw new Error('That is not the SHA-256 fingerprint of a key')
  return `${JSON.stringify([{ relation: [RIGHT], target: { namespace: 'android_app', package_name: PACKAGE, sha256_cert_fingerprints: [mark] } }], null, 1)}\n`
}
/** What is wrong with a proof file, or an empty list. */
export function checkLinks(text) {
  try {
    const [link] = JSON.parse(text)
    const { target } = link
    if (link.relation.includes(RIGHT) && target.namespace === 'android_app' && target.package_name === PACKAGE && target.sha256_cert_fingerprints.every(isMark) && target.sha256_cert_fingerprints.length) return []
  } catch {
    // Said below.
  }
  return ['app/assetlinks.json does not prove that the app belongs to the website']
}
