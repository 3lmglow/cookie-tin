import {
  area, areaPaths, difference, ellipse, EndType, FillRule, getBounds, inflatePaths,
  intersect, JoinType, pointInPolygon, PointInPolygonResult, simplifyPath, type Path64,
} from 'clipper2-ts'
import svgpath from 'svgpath'
import { cutter, lines, type Point } from './path.ts'
import { doughs, press, type Biscuit, type Dough } from './recipe.ts'
import { inkOn, maxPrints, ornaments, printSite, punchCatalog, winterPunches } from './filler.ts'

export const maxCookies = 9

export type Hero = {
  name: string
  shape?: string
  d: string
  dough: Dough
  strokes: string[]
  x?: number
  y?: number
  size?: number
  angle?: number
}

// The renderer uses millimetres; Clipper uses integer microns. Keep both sides
// of a seam until the very last cut so they always share the same curve.
const mm = 1000
const seam = 560
const fillet = 1750
const minTileArea = 125
const fill = FillRule.NonZero
const pt = (x: number, y: number) => ({ x: Math.round(x * mm), y: Math.round(y * mm) })
const grow = (paths: Path64[], microns: number) =>
  inflatePaths(paths, microns, JoinType.Round, EndType.Polygon, 2, 13)
const sizeOf = (p: Path64) => area(p) / (mm * mm)
const pathData = (p: Path64) =>
  'M' + simplifyPath(p, 20).map(({ x, y }) => Math.round(x / 10) / 100 + ' ' + Math.round(y / 10) / 100).join(' L') + 'Z'

// Offsets from the centre and longest unrotated dimension. The first item
// gets visual priority; only the omitted values come from the arrangement.
const layouts = [
  [[0, 0, 99]],
  [[-29, 11, 64], [31, -13, 51]],
  [[-30, 4, 66], [29, -23, 46], [29, 26, 44]],
  [[-26, -24, 51], [27, -26, 47], [25, 26, 45], [-26, 27, 43]],
  [[0, 0, 49], [-17, -45, 35], [45, -19, 34], [21, 46, 33], [-46, 15, 36]],
]

function drawingBox(d: string) {
  const points = lines(d, true).map(([a]) => pt(a.x, a.y))
  const box = getBounds(points)
  const w = box.right - box.left, h = box.bottom - box.top
  if (Math.min(w, h) < 1) throw new Error('主角轮廓没有宽度或高度')
  return { points, w, h, cx: (box.left + box.right) / 2, cy: (box.top + box.bottom) / 2 }
}

