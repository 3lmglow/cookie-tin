import { CanvasTexture, Vector2 } from 'three'
import { accents, die } from './signet.ts'
import { pack } from './form.ts'

// Find the biggest legible setting INSIDE the actual foot, not its bounding
// box. A column-height histogram enumerates the maximal rectangles in O(n²).
// Work in the reader's orientation: a turn about Y reverses the local X axis.
export function underside(rim: Vector2[], centre: Vector2, span: number, secret?: string | null) {
  const n = 112
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = n
  const p = sheet.getContext('2d')!
  const path = new Path2D()
  for (const v of rim) path.lineTo(n * (.5 - (v.x-centre.x)/span), n * (.5 - (v.y-centre.y)/span))
  path.closePath()
  p.fill(path)
  p.globalCompositeOperation = 'destination-out'
  p.lineWidth = 2 * n / span
  p.stroke(path)
  const mask = p.getImageData(0,0,n,n).data

  // Honour explicit breaks and balance the remaining lines for this shape.
  // Retain graphemes (including joined emoji) when wrapping a longer message.
  const segmenter = typeof Intl.Segmenter === 'function' && new Intl.Segmenter()
  const paragraphs = (secret ?? '').split('\n').map(line => segmenter ?
    Array.from(segmenter.segment(line), s => s.segment) : [...line])
  p.font = '64px TinLetter, serif'
  const variants = []
  for (let count = Math.max(1,...paragraphs.map(line => line.length)); count >= 1; count--) {
    const rows: string[] = []
    for (const line of paragraphs) {
      if (!line.length) rows.push('')
      const size = Math.ceil(line.length / Math.ceil(line.length / count))
      for (let j = 0; j < line.length; j += size) rows.push(line.slice(j,j+size).join(''))
    }
    const width = Math.max(...rows.map(row => p.measureText(row).width / 64))
    variants.push({ rows, width: Math.max(1, width), height: rows.length * 1.28 })
  }
  const columns = new Uint8Array(n+1)
  let x = 0, y = 0, font = 0, score = 0, lines: string[] = []
  for (let row = 0; row < n; row++) {
    const stack = [-1]
    for (let i = 0; i <= n; i++) {
      columns[i] = i < n && mask[4*(row*n+i)+3] === 255 ? columns[i]+1 : 0
      while (stack.length > 1 && columns[stack.at(-1)!] > columns[i]) {
        const h = columns[stack.pop()!], left = stack.at(-1)! + 1, w = i-left
        const cx = (i+left)/2, cy = row + 1 - h/2
        const central = 1 - .22 * Math.hypot(cx/n-.5,cy/n-.5)
        for (const variant of variants) {
          const size = Math.min(w / variant.width, h / variant.height, n * .136)
          const merit = central * size / (1 + .047*variant.rows.length)
          if (merit <= score) continue
          score = merit
          font = size
          lines = variant.rows
          x = cx
          y = cy
        }
      }
      stack.push(i)
    }
  }
  const dim = 1024
  sheet.width = sheet.height = dim
  p.scale(dim/n,dim/n)
  p.clip(path)
  if (secret) {
    font *= .88
    p.fillStyle = p.strokeStyle = '#fff'
    p.lineJoin = 'round'
    p.textAlign = 'center'
    p.textBaseline = 'middle'
    p.font = font + 'px TinLetter, serif'
    p.lineWidth = font * .021
    for (const [i,line] of lines.entries()) {
      const cy = y + (i - (lines.length-1)/2) * font * 1.28
      p.strokeText(line,x,cy)
      p.fillText(line,x,cy)
    }
  } else {
    // A small baker's seal rather than inventing a message for a blank back.
    const mark = accents[0] ?? die(pack.card.emblem)
    p.globalAlpha = .64
    mark(p,x,y,font*.31,'#fff',font*.046)
    p.beginPath()
    p.arc(x,y,font*.45,0,2*Math.PI)
    p.strokeStyle = '#fff'
    p.lineWidth = font*.024
    p.stroke()
  }
  return { texture: new CanvasTexture(sheet), letterSize: font/n }
}
