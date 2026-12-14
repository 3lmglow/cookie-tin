import { height, printPocket, seal, width, type letterhead } from './card-art.ts'
import type { Card } from './gift-types.ts'
import './card.css'

function element<K extends keyof HTMLElementTagNameMap>(tag: K, name: string, text?: string) {
  const node = document.createElement(tag)
  node.className = name
  if (text !== undefined) node.textContent = text
  return node
}

function image(canvas: HTMLCanvasElement) {
  return 'url("' + canvas.toDataURL('image/webp', .89) + '")'
}

// The message stays as selectable native text. A modal dialog keeps wheel,
// tab and touch input on the page, not on the camera underneath it.
export function letter(card: Card, art: ReturnType<typeof letterhead>, front: HTMLCanvasElement, signet?: HTMLCanvasElement) {
  const dialog = element('dialog', 'tin-letter')
  dialog.setAttribute('aria-label', '贺卡')
  dialog.dataset.style = card.style
  dialog.style.setProperty('--ink', art.ink)
  const paper = element('div', 'letter-paper')
  const page = element('article', 'letter-page')
  page.tabIndex = 0
  page.autofocus = true
  const close = element('button', 'letter-close')
  close.type = 'button'
  close.setAttribute('aria-label', '收起贺卡')
  page.append(element('header', 'letter-to', card.to), element('div', 'letter-body', card.text),
    element('footer', 'letter-from', card.from))
  paper.append(page, close)
  dialog.append(paper)

  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const cover = element('div', 'letter-cover')
  cover.setAttribute('aria-hidden', 'true')
  function prepare() {
    dialog.style.setProperty('--fibres', image(art.grain))
    dialog.style.setProperty('--crest', image(art.head))
    if (art.foot) {
      dialog.dataset.season = 'christmas'
      dialog.style.setProperty('--sprig', image(art.foot))
    }
    dialog.style.setProperty('--front', image(front))
    if (signet) {
      dialog.style.setProperty('--pocket', image(printPocket(art)))
      const flap = element('div', 'letter-flap')
      const face = element('div', 'letter-flap-face')
      const wax = element('div', 'letter-wax')
      wax.style.backgroundImage = image(signet)
      wax.style.left = (seal.x - seal.size / 2) / width * 100 + '%'
      wax.style.top = (seal.y - seal.size / 2) / height * 100 + '%'
      wax.style.width = seal.size / width * 100 + '%'
      face.append(wax)
      flap.append(face)
      cover.append(flap)
    }
    dialog.append(cover)
    document.body.append(dialog)
  }
  function open(origin: DOMRect) {
    if (dialog.open) return
    if (!dialog.isConnected) prepare()
    dialog.showModal()
    page.scrollTop = 0
    const w = cover.offsetWidth || paper.offsetWidth
    const x = origin.x + origin.width / 2 - innerWidth / 2
    const y = origin.y + origin.height / 2 - innerHeight / 2
    const k = Math.max(.05, origin.width / w)
    const angle = y > innerHeight * .22 ? 8 : -10
    dialog.style.setProperty('--start', 'translate(' + x + 'px,' + y + 'px) rotate(' + angle + 'deg) scale(' + k + ')')
    return dialog
  }
  function dismiss() {
    if (!dialog.open || dialog.classList.contains('leaving')) return
    if (reduced.matches) return dialog.close()
    dialog.classList.add('leaving')
    setTimeout(() => {
      dialog.close()
      dialog.classList.remove('leaving')
    }, 180)
  }
  close.addEventListener('click', dismiss)
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss() })
  // A selection or swipe starting on the paper may end outside. Only
  // dismiss for a complete backdrop press, never the tail of another tap.
  let outside = false
  dialog.addEventListener('pointerdown', event => { outside = event.target === dialog })
  dialog.addEventListener('click', event => {
    if (outside && event.target === dialog) dismiss()
    outside = false
  })
  return { open, isOpen: () => dialog.open }
}
