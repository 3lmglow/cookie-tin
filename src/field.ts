import { Box2 } from 'three'
import { lines, type Segment, type Point } from './path.ts'
import type { Stamp } from './recipe.ts'
import { smooth } from './noise.ts'

// The steel edge and the punches are sampled in physical units. Punches meet at
// their maximum depth, not a sum: intersections cannot drill through the dough.
export function topField(rim: Point[], stamps: Stamp[], step = 0.175) {
  const { min, max } = new Box2().setFromPoints(rim).expandByScalar(0.25)
  const cols = Math.ceil((max.x - min.x) / step)
  const rows = Math.ceil((max.y - min.y) / step)
  if (cols * rows > 950000) throw new Error('刀模尺寸超出采样预算，请适当缩小 size')
  const edge = new Float32Array(cols * rows).fill(3)
  const cut = new Float32Array(cols * rows)
  const inside = new Uint8Array(cols * rows)
  const scan = Array.from({ length: rows }, (): number[] => [])

  function stroke([a, b]: Segment, range: number, depth = 0) {
    const dx = b.x - a.x, dy = b.y - a.y
    const length2 = dx * dx + dy * dy
    const l = Math.max(0, Math.ceil((Math.min(a.x, b.x) - min.x - range) / step))
    const r = Math.min(cols - 1, Math.floor((Math.max(a.x, b.x) - min.x + range) / step))
    const t = Math.max(0, Math.ceil((Math.min(a.y, b.y) - min.y - range) / step))
    const u = Math.min(rows - 1, Math.floor((Math.max(a.y, b.y) - min.y + range) / step))
    for (let j = t; j <= u; j++) {
      const y = min.y + j * step - a.y
      for (let i = l; i <= r; i++) {
        const x = min.x + i * step - a.x
        const h = Math.min(1, Math.max(0, (x * dx + y * dy) / length2))
        const dist = Math.sqrt((x - h * dx) ** 2 + (y - h * dy) ** 2)
        const k = j * cols + i
        if (!depth) edge[k] = Math.min(edge[k], dist)
        else if (dist < range) {
          const f = dist / range
          const bowl = depth * (1 - smooth((f - 0.05) / 0.78))
          const lip = depth * 0.064 * Math.exp(-((f - 0.80) ** 2) * 58)
          if (bowl > lip) cut[k] = Math.max(cut[k], bowl - lip)
          else if (cut[k] <= 0) cut[k] = Math.min(cut[k], bowl - lip)
        }
      }
    }
  }

  for (let n = 0; n < rim.length; n++) {
    const a = rim[n], b = rim[(n + 1) % rim.length]
    stroke([a, b], 3)
    const start = Math.ceil((Math.min(a.y, b.y) - min.y) / step)
    const end = Math.ceil((Math.max(a.y, b.y) - min.y) / step)
    for (let j = start; j < end; j++) {
      scan[j].push(a.x + (b.x - a.x) * ((min.y + j * step - a.y) / (b.y - a.y)))
    }
  }
  scan.forEach((row, j) => {
    row.sort((a, b) => a - b)
    for (let p = 0; p < row.length; p += 2) {
      const start = Math.ceil((row[p] - min.x) / step)
      const end = Math.ceil((row[p + 1] - min.x) / step)
      inside.fill(1, j * cols + start, j * cols + end)
    }
  })
  for (const stamp of stamps) {
    for (const segment of lines(stamp.d)) stroke(segment, stamp.width * 0.712, stamp.depth)
  }
  // A small amount of oven spring softens the sharp ridges where two punches
  // meet. Preserve the actual depth elsewhere, especially thin strokes.
  const raw = cut.slice()
  for (let k = cols + 1; k < raw.length - cols - 1; k++) {
    if (raw[k] === 0) continue
    const adjacent = (raw[k - 1] + raw[k + 1] + raw[k - cols] + raw[k + cols]) * 0.25
    cut[k] += (adjacent - raw[k]) * (adjacent > raw[k] ? 0.81 : 0.53)
  }
  return { min, step, cols, rows, edge, cut, inside }
}
