import {
  BoxGeometry, CanvasTexture, Group, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace,
} from 'three'
import type { Card, Pack } from './gift-types.ts'
import { noise } from './noise.ts'
import { height, letterhead, plate, printFace, seal, width } from './card-art.ts'
import { letter } from './card-letter.ts'

function painted(image: HTMLCanvasElement) {
  const map = new CanvasTexture(image)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return new MeshBasicMaterial({ map })
}

function shadow() {
  const p = plate(width + 16, height + 16, 6)
  p.fillStyle = '#371f10'
  for (const [blur, offset, alpha] of [[16, 6, .33], [6, 3, .52], [2, 1, .39]]) {
    p.shadowBlur = blur
    p.shadowOffsetX = offset
    p.shadowOffsetY = offset * .85
    p.shadowColor = 'rgba(49,22,12,' + alpha + ')'
    p.fillRect(8.35, 8.35, width - .7, height - .7)
  }
  const material = painted(p.canvas)
  material.transparent = true
  material.depthWrite = false
  const mesh = new Mesh(new PlaneGeometry(width + 16, height + 16), material)
  mesh.position.z = .08
  mesh.raycast = () => {}
  return mesh
}

function sheet(style: Card['style'], face: MeshBasicMaterial, under = false) {
  const fold = style === 'fold'
  const thick = style === 'seal' ? 1.22 : fold ? .66 : .77
  const shape = new BoxGeometry(width, height, thick, width, height, 1)
  const v = shape.attributes.position
  for (let i = 0; i < v.count; i++) {
    let x = v.getX(i), y = v.getY(i)
    // A shallow curl towards the corners, especially on the top leaf.
    const lift = (x / 47) ** 2 * (y / 32) ** 2 * (fold && !under ? .72 : .41)
    if (style === 'cotton') {
      if (Math.abs(x) === width / 2) x += noise(x, y * .83) * .47
      if (Math.abs(y) === height / 2) y += noise(x * .72, y) * .52
    }
    v.setXYZ(i, x, y, v.getZ(i) + thick / 2 + .16 + lift)
  }
  const edge = new MeshBasicMaterial({ color: fold && !under ? 0x422c21 : 0xb79671 })
  const bevel = new MeshBasicMaterial({ color: fold && !under ? 0x696045 : 0xe1c9a0 })
  const mesh = new Mesh(shape, [edge, bevel, bevel, edge, face, edge])
  if (under) mesh.position.set(.16, -.22, 0)
  else if (fold) mesh.position.z = thick + .06
  return mesh
}

// Press into a softened wax pellet. One height field gives the rim and
// gold tooling both their physical relief and their fine-scale reflections.
function wax({ stamp, blush }: ReturnType<typeof letterhead>) {
  const unit = 16, n = seal.size * unit
  const p = plate(seal.size, seal.size, unit)
  p.translate(13, 13)
  stamp(p, 0, 0, 6.55, 'white', .82)
  p.beginPath()
  p.arc(0, 0, 8.12, 0, Math.PI * 2)
  p.lineWidth = .21
  p.stroke()
  if (blush) {
    p.beginPath()
    p.arc(0, 0, 9.12, 0, Math.PI * 2)
    p.setLineDash([.12, Math.PI * 9.12 / 22 - .12])
    p.lineWidth = .53
    p.stroke()
  }
  const image = p.getImageData(0, 0, n, n)
  const pixels = image.data
  const surface = new Float32Array(n * n)
  for (let i = 0; i < n * n; i++) {
    const x = (i % n) / unit - 13, y = Math.floor(i / n) / unit - 13
    const d = Math.hypot(x, y)
    const r = d / (11.55 + .51 * noise(x * .19, y * .19) + .12 * noise(x * .53, y * .53))
    if (r < 1.026) {
      const ridge = Math.exp(-(((r - .856) * 17) ** 2))
      const ring = Math.exp(-(((d - 7.65) * 3) ** 2))
      // A narrow flat rim closes the relief against the paper, including
      // between grid vertices when the envelope is seen from the side.
      surface[i] = Math.max(.001, 2.22 + 1.04 * ridge + .32 * ring - 2.15 * r ** 21 + .12 * noise(x * .3, y * .3) + .23 * pixels[i * 4 + 3] / 255)
    }
  }
  for (let i = 0; i < n * n; i++) {
    if (!surface[i]) continue
    const a = (surface[i + 1] - surface[i - 1]) * unit / 2
    const b = (surface[i + n] - surface[i - n]) * unit / 2
    const len = Math.hypot(a, b, 1)
    const light = .58 + .52 * Math.max(0, (.58 * a + .44 * b + .62) / len) + .05 * noise(i % 64, i / 64)
    const gloss = 105 * Math.max(0, (.33 * a + .25 * b + .908) / len) ** 36
    const gilt = pixels[i * 4 + 3] / 255
    pixels[i * 4] = (blush ? 192 + 63 * gilt : 174 + 78 * gilt) * light + gloss
    pixels[i * 4 + 1] = (blush ? 77 + 147 * gilt : 36 + 168 * gilt) * light + gloss
    pixels[i * 4 + 2] = (blush ? 113 + 59 * gilt : 31 + 79 * gilt) * light + gloss
    pixels[i * 4 + 3] = 255
  }
  p.putImageData(image, 0, 0)
  const shape = new PlaneGeometry(seal.size, seal.size, 84, 84)
  const v = shape.attributes.position
  for (let i = 0; i < v.count; i++) {
    const x = (13 + v.getX(i)) * unit, y = (13 - v.getY(i)) * unit
    v.setZ(i, surface[Math.round(y) * n + Math.round(x)] || 0)
  }
  const material = painted(p.canvas)
  material.alphaTest = .46
  const mesh = new Mesh(shape, material)
  mesh.position.set(seal.x - width / 2, height / 2 - seal.y, 1.42)
  return { mesh, image: p.canvas }
}

export function stationery(card: Card, finish: Pack['finish']) {
  const group = new Group()
  const art = letterhead(card, finish)
  const cover = printFace(card, art)
  const signet = card.style === 'seal' ? wax(art) : undefined
  group.add(shadow())
  if (card.style === 'fold') group.add(sheet(card.style, new MeshBasicMaterial({ color: 0xfcf1d6 }), true))
  group.add(sheet(card.style, painted(cover)))
  if (signet) group.add(signet.mesh)
  return { group, ...letter(card, art, cover, signet?.image) }
}
