import { CanvasTexture, RepeatWrapping } from 'three'
import { accents } from './signet.ts'
import { lines } from './path.ts'
import { christmas, postmark, round } from './form.ts'
import type { Pack } from './gift-types.ts'

// Base lacquer, second spot colour and reflected foil (sRGB).
export const glazes: Record<Pack['finish'], [number,number,number]> = {
  jade:      [0x164e41, 0xa5cda7, 0xffce83],
  navy:      [0x18345b, 0xa6cff0, 0xffda9d],
  cranberry: [0x78283a, 0xffc1ac, 0xffb875],
  ivory:     [0xecd9b3, 0x213e66, 0xc88640],
  rose:      [0xf0beca, 0x833454, 0xefaf76],
  violet:    [0x32214c, 0xc1acdf, 0xffcf85],
}

export const paleEnamel = (finish: Pack['finish']) => finish === 'ivory' || finish === 'rose'

// One panel per square face or per sixth of a circular tin. R = second
// colour + foil, G = foil. The seam bisects an identical die on both ends.
export function panel({ finish, card }: Pack) {
  const sheet = document.createElement('canvas')
  sheet.width = round ? 1024 : 2048
  sheet.height = 256
  const p = sheet.getContext('2d')!
  p.fillRect(0,0,sheet.width,sheet.height)
  const edge = round ? 46 : 77
  const nameplate = round ? 18 : 25
  const gold = '#fff', spot = '#f00'
  p.translate(sheet.width/2, sheet.height/2)
  p.scale(sheet.width/(2*edge), sheet.height/21)
  p.lineJoin = p.lineCap = 'round'

  function draw(d: string, ink = gold, width = 0) {
    if (width) {
      p.lineWidth = width
      p.strokeStyle = ink
      p.stroke(new Path2D(d))
    } else {
      p.fillStyle = ink
      p.fill(new Path2D(d))
    }
  }
  function dot(x: number, y: number, radius: number, ink = gold) {
    p.fillStyle = ink
    p.beginPath()
    p.arc(x,y,radius,0,Math.PI*2)
    p.fill()
  }
  function flourish() {
    if (christmas) {
      // Gold-lit firs travelling around the rim of the box.
      draw('M0 4 Q5 2 10 4 T20 4', gold, .36)
      draw('M6 -5 L3 -1 H4.5 L1.5 2 H10.5 L7.5 -1 H9 Z', spot)
      draw('M6 1 V4 M16 0 V4 M16 -3 L13 0 H14 L12 2 H20 L18 0 H19 Z', gold, .39)
      draw('M11 -6 L11.6 -4 L13 -3.6 L11.6 -3 L11 -1 L10.4 -3 L9 -3.6 L10.4 -4Z')
      dot(2, -3, .45); dot(17.5, -5, .54)
    } else if (finish === 'jade') {
      // A curling tea branch.
      draw('M0 3 C10 5 11 -5 20 -3',gold,.39)
      for (let i = 0; i < 5; ++i) {
        p.save()
        p.translate(3+i*3.2, 3.24*Math.cos((i+.1)*.76))
        p.rotate((i%2 ? .38 : -1.06) + .12*Math.cos(i))
        if (i===4) p.scale(.68,.68)
        draw('M0 0 Q2 -2.6 5.6 -.6 Q3.6 1.6 0 0Z', i%2 ? gold : spot)
        p.restore()
      }
      dot(2,-3,.68); dot(3.1,-4.5,.61); dot(18,3,.81)
    } else if (finish === 'navy') {
      // A night sky above three ripples.
      draw('M8 -6 L8.85 -3.5 11 -3 8.85 -2.4 8 .4 7.2 -2.4 5 -3 7.2 -3.5Z')
      draw('M16 -5 L16.5 -3.6 18 -3.1 16.5 -2.6 16 -1 15.5 -2.6 14 -3.1 15.5 -3.6Z',spot)
      dot(1.5,-2.2,.53); dot(12.2,-4.9,.34)
      for (let i=0; i<3; ++i) {
        draw('M0 1 Q2 -1 5 1 T10 1 T15 1 T20 1', i===1 ? gold : spot, .34)
        p.translate(0,1.72)
      }
    } else if (finish === 'cranberry') {
      // A roundel of five petals between ribbon knots.
      draw('M0 0 Q1 -4 5 -4 Q5 -1 0 0 M20 0 Q19 4 15 4 Q15 1 20 0')
      draw('M0 0 Q3 4 6 3 M20 0 Q17 -4 14 -3', gold, .35)
      p.translate(10,0)
      for (let i=0; i<5; ++i) {
        draw('M0 -1.35 C-3.9 -4 -1.3 -6.7 0 -5.1 C1.3 -6.7 3.9 -4 0 -1.35Z',spot)
        p.rotate(Math.PI*.4)
      }
      dot(0,0,.85)
    } else {
      // Cobalt fans on porcelain enamel.
      draw('M0 -3 Q9 -4 10 4 Q11 -4 20 -3 M0 -4.7 Q6 -4.9 8 -2 M12 -2 Q14 -4.9 20 -4.7',spot,.42)
      for (let i=0; i<7; ++i) {
        p.save()
        p.translate(10,4)
        p.rotate((i-3)*.41)
        draw('M0 0 Q-2 -4 0 -5.7 Q2 -4 0 0',i%2 ? gold : spot)
        p.restore()
      }
      dot(10,-4.24,.88); dot(2.5,2,.8,spot); dot(17.5,2,.8,spot)
    }
  }

  const outline = lines(card.emblem,true).map(([point])=>point)
  const xs = outline.map(v=>v.x), ys = outline.map(v=>v.y)
  const l=Math.min(...xs), r=Math.max(...xs), t=Math.min(...ys), b=Math.max(...ys)
  const fit = 7.8 / Math.max(r-l, b-t)
  const stamp = new Path2D(card.emblem)
  for (const side of [-1,1]) {
    p.save()
    p.translate(side*edge,0)
    p.lineWidth=.34
    p.strokeStyle=gold
    p.beginPath()
    p.arc(0,0,5.82,0,Math.PI*2)
    p.stroke()
    p.scale(fit,fit)
    p.translate(-(l+r)/2,-(t+b)/2)
    p.fillStyle=spot
    p.fill(stamp)
    p.restore()

    p.save()
    p.scale(side,1)
    p.translate(nameplate,0)
    draw('M-4 -5.3 H0 Q0 -3.1 2 -3.1 V3.1 Q0 3.1 0 5.3 H-4',gold,.32)
    dot(2,0,.66)
    const count = round ? 1 : 2
    const span = (edge-nameplate-11)/count
    for (let i=0; i<count; i++) {
      p.save()
      p.translate(4+i*span,0)
      p.scale(span/20,1)
      if (i === 0 && accents.length) {
        draw('M0 3 Q4 1 5 -2 M15 -2 Q16 1 20 3', gold, .32)
        dot(2, -1.6, .61, spot); dot(18, -1.6, .61, spot)
        p.translate(10,0)
        p.scale(side,1)
        accents[(side < 0 ? 2 : 3) % accents.length](p,0,0,5.1,gold,.56)
      } else flourish()
      p.restore()
    }
    p.restore()
  }
  for (const y of [-5.3,5.3]) {
    p.fillStyle=gold
    p.fillRect(4-nameplate,y-.16,2*nameplate-8,.32)
    dot(0,y,.7)
  }
  p.textAlign='center'
  p.textBaseline='middle'
  p.font='bold 6px TinLetter, serif'
  p.fillStyle = paleEnamel(finish) ? spot : gold
  p.fillText(postmark,.01,.36,2*nameplate-1)

  const map = new CanvasTexture(sheet)
  map.wrapS=RepeatWrapping
  map.anisotropy=4
  return map
}