// Try a single focus and a pair, with different axes through the tin. Measure
// each rotated cutter's support once. A separating axis is sufficient even
// for concave shapes; Clipper checks the exact silhouettes again after fitting.
function compose(heroes: Hero[], r: number, seed: number) {
  const axes = Array.from({ length: 32 }, (_, k) => {
    const a = k * Math.PI / 16, x = Math.cos(a), y = Math.sin(a)
    const limit = r === 80 ? r : 10 + 69 * (Math.abs(x) + Math.abs(y))
    return { x, y, limit: limit - 5.4 }
  })
  const boardArea = r === 80 ? Math.PI * r * r : (2 * r) ** 2 - (4 - Math.PI) * 100
  const profiles = heroes.map(({ d, angle = 0, shape, name }) => {
    try {
      const { points, cx, cy, w, h } = drawingBox(d)
      const a = -angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
      const span = Math.max(w, h)
      const reach = axes.map(({ x, y }) => {
        const u = c * x - s * y, v = s * x + c * y
        return Math.max(...points.map(p => u * (p.x - cx) + v * (p.y - cy))) / span
      })
      // Limit broad silhouettes by area, narrow silhouettes by length. Do
      // not solve a crowded layout by turning a neighbour into a crumb.
      const density = Math.abs(area(points)) / (span * span)
      const limit = Math.min(84, Math.sqrt(.18 * boardArea / density))
      return { reach, limit, minimum: shape ? 24 : 27, aspect: Math.min(w, h) / span }
    } catch (error) { throw new Error(name + '：' + (error as Error).message) }
  })
  const partner = Math.max(1, heroes.findIndex((h, i) => i > 0 && !h.shape))
  const phase = seed / 2 ** 32 * 2 * Math.PI
  const candidates: { slots: number[][]; score: number }[] = []
  for (let trial = 0; trial < 16; trial++) {
    const pair = trial % 2, axis = phase + Math.floor(trial / 2) * Math.PI / 4
    const goals = heroes.map((h, i) => {
      if (!i) return pair ? 79 : 89
      if (pair && i === partner && (!h.shape || heroes[0].shape)) return 62
      return h.shape ? 38 : 52
    })
    let next = 0
    const slots = heroes.map((_, i) => {
      const centre = !i || (pair && i === partner)
      const a = centre ? axis + (i ? Math.PI : 0) :
        axis + (next++ + pair * .5) * 2 * Math.PI / (heroes.length - 1 - pair)
      const radius = centre ? pair * (i ? 28 : 20) : 54
      return { x: radius * Math.cos(a), y: radius * Math.sin(a) }
    })
    // Expand the arrangement within each cutter's own size budget.
    let candidate
    for (let step = 20; step <= 40; step++) {
      const sizes = profiles.map(({ limit, minimum }, i) =>
        Math.min(limit, Math.max(minimum, goals[i] * step / 40)))
      let overlap = 0
      for (let pass = 0; pass < 24; pass++) {
        overlap = 0
        for (const [i, p] of slots.entries()) {
          const { reach } = profiles[i]
          for (let j = 0; j < i; j++) {
            const q = slots[j]
            let gap = Infinity, direction = axes[0]
            for (const [k, v] of axes.entries()) {
              const need = sizes[i] * reach[k] + sizes[j] * profiles[j].reach[(k + 16) % 32] + 5.7 -
                (q.x - p.x) * v.x - (q.y - p.y) * v.y
              if (need < gap) { gap = need; direction = v }
              if (gap <= 0) break
            }
            if (gap <= 0) continue
            const push = j === 0 ? .72 : .5
            p.x -= gap * direction.x * push
            p.y -= gap * direction.y * push
            q.x += gap * direction.x * (1 - push)
            q.y += gap * direction.y * (1 - push)
            overlap = Math.max(overlap, gap)
          }
          for (const [k, v] of axes.entries()) {
            const excess = p.x * v.x + p.y * v.y + reach[k] * sizes[i] - v.limit
            if (excess <= 0) continue
            p.x -= excess * v.x
            p.y -= excess * v.y
            overlap = Math.max(overlap, excess)
          }
        }
        if (overlap < .04) break
      }
      if (overlap > .18) break
      // A tall or slender drawing reads well alone, a broad one often
      // balances better with a companion. Still reward space for the rest.
      const pairing = profiles[0].aspect > .78 && !heroes[partner].shape
      const score = sizes[0] + .56 * sizes[partner] + .5 * sizes.reduce((a, b) => a + b) / sizes.length
        + (pairing === !!pair ? 5 : 0) - .1 * Math.hypot(slots[0].x, slots[0].y)
      candidate = { score, slots: slots.map(({ x, y }, i) => [x, y, sizes[i]]) }
    }
    if (candidate) candidates.push(candidate)
  }
  if (!candidates.length) throw new Error('这些轮廓放不下，请减少造型、调整角度或手排位置')
  return candidates.sort((a, b) => b.score - a.score).map(c => c.slots)
}

