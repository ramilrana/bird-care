import { h } from './dom'

/** Saves the rescue code as a picture, to be printed or kept elsewhere. */
export function saveCodePicture(nickname: string, code: string, address: string) {
  const c = h('canvas', { width: '900', height: '420' })
  const g = c.getContext('2d')
  if (!g) return
  g.fillStyle = '#fffdf5'
  g.fillRect(0, 0, 900, 420)
  g.strokeStyle = '#4f7a2b'
  g.lineWidth = 10
  g.strokeRect(14, 14, 872, 392)
  g.fillStyle = '#20241c'
  g.textAlign = 'center'
  const line = (text: string, y: number, font: string) => {
    g.font = font
    g.fillText(text, 450, y)
  }
  line('Bird Care: rescue code', 90, '600 40px system-ui, sans-serif')
  line(code, 200, '700 62px ui-monospace, Consolas, monospace')
  line(`Nickname: ${nickname}`, 275, '32px system-ui, sans-serif')
  line('For a forgotten password. Show it to nobody but your parents.', 330, '26px system-ui, sans-serif')
  line(address, 372, '24px system-ui, sans-serif')
  c.toBlob((blob) => {
    if (!blob) return
    const link = h('a', { download: 'bird-care-rescue-code.png', href: URL.createObjectURL(blob) })
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
  })
}
