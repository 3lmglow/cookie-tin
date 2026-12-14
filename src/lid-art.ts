import { CanvasTexture } from 'three'
import { cx, cy, radius, pack, postmark, round, christmas } from './form.ts'
import { accents } from './signet.ts'
import { lines } from './path.ts'
import type { Biscuit } from './recipe.ts'

// Spot plates, not display colours: brass, second ink, warm enamel and a
// small berry overprint. All drawings are in millimetres, positive Y down.
const foil = '#f00', ink = '#0f0', cream = '#00f', berry = '#0ff', ground = '#000'
const tau = Math.PI * 2

export function lidArt(biscuit: Biscuit, compact = false) {
  const note = pack.card
  const ocean = pack.finish === 'navy'
  const ballet = pack.scene === 'sugarplum'
  const dim = compact ? 1024 : 1536
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = dim
  const p = sheet.getContext('2d')!
  p.fillRect(0, 0, dim, dim)
  p.translate(dim / 2, dim / 2)
  const scale = dim / 192
  p.scale(scale, scale)
  p.lineCap = p.lineJoin = 'round'

  function trace(d: string, colour = foil, width = 0) {
    const path = new Path2D(d)
    if (width) {
      p.lineWidth = width
      p.strokeStyle = colour
      p.stroke(path)
    } else {
      p.fillStyle = colour
      p.fill(path)
    }
  }
  function dot(x: number, y: number, r: number, colour = foil) {
    p.beginPath()
    p.arc(x, y, r, 0, tau)
    p.fillStyle = colour
    p.fill()
  }
  function star(x: number, y: number, r: number, colour = foil) {
    p.save()
    p.translate(x, y)
    p.scale(r, r)
    trace('M0 -1 Q.1 -.13 .83 0 Q.1 .13 0 1 Q-.1 .13 -.83 0 Q-.1 -.13 0 -1', colour)
    p.restore()
  }
  function border(offset: number, width: number, dash = false) {
    const w = cx + radius - offset, h = cy + radius - offset
    p.beginPath()
    p.roundRect(-w, -h, w * 2, h * 2, radius - offset)
    p.lineWidth = width
    p.strokeStyle = foil
    if (dash) p.setLineDash([.05, 2.7])
    p.stroke()
    p.setLineDash([])
  }
  border(-1.4, .77)
  border(.1, .27)
  border(3, ballet ? 1.24 : .69, true)
  border(5.7, .36)
  if (!round) {
    // Four hand-tooled corner fans.
    for (const u of [-1, 1]) for (const v of [-1, 1]) {
      p.save()
      p.scale(u, v)
      p.translate(cx + radius - 9, cy + radius - 9)
      trace('M-30 0 H-15 Q-15 -14 0 -15 V-30', foil, .5)
      star(-5.5, -5.5, 4)
      if (christmas && !ballet) {
        p.translate(-14.6, -14.6)
        for (let i = 0; i < 6; i++) {
          trace('M0 0 V9 M-1.92 7.3 L0 5.2 L1.92 7.3', foil, .53)
          dot(0, 10.6, .62, cream)
          p.rotate(tau / 6)
        }
        dot(0, 0, 1.65, cream)
      } else {
        trace('M-13 -13 Q-15 -6 -22 -5 M-13 -13 Q-6 -15 -5 -22', foil, .43)
        trace('M-18 -12 Q-29 -15 -31 -4 Q-23 -3 -18 -12 M-12 -18 Q-15 -29 -4 -31 Q-3 -23 -12 -18', ink)
        star(-19, -19, 3)
        dot(-26, -8, 1); dot(-8, -26, 1)
      }
      p.restore()
    }
  }

  // A gilt cartouche, printed in the same four plates as the evergreen
  // wreath. The open centre leaves space for the maker's actual cutter.
  function scrollwork() {
    trace('M10 -57 C24 -55 29 -45 39 -38 C55 -27 47 -13 54 0 C47 13 55 27 39 38 C29 45 24 55 10 57',foil,.48)
    for (let i=-2; i<=2; i++) {
      p.save()
      p.rotate(i*.535)
      p.translate(57,0)
      for (const dir of [-1,1]) {
        p.save()
        p.scale(1,dir)
        trace('M-2 0 C-1 5 9 3 9 10 C9 16 1 16 2 11 C2 8 6 8 6 11',foil,.64)
        trace('M-2 1 C-9 7 -2 9 -2 14 Q-1 12 0 9 Q-3 8 -2 1',ink)
        trace('M-3.8 4 Q-7 9 -2.1 15 M0 5 Q-2 10 3 7 M11 7 Q15 12 9 16',foil,.38)
        trace('M2 3 Q6 -1 10 2 Q7 5 2 3',foil)
        dot(5.9,11,.89,ink)
        dot(8,6,.57,foil)
        p.restore()
      }
      trace('M-5 0 Q-1 -1 -1 -4 Q-1 -1 3 0 Q-1 1 -1 4 Q-1 1 -5 0',foil)
      dot(5.5,0,1.03,berry)
      dot(5.28,-.25,.36,ink)
      star(12,0,3,ink)
      p.restore()
    }
    trace('M6 -56 L8 -61 Q4 -56 0 -64 V-56Z',ink)
    trace('M0 -64 Q3 -56 8 -61 L6 -56 H0 M0 -53.8 H5.5',foil,.63)
    dot(8.35,-62.4,1.18,berry)
    dot(3,-57.25,.78,berry)
    for (let i=0;i<5;i++) dot(12+i*2.2,-55.8+i*.9,.73,ink)
  }

  function wreath() {
    p.strokeStyle = foil
    p.lineWidth = .55
    p.beginPath()
    p.arc(0, 0, 58, -1.28, 1.49)
    p.stroke()
    for (let i = 0; i < 17; i++) {
      p.save()
      p.rotate(-1.24 + i * .148)
      p.translate(58, 0)
      for (const dir of [1, -1]) {
        if (dir < 0 && i === 16) continue
        p.save()
        p.scale(dir, 1)
        if (christmas && i % 4 === 1 && dir > 0) {
          trace('M0 4 L6 0', foil, .53)
          for (const [x, y] of [[5.6, -1.6], [9.1, -.1], [6.1, 2.1]]) {
            dot(x, y, 1.82, berry)
            dot(x - .55, y - .48, .44, cream)
          }
        } else if (christmas && (i + dir) % 3 !== 0) {
          const sprig = (i + dir) % 2 ? ink : foil
          trace('M0 4 Q6 0 9 -5 M2 2 L3 -3 M4 1 L6 -5 M3 2 L8 2 M6 -1 L10 -1.5', sprig, .62)
        } else if (i % 5 === 2 && dir > 0) {
          trace('M0 4 Q4 3 7 -1 M3.8 2 Q8 0 9 4', foil, .42)
          dot(7, -1, 1.6, ocean ? cream : berry)
          dot(9.3, 3.8, 1.17, ocean ? ink : berry)
          dot(6.65, -1.38, .39, cream)
        } else if (ocean && dir < 0 && i % 3 === 0) {
          star(5, 0, 2.9, cream)
        } else {
          const colour = (i + (dir === 1 ? 0 : 1)) % 3 === 2 ? foil : ink
          trace('M0 4 Q2 -2 9 -4 Q8 2 0 4Z', colour)
          trace('M.8 3.2 Q5 0 7.3 -2.2', ground, .29)
        }
        p.restore()
      }
      p.restore()
    }
  }
  for (const flip of [-1, 1]) {
    p.save()
    p.scale(flip, 1)
    if (ballet) scrollwork()
    else wreath()
    // Negative spaces between the wreath and miniature portrait.
    if (accents.length) {
      // Undo the wreath mirror: monograms should never read backwards.
      p.save()
      p.translate(37, -15)
      p.scale(flip, 1)
      accents[(flip < 0 ? 0 : 1) % accents.length](p,0,0,5.55,foil,.66)
      p.restore()
    } else star(37, -15, 4)
    star(29, 6, 2.5, cream)
    star(32, -31, 2.1, ink); star(41, 10, 1.7)
    dot(30, -21, .8, cream); dot(38, -7, .59); dot(32, 11, .68)
    dot(26, -28, .68)
    trace('M2 57 C15 44 22 58 8 57 L2 57 M2 58 Q10 66 22 62 L18 66 L20 69 Q8 69 2 58Z', foil, .65)
    p.restore()
  }
  dot(0, 57.5, 3.1); dot(0, 57.5, 1.92, ground); dot(0, 57.5, 1.26, berry)
  if (ballet) {
    dot(0,-65.3,1.43,foil)
    dot(0,-65.3,.93,ink)
    star(0,-59.4,1.95,berry)
  } else {
    star(0, -60, 5.9)
    star(-8.5, -59, 2.05, cream); star(8.5, -59, 2.05, cream)
  }
  p.textAlign = 'center'
  p.textBaseline = 'middle'
  p.fillStyle = foil
  const custom = postmark !== (christmas ? 'CHRISTMAS EVE' : 'COOKIE TIN')
  const letters = Array.from(custom ? postmark : christmas ? 'MERRY CHRISTMAS' : 'COOKIE TIN')
  const family = custom ? 'TinLetter, Georgia, serif' : 'Georgia, serif'
  p.font = 'bold 10px ' + family
  const size = Math.min(custom ? 6.7 : christmas ? 4.85 : 5.65,
    10 * (59 - .42 * (letters.length - 1)) / letters.reduce((sum, ch) => sum + p.measureText(ch).width, 0))
  p.font = 'bold ' + size + 'px ' + family
  const advances = letters.map(ch => p.measureText(ch).width)
  const width = advances.reduce((a, b) => a + b)
  const tracking = Math.min(2.35, (59 - width) / Math.max(1, letters.length - 1))
  let cursor = -(width + tracking * (letters.length - 1)) / 2
  for (const [i, letter] of letters.entries()) {
    p.save()
    const arc = custom ? 44 : 42
    p.rotate((cursor + advances[i] / 2) / arc)
    p.fillText(letter, 0, -arc)
    cursor += advances[i] + tracking
    p.restore()
  }

  // Reuse the *actual cutter and its press* from this gift. A freely drawn
  // silhouette, rotation, tiny details and a selected emblem all travel together.
  const points = lines(biscuit.outline, true).map(([a]) => a)
  const xs = points.map(v => v.x), ys = points.map(v => v.y)
  const [l, t, r, b] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]
  const k = Math.min(52 / (r - l), 38 / (b - t))
  p.save()
  p.translate(0, -13)
  p.scale(k, k)
  p.translate(-(l + r) / 2, -(t + b) / 2)
  trace(biscuit.outline, foil, 4.4 / k)
  trace(biscuit.outline, ground, 3.1 / k)
  trace(biscuit.outline, cream, .72 / k)
  trace(biscuit.outline, cream)
  p.clip(new Path2D(biscuit.outline))
  for (const { d, width } of biscuit.stamps) trace(d, ground, Math.max(.47 / k, width * 1.04))
  p.restore()

  function text(value: string, y: number, size: number, span: number, family: string, colour: string) {
    p.fillStyle = colour
    p.font = size + 'px ' + family
    const metrics = p.measureText(value)
    const ratio = Math.min(1, span / Math.max(1, metrics.width))
    p.font = size * Math.max(.56, ratio) + 'px ' + family
    p.fillText(value, 0, y, span)
  }
  text(note.to, 22, 15, 74, 'TinLetter, Georgia, serif', foil)
  trace('M-21 33 H-4 M4 33 H21', foil, .35)
  star(0, 33, 2.55)
  text(note.from, 42, 7.5, 49, 'TinSignature, TinLetter, Georgia, serif', cream)
  const map = new CanvasTexture(sheet)
  map.anisotropy = 4
  return map
}