// For partly specified layouts, grow only the unassigned sizes in place.
function surround(heroes: Hero[], sheet: Path64[], r: number, seed: number) {
  const count = heroes.length - 1
  const phase = (seed / 2 ** 32) * Math.PI * 2
  const slots = heroes.map(({ x: px, y: py, size }, i) => {
    const a = phase + (i - 1) * 2 * Math.PI / count
    const x = Math.cos(a), y = Math.sin(a)
    const distance = !i ? 0 : r === 80 ? 54 : Math.min(70, 54 / Math.max(Math.abs(x), Math.abs(y)))
    return [px === undefined ? distance * x : px - r, py === undefined ? distance * y : py - r, size ?? (i ? 44 : 62)]
  })
  if (heroes.every(h => h.size !== undefined)) return slots

  const profiles = heroes.map(({ d, angle = 0, name }, i) => {
    try {
      const { points, cx, cy, w, h } = drawingBox(d)
      const a = angle * Math.PI / 180, c = Math.cos(a), s = Math.sin(a)
      const unit = slots[i][2] / Math.max(w, h)
      return points.map(p => ({
        x: unit * ((p.x - cx) * c - (p.y - cy) * s),
        y: unit * ((p.x - cx) * s + (p.y - cy) * c),
      }))
    } catch (error) { throw new Error(name + '：' + (error as Error).message) }
  })
  const profile = (i: number, scale: number) => profiles[i].map(p =>
    pt(r + slots[i][0] + scale * p.x, r + slots[i][1] + scale * p.y))
  // Reserve a continuous strip of dough. A gap narrower than the rolling
  // cutter disappears when we round the corners, stranding tiny islands.
  const lane = 2 * fillet + 450
  const inner = grow(sheet, -lane - seam)
  const scales: number[] = heroes.map(h => h.size === undefined ? .5 : 1)
  const rings = heroes.map((_, i) => profile(i, scales[i]))
  const done = new Set(heroes.flatMap((h, i) => h.size === undefined ? [] : [i]))
  for (let step = 11; step <= 26 && done.size < heroes.length; step++) {
    for (let i = 0; i < heroes.length; i++) {
      if (done.has(i)) continue
      const next = profile(i, step / 20)
      const edge = grow([next], lane + 2 * seam)
      if (difference([next], inner, fill).length ||
          rings.some((other, j) => i !== j && intersect(edge, [other], fill).length)) {
        done.add(i)
      } else {
        scales[i] = step / 20
        rings[i] = next
      }
    }
  }
  return slots.map(([dx, dy, size], i) => [dx, dy, size * scales[i]])
}

// Seed from geometry alone: trying another flavour shouldn't move a cutter.
function fingerprint(round: boolean, heroes: Hero[]) {
  let h = 2166136261
  const mix = (s: string) => {
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i)
      h = Math.imul(h, 16777619)
    }
  }
  mix(round ? 'R' : 'S')
  for (const hero of heroes) {
    mix(hero.d)
    mix(String(hero.angle ?? 0))
    mix(String(hero.size ?? 0))
  }
  return h >>> 0
}

function polylineLength(paths: Path64[]) {
  let total = 0
  for (const path of paths) {
    for (let i = 1; i < path.length; i++) {
      total += Math.hypot(path[i].x - path[i - 1].x, path[i].y - path[i - 1].y) / mm
    }
  }
  return total
}

