import { h, setText } from './dom'

interface Message {
  text: string
  bad: boolean
  ms: number
}
/** Messages shown this long or longer are big news, and are not replaced before they can be read. */
const BIG = 6000
const READ_MS = 2500

/** Short messages that fade by themselves. */
export function createToast(root: HTMLElement) {
  const el = h('div', { class: 'toast', role: 'status' })
  root.append(el)
  let timer: ReturnType<typeof setTimeout> | undefined
  let current: (Message & { at: number }) | null = null
  let waiting: Message[] = []
  let held = false

  const end = () => {
    current = null
    el.classList.remove('on')
  }
  const put = (m: Message) => {
    current = { ...m, at: Date.now() }
    setText(el, m.text)
    el.classList.toggle('bad', m.bad)
    el.classList.add('on')
    clearTimeout(timer)
    timer = setTimeout(end, m.ms)
  }
  const next = () => {
    const m = waiting.shift()
    if (!m) return
    put(m)
    if (waiting.length) {
      clearTimeout(timer)
      timer = setTimeout(next, m.ms >= BIG ? READ_MS : 1200)
    }
  }
  return {
    show(text: string, bad = false, ms = 3200) {
      const m = { text, bad, ms }
      if (held) return void waiting.push(m)
      const left = current && current.ms >= BIG ? READ_MS - (Date.now() - current.at) : 0
      if (left <= 0 && !waiting.length) return put(m)
      // Of small messages only the latest matters; big news all waits its turn.
      waiting = [...waiting.filter((w) => w.ms >= BIG), m]
      clearTimeout(timer)
      timer = setTimeout(next, Math.max(0, left))
    },
    /** Out of the way while the player reads. Big news not yet read comes back afterwards. */
    hold(on: boolean) {
      if (on === held) return
      held = on
      if (!on) return next()
      clearTimeout(timer)
      waiting = waiting.filter((w) => w.ms >= BIG)
      if (current && current.ms >= BIG && Date.now() - current.at < READ_MS) waiting.unshift(current)
      end()
    },
  }
}
