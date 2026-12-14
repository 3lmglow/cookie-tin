import Delaunator from 'delaunator'
import { BufferGeometry, Float32BufferAttribute, Vector2 } from 'three'
import { topField } from './field.ts'
import { cutter, type Point } from './path.ts'
import type { Biscuit } from './recipe.ts'
import { clamp, noise, smooth } from './noise.ts'

export type BakeQuality = { step?: number; rings?: number }

// Rim points come first, clockwise in SVG. Walk from the interior, never across
// a rim edge. Reject a missing boundary instead of bridging a concave notch.
function cap(points: number[], rim: number, ids: number[], index: number[], bottom = false) {
  const { triangles: tri, halfedges } = new Delaunator(new Float64Array(points))
  const seen = new Uint8Array(tri.length / 3)
  const seed = tri.indexOf(rim)
  if (seed < 0) throw new Error('轮廓过细导致无法生成封闭端面，请简化曲线或增大 size')
  const stack = [Math.floor(seed / 3)]
  let faces = 0
  while (stack.length) {
    const face = stack.pop()!
    if (face < 0 || seen[face]) continue
    seen[face] = 1
    const f = face * 3
    const a = tri[f], b = tri[f + 1], c = tri[f + 2]
    const area = (points[2 * b] - points[2 * a]) * (points[2 * c + 1] - points[2 * a + 1])
               - (points[2 * c] - points[2 * a]) * (points[2 * b + 1] - points[2 * a + 1])
    if ((area > 0) === bottom) index.push(ids[a], ids[b], ids[c])
    else index.push(ids[a], ids[c], ids[b])
    faces++
    for (let e = 0; e < 3; e++) {
      const i = tri[f + e], j = tri[f + (e + 1) % 3]
      if (i < rim && j < rim && (Math.abs(i - j) === 1 || Math.abs(i - j) === rim - 1)) continue
      if (halfedges[f + e] < 0) throw new Error('轮廓局部凹折过急导致边界丢失，请圆滑尖角或增大 size')
      stack.push(Math.floor(halfedges[f + e] / 3))
    }
  }
  if (faces !== points.length - rim - 2) throw new Error('轮廓过于狭长或复杂，无法封闭三角网，请简化线条或增大 size')
}

export function bake(recipe: Biscuit, quality: BakeQuality = {}) {
  const sampleStep = quality.step ?? 0.175
  const rings = quality.rings ?? 9
  const rim = cutter(recipe.outline)
  const n = rim.length
  const { thickness: height, center } = recipe
  const { min, step, cols, rows, edge, cut, inside } = topField(rim, recipe.stamps, sampleStep)
  const green = recipe.dough === 'matcha'
  const positions: number[] = [], baking: number[] = [], index: number[] = []
  const coords: number[] = [], ids: number[] = []
  const under: number[] = [], feet: number[] = []

  // Warp the full sheet (including the stamp) rather than displacing only
  // outlines. Adjacent faces then share exactly the same edge vertices.
  function vertex(x: number, y: number, z: number, crust: number, stamp: number, side: number) {
    const u = x + 0.11 * noise(x * 0.28, y * 0.23) + 0.028 * noise(x, y)
    const v = y + 0.105 * noise(y * 0.24, -x * 0.27) + 0.026 * noise(y, -x)
    const heat = 0.53 * noise(x * 0.087, y * 0.087) + 0.32 * noise(y * 0.36, x * 0.37)
               + 0.15 * noise(x * 1.35, y * 1.35)
    baking.push(crust, stamp, heat, side)
    positions.push(u - center[0], center[1] - v, z)
    return positions.length / 3 - 1
  }

  function top(x: number, y: number, distance: number, imprint: number) {
    const shoulder = Math.sqrt(1 - clamp(1 - distance / 1.48) ** 2)
    const crust = 1 - smooth(distance / 2.92)
    const soft = noise(x * 0.143, y * 0.143)
    const rise = 0.16 * noise(x * 0.049, y * 0.043) + 0.067 * soft
      + (green ? 0.047 : 0.036) * noise(x * 0.55, y * 0.55)
      + 0.021 * noise(x * 1.32, y * 1.32)
    const pressed = imprint * smooth(distance / 1.18) * (0.92 + 0.08 * soft)
    const z = height - 1.21 * (1 - shoulder) - crust * 0.21 + rise - pressed
    const id = vertex(x, y, z, crust, pressed, 0)
    coords.push(x, y)
    ids.push(id)
    return z
  }

  const lips = rim.map(p => top(p.x, p.y, 0, 0))
  for (const p of rim) under.push(p.x, p.y)
  const baseStride = Math.max(8, Math.round(2.4 / step))
  let bestK = -1, bestEdge = 0
  for (let j = 0; j < rows; ++j) {
    for (let i = 0, k = j * cols; i < cols; ++i, ++k) {
      if (!inside[k] || edge[k] < 0.16) continue
      const x = min.x + step * i, y = min.y + step * j
      if (edge[k] > bestEdge) { bestEdge = edge[k]; bestK = k }
      if (edge[k] < 0.46 || cut[k] !== 0 || (edge[k] < 1.8 && (i + j) % 2 === 0) ||
          (j % 4 === 0 && i % 4 === 0))
        top(x, y, edge[k], cut[k])
      if (j % baseStride === 0 && i % baseStride === 0) under.push(x, y)
    }
  }
  // Guarantee at least one interior anchor on the base for narrow shapes.
  if (under.length === n * 2 && bestK >= 0) {
    const j = Math.floor(bestK / cols), i = bestK % cols
    under.push(min.x + step * i, min.y + step * j)
  }
  cap(coords, n, ids, index)

  // Irregular vertical cut, a slight oven spread and a tight rolled foot.
  const outward = rim.map((_, i) => {
    const prev = rim[(i + n - 1) % n], next = rim[(i + 1) % n]
    return new Vector2(next.y - prev.y, prev.x - next.x).normalize()
  })
  let previous = 0
  for (let j = 1; j <= rings; j++) {
    const start = positions.length / 3
    const t = j / rings
    const foot = smooth((t - 0.83) / 0.17)
    for (let i = 0; i < n; ++i) {
      const { x, y } = rim[i]
      const z = lips[i] * (1 - t)
      // Keep the foot on the liner exactly, not a sin(π) rounding error above it.
      const puff = j === rings ? 0 : Math.sin(Math.PI * t)
      const layers = noise((x + y) * 0.14, z * 0.88 + x * 0.033)
      const amount = 0.125 * puff + 0.03 * Math.sin(2 * Math.PI * t) - 0.158 * foot
        + puff * (0.089 * noise(x * 0.5, y * 0.52 + z) + 0.07 * layers)
      const id = vertex(x + outward[i].x * amount, y + outward[i].y * amount,
        z + puff * layers * 0.067, 0.99 - 0.35 * puff + 0.22 * foot, 0, smooth(t * 6))
      if (j === rings) feet.push(id)
      const k = (i + 1) % n
      index.push(previous + i, previous + k, start + i, previous + k, start + k, start + i)
    }
    previous = start
  }
  for (let i = n * 2; i < under.length; i += 2) {
    feet.push(vertex(under[i], under[i + 1], 0, 1, 0, 1))
  }
  cap(under, n, feet, index, true)

  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('baking', new Float32BufferAttribute(baking, 4))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return { geometry, rim: rim.map((_, i): Point => new Vector2(positions[3 * i], positions[3 * i + 1])) }
}