function place(hero: Hero, slot: number[], r: number, fitted: boolean) {
  const [dx, dy, defaultSize] = slot
  const { name, d, dough, strokes, x = r + dx, y = r + dy, angle = 0 } = hero
  const { cx, cy, w, h } = drawingBox(d)
  const a = angle * Math.PI / 180
  const span = Math.max(w, h)
  // A rotated square can occupy more room than its stated side length.
  const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a))
  const bound = Math.max(c, s) + Math.min(c, s) * Math.min(w, h) / span
  const size = hero.size ?? (fitted ? defaultSize : defaultSize / Math.max(1, bound))
  const cx0 = cx / mm, cy0 = cy / mm
  const scale = size * mm / span
  const transform = (path: string) => svgpath(path)
    .translate(-cx0, -cy0)
    .scale(scale).rotate(angle).translate(x, y).round(3).toString()

  // Map tin-space millimeter errors back to the author's original SVG coordinates.
  const cos = Math.cos(-a), sin = Math.sin(-a)
  const toSource = (p: Point): [number, number] => {
    const ux = p.x - x, uy = p.y - y
    return [(ux * cos - uy * sin) / scale + cx0, (ux * sin + uy * cos) / scale + cy0]
  }

  const outline = transform(d)
  cutter(outline, toSource)

  // Subpixel resampling is for the final crust, not every offset operation.
  // Simplify only the clipping copy to 0.016 mm, well below the seam budget.
  const ring = simplifyPath(lines(outline, true).map(([p]) => pt(p.x, p.y)), 16)
  if (area(ring) < 0) ring.reverse()
  const pressable = grow([ring], -650)
  let length = 0
  const stamps = strokes.map((stroke, i) => {
    lines(stroke)
    const path = transform(stroke)
    const cuts = lines(path)
    const strokeLen = cuts.reduce((sum, [p1, p2]) => sum + p1.distanceTo(p2), 0)
    length += strokeLen
    if (length > size * 20) throw new Error('压花线条过密，请减少笔画')
    const clipped = inkOn(pressable, cuts.map(([p1, p2]) => [pt(p1.x, p1.y), pt(p2.x, p2.y)]))
    const insideLen = polylineLength(clipped)
    if (!clipped.length)
      throw new Error('strokes[' + i + '] 没有落在饼干上，请使用与 d 相同的绘图坐标')
    if (strokeLen > 0.5 && insideLen / strokeLen < 0.5)
      throw new Error('strokes[' + i + '] 有超过一半落在饼干外，请确认与 d 共用坐标系并向内收拢')
    return press(size < 34 ? 1.06 : 1.38, size < 34 ? .65 : .83, path)
  })
  if (!stamps.length) {
    for (const inner of grow([ring], -Math.min(3200, size * 115)))
      if (sizeOf(inner) > 9) stamps.push(press(1.16, .74, pathData(inner)))
  }
  const piece: Biscuit = {
    name, dough, outline, thickness: 8.15, stamps, center: [x, y], at: [x - r, y - r], turn: 0,
  }
  return { piece, ring }
}

// A connected region consists of an exterior followed by the holes it owns.
function regions(paths: Path64[]) {
  const holes = paths.filter(path => area(path) < 0)
  return paths.filter(path => sizeOf(path) > minTileArea).map(path => [
    path, ...holes.filter(h => pointInPolygon(h[0], path) !== PointInPolygonResult.IsOutside),
  ])
}

// One side of a gently waving cut. Vary the direction and phase rather than
// slicing the negative space into straight-edged cells or radial triangles.
function blade(x: number, y: number, angle: number, phase: number) {
  const c = Math.cos(angle), s = Math.sin(angle)
  const xy = (u: number, v: number) => pt(x + c * u - s * v, y + s * u + c * v)
  const side = [xy(-250, -250)]
  for (let t = -240; t <= 240; t += 2) {
    const lift = 5.8 * Math.sin(.092 * t + phase) + 2.1 * Math.sin(.15 * t - phase)
    side.push(xy(t, lift - 3.7 * Math.sin(phase)))
  }
  side.push(xy(250, -250))
  return [side]
}

function split(region: Path64[], depth: number, angleBias: number, phaseBias: number) {
  const hole = region[1]
  const box = getBounds(hole ?? region[0])
  const x = (box.left + box.right) / (2 * mm), y = (box.top + box.bottom) / (2 * mm)
  const total = areaPaths(region) / (mm * mm)
  let best: Path64[][] = [], score = Infinity
  // Try different cuts through the hole or principal span; prefer a short
  // common edge, comparable portions and no narrow slivers.
  for (let i = 0; i < 9; i++) {
    const tool = blade(x, y, angleBias + i * Math.PI / 9 + depth * .21, phaseBias + i * .76 + depth)
    const left = intersect(region, tool, fill)
    const right = difference(region, tool, fill)
    const parts = [...regions(left), ...regions(right)]
    if (parts.length < 2 || hole && parts.some(p => p.length >= region.length)) continue
    const sizes = parts.map(p => areaPaths(p) / (mm * mm))
    const largest = Math.max(...sizes)
    if (largest > total * .92) continue
    const lengths = parts.flat().reduce((sum, path) => {
      let prev = path.at(-1)!
      for (const p of path) {
        sum += Math.hypot(p.x - prev.x, p.y - prev.y) / mm
        prev = p
      }
      return sum
    }, 0)
    const loss = total - sizes.reduce((sum, s) => sum + s, 0)
    const cost = lengths + loss * 2 + 120 * largest / total +
      sizes.reduce((sum, s) => sum + Math.max(0, 320 - s) * .8, 0)
    if (cost < score) {
      score = cost
      best = parts
    }
  }
  return best
}

