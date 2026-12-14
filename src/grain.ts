import { DataTexture, LinearFilter, LinearMipmapLinearFilter, RepeatWrapping } from 'three'
import { clamp, noise, random, smooth } from './noise.ts'
import { doughs, type Dough } from './recipe.ts'

// A repeatable relief tile, 24 mm square. RG = gradient, B = fine-scale
// albedo / occlusion, A = light flour flecks or dark leaf fragments.
export function crumb(dough: Dough, compact = false) {
  const tea = dough === 'matcha'
  const next = random(doughs[dough].seed)
  const mealy = dough === 'purplePotato'
  const fineCrumb = tea || mealy
  const pitRatio = tea ? .57 : dough === 'cocoa' || dough === 'redVelvet' ? .62 : .48
  const size = compact ? 384 : (tea || dough === 'butter' ? 512 : 448)
  const count = size * size, pixels = size / 24, scale = size / 768
  const relief = new Float32Array(count)
  const value = new Float32Array(count)
  const fleck = new Float32Array(count)
  const idx = (x: number, y: number) => ((y + size) % size) * size + (x + size) % size

  // Crossfade only a margin at the join so broad patches don't have a grid.
  function tile(x: number, y: number, frequency: number) {
    const u = x * frequency / scale, v = y * frequency / scale, offset = frequency * size / scale
    const fx = smooth((x - 0.84 * size) / (0.16 * size))
    const fy = smooth((y - 0.84 * size) / (0.16 * size))
    const a = noise(u, v) * (1 - fx) + (fx === 0 ? 0 : fx * noise(u - offset, v))
    if (!fy) return a
    const b = noise(u, v - offset) * (1 - fx) + (fx === 0 ? 0 : fx * noise(u - offset, v - offset))
    return a + (b - a) * fy
  }
  for (let y = 0, i = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x, ++i) {
      const large = tile(x, y, 0.008)
      const medium = tile(x, y, 0.034)
      const fine = tile(x, y, 0.098)
      const dust = tile(x, y, 0.249)
      const grain = next() - 0.5
      relief[i] = (large * 0.035 + medium * 0.026 + fine * 0.015 + dust * 0.006 + grain * 0.008)
        * (tea ? 1.24 : 1)
      value[i] = 0.5 + large * 0.026 + medium * 0.023 + fine * 0.033 + dust * 0.044 + grain * 0.065
      fleck[i] = 0.5 + 0.09 * large
    }
  }

  // Negative bubbles have an uneven raised ring; positive grains are
  // flattened lumps of dough or sugar. Warp each by the pre-existing crumb.
  function grain(cx: number, cy: number, r: number, squash: number, amount: number, tint: number) {
    const turn = next() * Math.PI
    const c = Math.cos(turn), s = Math.sin(turn)
    r *= scale
    const pad = Math.ceil(r * 1.38)
    for (let y = Math.floor(cy) - pad; y <= cy + pad; y++) {
      for (let x = Math.floor(cx) - pad; x <= cx + pad; x++) {
        const i = idx(x, y), dx = (x - cx) / r, dy = (y - cy) / r
        const a = (dx * c + dy * s), b = (dx * s - dy * c) / squash
        const q = Math.sqrt(a * a + b * b) + (value[i] - 0.5) * 0.97
        if (q > 1.27) continue
        const pit = 1 - smooth((q - 0.18) / 0.88)
        const ridge = amount < 0 ? Math.max(0, 1 - Math.abs(q - 0.88) * 3.5) : 0
        relief[i] += (pit - ridge * 0.16) * amount * r / pixels
        value[i] += amount * (pit * (amount < 0 ? 0.23 : 0.18) - ridge * 0.042)
        fleck[i] += pit * tint
      }
    }
  }
  const density = compact ? 0.65 : 0.85
  // Multiple size populations instead of white or black pixel noise.
  for (let i = 0; i < Math.round((fineCrumb ? 7350 : 4920) * density); i++) {
    const x = next() * size, y = next() * size
    const sizeBias = next() ** 4
    const r = (1.4 + 5.3 * sizeBias) * (fineCrumb ? 0.84 : 1)
    const pit = next() < pitRatio
    grain(x, y, r, 0.45 + next() * 0.55, pit ? -0.25 - next() * 0.42 : 0.12 + next() * 0.23,
      pit ? -0.035 : 0.08 + next() * 0.28)
  }
  for (let i = 0; i < Math.round((tea ? 77 : 66) * density); i++) {
    const x = next() * size, y = next() * size, r = 3.8 + next() ** 2 * 10
    for (let l = 0; l < 4; l++) {
      grain(x + (next() - 0.5) * r, y + (next() - 0.5) * r, (0.35 + 0.5 * next()) * r,
        0.5 + 0.4 * next(), -0.19 - next() * 0.25, -0.015)
    }
  }
  // A little dried fruit embedded in the dough, or pale starchy flecks.
  if (dough === 'strawberry' || mealy) {
    for (let i = 0; i < Math.round((mealy ? 490 : 180) * density); i++) {
      grain(next() * size, next() * size, 3 + (mealy ? 4 : 8) * next(),
        .28 + .47 * next(), mealy ? .10 : -.13, mealy ? .32 : -.54)
    }
  }
  if (dough === 'sesame') {
    for (let i = 0; i < 302; i++) {
      grain(next() * size, next() * size, 5 + 14 * next(), .31 + .43 * next(), -.22, -.69)
    }
  }
  if (tea || dough === 'pistachio') {
    for (let i = 0; i < Math.round(1080 * density); i++) {
      grain(next() * size, next() * size, 1.8 + next() * 4, 0.22 + 0.32 * next(), 0.08, -0.39)
    }
  }

  const data = new Uint8Array(count * 4)
  const byte = (x: number) => Math.round(clamp(x) * 255)
  for (let y = 0, i = 0; y < size; ++y) {
    for (let x = 0; x < size; ++x, ++i) {
      data[i * 4] = byte(0.5 + (relief[idx(x - 1, y)] - relief[idx(x + 1, y)]) * pixels * 0.22)
      data[i * 4 + 1] = byte(0.5 + (relief[idx(x, y - 1)] - relief[idx(x, y + 1)]) * pixels * 0.22)
      data[i * 4 + 2] = byte(value[i])
      data[i * 4 + 3] = byte(fleck[i])
    }
  }
  const tileMap = new DataTexture(data, size, size)
  tileMap.wrapS = tileMap.wrapT = RepeatWrapping
  tileMap.magFilter = LinearFilter
  tileMap.minFilter = LinearMipmapLinearFilter
  tileMap.generateMipmaps = true
  tileMap.anisotropy = 4
  tileMap.needsUpdate = true
  return tileMap
}
