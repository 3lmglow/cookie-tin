import { createNoise2D } from 'simplex-noise'

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export const noise = createNoise2D(random(241225))
export const clamp = (n: number) => Math.min(1, Math.max(0, n))
export const smooth = (n: number) => {
  const t = clamp(n)
  return t * t * (3 - 2 * t)
}