// Keep a true 2*seam clearance whenever morphological opening separates one
// region into multiple lobes, and discard tiny crumbs.
function separateLobes(region: Path64[], radius: number): Path64[] {
  const raw = grow(grow(region, -radius), radius - seam)
    .filter(p => sizeOf(p) > minTileArea)
    .sort((a, b) => area(b) - area(a))
  if (raw.length <= 1) return raw
  const kept: Path64[] = []
  for (const lobe of raw) {
    const parts = kept.length ? difference([lobe], grow(kept, 2 * seam), fill) : [lobe]
    for (const part of parts) {
      if (sizeOf(part) <= minTileArea) continue
      const rounded = kept.length ? grow(grow([part], -1400), 1400) : [part]
      for (const p of rounded) if (sizeOf(p) > minTileArea) kept.push(p)
    }
  }
  return kept
}

class CutError extends Error {}

function divide(region: Path64[], angleBias: number, phaseBias: number, radius: number, depth = 0): Path64[] {
  if (depth > 12) throw new CutError('空隙过于复杂，请简化主角轮廓或拉大间距')
  if (region.length > 1 || sizeOf(region[0]) > 1930) {
    const parts = split(region, depth, angleBias, phaseBias)
    if (parts.length) return parts.flatMap(p => divide(p, angleBias, phaseBias, radius, depth + 1))
    if (region.length > 1) throw new CutError('无法切开被包围的空隙，请稍微移动主角')
  }
  // Rolling a small round cutter inside trims sharp corners and separates
  // narrow bridges. Each disconnected lobe must become its own solid.
  const cut = separateLobes(region, radius)
  try {
    for (const p of cut) cutter(pathData(p))
  } catch {
    const parts = split(region, depth, angleBias, phaseBias)
    if (!parts.length) throw new CutError('补边过细，请放宽主角之间的空隙')
    return parts.flatMap(p => divide(p, angleBias, phaseBias, radius, depth + 1))
  }
  return cut
}

function finishCuts(candidates: Path64[], heroes: Path64[]) {
  const occupied = [...heroes]
  for (const tile of candidates.sort((a, b) => area(b) - area(a))) {
    const guard = grow([tile], 2 * seam - 150)
    if (!occupied.some(other => intersect(guard, [other], fill).length)) {
      occupied.push(tile)
      continue
    }
    // Keep all sound lobes after trimming a clash, not just the largest.
    const safe = difference([tile], grow(occupied, 2 * seam), fill)
    for (const part of separateLobes(safe, fillet)) {
      try { cutter(pathData(part)) } catch { continue }
      occupied.push(part)
    }
  }
  return occupied.slice(heroes.length)
}

function fillGaps(sheet: Path64[], heroes: Path64[], angle: number, phase: number, auto: boolean) {
  const dough = regions(difference(sheet, grow(heroes, seam), fill))
  // Ignore hairline seams. Score only bare paper where a 4 mm disc fits,
  // after rounding and collision checks. Recut instead of adding crumbs.
  const inner = grow(sheet, -2 * mm)
  // Allow for up to 0.15 mm of baked rim variation on each side of a
  // 5 mm hole. With fixed placements, only the cutting angle can change.
  const probe = 2350
  const core = grow(sheet, -probe)
  const attempts = auto ? 4 : 6
  let best: Path64[] | undefined, least = Infinity
  for (let i = 0; i < attempts; i++) {
    try {
      // A smaller rolling tip reaches into small concavities such as cup
      // handles. Its remaining neck (2 * (radius - seam)) must exceed 1.5 mm.
      const radius = i === 0 ? fillet : 1420
      const raw = dough.flatMap(p => divide(p, angle + i * Math.PI / 18, phase + i * 2.4, radius))
      const tiles = finishCuts(raw, heroes)
      const occupied = [...heroes, ...tiles]
      const holes = difference(inner, grow(occupied, 2 * mm), fill)
      const loss = areaPaths(holes) / (mm * mm)
      // A tiny residual area can still be the centre of a visible hole.
      const gap = loss > 0 && difference(core, grow(occupied, probe), fill).length > 0
      if (!gap && loss < 3) return tiles
      if (auto && gap) continue
      const cost = loss + (gap ? 1000 : 0)
      if (cost < least) { best = tiles; least = cost }
    } catch (error) {
      if (!(error instanceof CutError) || (i === attempts - 1 && !best)) throw error
    }
  }
  if (!best) throw new CutError('拼图有明显空隙，请调整轮廓或主角顺序')
  return best
}

// Balance the area people see, not the number of tiles. Give the leading
// flavours a little more space, without turning the scraps into one backdrop.
function fillFlavour(palette: Dough[], pieces: Biscuit[], shares: number[], contact: number[]) {
  const edge = Math.max(1, contact.reduce((a, b) => a + b, 0))
  const costs = palette.map((dough, rank) => {
    const colour = doughs[dough].centre
    const target = 1 / palette.length + .0125 * (palette.length - 1 - rank * 2)
    let coverage = shares[pieces.length], blend = 0
    for (const [j, piece] of pieces.entries()) {
      if (piece.dough === dough) coverage += shares[j]
      if (!contact[j]) continue
      const other = doughs[piece.dough].centre
      const distance = Math.hypot(colour[0] - other[0], colour[1] - other[1], colour[2] - other[2])
      // Avoid long matching edges and give the main silhouette extra contrast.
      blend += contact[j] / edge * Math.max(0, 1 - distance / .4) ** 2 * (j === 0 ? 2 : 1)
    }
    const score = blend + 1.5 * (coverage - target) + 5 * Math.max(0, coverage - target - .06)
    return { dough, score }
  })
  return costs.sort((a, b) => a.score - b.score)[0].dough
}

function choosePunch(options: string[], previous: string[], contact: number[], penalty: Map<string,number>) {
  const cost = (option: string) => (penalty.get(option) ?? 0) +
    previous.reduce((sum, p, i) => sum + (p === option ? contact[i] + 3 : 0), 0)
  return options.map(value => ({ value, score: cost(value) })).sort((a, b) => a.score - b.score)[0].value
}

function placeSet(heroes: Hero[], slots: number[][], r: number, sheet: Path64[], fitted: boolean) {
  const pieces: Biscuit[] = []
  const outlines: Path64[] = []
  for (const [i, hero] of heroes.entries()) {
    try {
      const { piece, ring } = place(hero, slots[i], r, fitted)
      const edge = grow([ring], 2 * seam)
      if (difference(grow([ring], seam), sheet, fill).length)
        throw new Error('伸出铁盒，请留出至少 1 mm 边距')
      for (const [j, other] of outlines.entries())
        if (intersect(edge, [other], fill).length)
          throw new Error('与 ' + pieces[j].name + ' 太近，请分开至少 1.5 mm')
      pieces.push(piece)
      outlines.push(ring)
    } catch (error) {
      throw new CutError(hero.name + '：' + (error as Error).message)
    }
  }
  return { pieces, outlines }
}

function arrange(heroes: Hero[], sheet: Path64[], r: number, seed: number) {
  const angle = ((seed & 0xff) / 256) * Math.PI
  const phase = (((seed >>> 8) & 0xff) / 256) * Math.PI * 2
  const auto = heroes.every(h => h.x === undefined && h.y === undefined)
  const composeAll = auto && heroes.length >= 3 && heroes.every(h => h.size === undefined)
  const mirror = auto && heroes.length <= 4 && ((seed >>> 16) & 1) === 1
  const dense = heroes.length > layouts.length
  const plans = composeAll ? compose(heroes, r, seed) : [dense ? surround(heroes, sheet, r, seed) :
    layouts[heroes.length - 1].map(([dx, dy, s]) => [mirror ? -dx : dx, dy, s])]

  // The fast packing pass cannot see fine necks or islands in the scraps.
  // Try a bounded set of alternatives; never shift a hand-positioned drawing.
  let failure: CutError | undefined
  for (const slots of plans.slice(0, 4)) {
    try {
      const { pieces, outlines } = placeSet(heroes, slots, r, sheet, dense || composeAll)
      const tiles = fillGaps(sheet, outlines, angle, phase, composeAll)
      return { pieces, outlines, tiles }
    } catch (error) {
      if (!(error instanceof CutError)) throw error
      failure ??= error
    }
  }
  throw failure ?? new CutError('这些轮廓放不下，请减少造型、调整角度或手排位置')
}

export function puzzle(round: boolean, heroes: Hero[], palette: Dough[], prints: string[] = [], christmas = false) {
  if (heroes.length < 1 || heroes.length > maxCookies) throw new Error('请选择 1–' + maxCookies + ' 块主角')
  const r = round ? 80 : 79
  const sheet = round ? [ellipse(pt(r, r), r * mm, r * mm, 216)] :
    grow([[pt(10, 10), pt(148, 10), pt(148, 148), pt(10, 148)]], 10 * mm)
  const seed = fingerprint(round, heroes)
  const { pieces, outlines, tiles } = arrange(heroes, sheet, r, seed)
  const areas = outlines.concat(tiles).map(sizeOf)
  const total = areas.reduce((a, b) => a + b, 0)
  const shares = areas.map(a => a / total)

  // Rotate filler punch order per recipe and penalise punches that duplicate a hero motif.
  const heroShapes = new Set(heroes.map(h => h.shape).filter(Boolean))
  const style = christmas ? 'christmas' : prints.length ? 'quiet' : 'stock'
  const catalog = christmas ? winterPunches : punchCatalog
  const startPunch = (seed >>> 20) % catalog.length
  const orderedPunches = catalog.map((_, i) => catalog[(startPunch + i) % catalog.length])
  const punchList = orderedPunches.map(p => p.d)
  const echoPenalty = new Map(orderedPunches.map(p => [p.d, p.echoes.some(e => heroShapes.has(e)) ? 80 : 0]))

  const printed: string[] = []
  const [border] = grow(sheet, -4130)
  border.push(border[0])
  let garland = 0, printSlots = 0

  for (const tile of tiles) {
    garland++
    const box = getBounds(tile)
    const x = (box.left + box.right) / (2 * mm), y = (box.top + box.bottom) / (2 * mm)
    const wide = grow([tile], 3600)
    const contact = outlines.map(other => areaPaths(intersect([other], wide, fill)) / (mm * mm))
    const dough = fillFlavour(palette, pieces, shares, contact)
    const site = printSite(tile)
    // Author illustrations take priority. The Christmas tin still stamps
    // every remaining piece; small wedges get their own miniature dies.
    let punch = site.printable ? prints[printSlots] : undefined
    if (!punch && (style === 'stock' || (christmas && site.printable))) {
      punch = choosePunch(punchList, printed, contact.slice(heroes.length), echoPenalty)
    }
    printed.push(punch ?? '')
    if (site.printable) printSlots++
    pieces.push({
      name: 'Garland ' + garland, dough, outline: pathData(tile), thickness: 7.48 + ((garland - 1) * 3 % 7) * .056,
      center: [x, y], at: [x - r, y - r], turn: 0,
      stamps: ornaments(tile, garland - 1, r, border, site, punch, style),
    })
    outlines.push(tile)
  }
  if (printSlots < prints.length)
    throw new Error(`这盒有 ${printSlots} 块边角能放下图案，prints 给了 ${prints.length} 个。请保留前 ${printSlots} 个或把其余图案画进主角的 strokes。`)
  return { pieces, printSlots: Math.min(maxPrints, printSlots) }
}
