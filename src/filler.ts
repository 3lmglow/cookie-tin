import {
  area, Clipper64, ClipType, difference, ellipse, EndType, inflatePaths, JoinType, FillRule, type Path64,
} from 'clipper2-ts'
import svgpath from 'svgpath'
import { dots, press, star, type Stamp } from './recipe.ts'
import { lines } from './path.ts'

// Hand-drawn punches centred at the origin, each inside a 10 mm radius.
// Tagged with related builtin motif names so filler tiles avoid echoing heroes.
export const punchCatalog: readonly { d: string; echoes: readonly string[] }[] = [
  {
    // A little laurel branch.
    echoes: ['leaf'],
    d: `M-5.9 7.5 Q-4 -2 5.8 -6.8
      M-3.9 2.2 Q-9 .7 -7.3 -4.8 Q-2.1 -2.7 -3.9 2.2Z
      M-5.2 5.2 Q-1 .8 4.3 4.6 Q-.9 9.2 -5.2 5.2Z
      M-.6 -2 Q-4.8 -4.5 -2.3 -9.1 Q2.3 -6.3 -.6 -2Z
      M1.9 -4 Q7.6 -4.7 9.1 -.2 Q3.8 .5 1.9 -4Z`,
  },
  {
    // Wishing star and a pair of loose ribbons.
    echoes: ['star'],
    d: star(2, -1, 6.9, 5, .17) +
      'M-5 -5 Q-7 -4 -8.8 -.2 M-6.9 3.3 Q-2 9.2 5 6.3 M-4.3 8 l2 .7',
  },
  {
    // Six looping petals.
    echoes: ['flower'],
    d: Array.from({ length: 6 }, (_, i) => svgpath('M-1.7 -2.5 C-7 -11 7 -11 1.7 -2.5')
      .rotate(i * 60).round(2).toString()).join(' ') +
      ' M-2 0 C-2 -2.7 2 -2.7 2 0 C2 2.7 -2 2.7 -2 0 Z',
  },
  {
    // A curling breeze.
    echoes: [],
    d: `M-8 2 C-5 -4 0 -3 5 -3 C11 -3 9 -8 5 -6
      M-6.8 5 Q-2.6 -.5 4 -.1 Q7 .2 8 -.7
      M-3 7 C2 1 9 3 6 6 Q4 8 2.7 6` + star(-4.6, -4, 3.6, 4, .12),
  },
  {
    // Moon and companion.
    echoes: ['moon'],
    d: `M-2 -8 C-10 -5 -9 6 -.5 7.6 Q5 8.2 7.4 3.7 C-1.2 6 -6 -1 -2 -8Z` +
      star(4, -3.5, 4.6, 4, .14),
  },
  {
    // Coffee blossom.
    echoes: ['flower', 'leaf'],
    d: `M-4 7 Q4 2 5 -7 M1.7 1.5 Q1.2 -5 -5.6 -6.2 Q-7.1 .7 1.7 1.5
      M.1 3.1 Q5 -.1 8.7 2 Q5 7.8 .1 3.1Z
      M-3.2 5.9 Q-4 2.1 -9 1.7 Q-8.7 6.5 -3.2 5.9Z
      M2 -5 C-1 -11 9 -9 6 -4 Q4.2 -2.5 2 -5Z`,
  },
  {
    // A moth with folded hindwings.
    echoes: [],
    d: `M0 -1.4 C-5 -10 -12 -6 -6 .5 L-4 1 C-8 7 -2 9 0 3
      C2 9 8 7 4 1 L6 .5 C12 -6 5 -10 0 -1.4 L0 4.6
      M0 -2 Q-.2 -6 -2 -7 M0 -2 Q.2 -6 2 -7 M-5 -2 l2 1 M5 -2 l-2 1`,
  },
  {
    // Sunrise and the first ripple.
    echoes: [],
    d: `M-8.7 2 H8.7 M-4.5 2 C-4.5 -4 4.5 -4 4.5 2
      M0 -4.6 V-9 M-4 -3.4 l-2 -3 M4 -3.4 l2 -3 M-6 -1 l-3 -1 M6 -1 l3 -1
      M-6.5 5 Q-4 4.1 -1.7 5 T5 5 M-1 7.6 H2`,
  },
]

// Seasonal dies are already centred in a 10 mm circle. The simplest ones
// also read at the tip of a wedge, where a detailed drawing would clog up.
export const winterPunches: typeof punchCatalog = [
  { echoes: [], d: 'M0 -9 V9 M-7.8 -4.5 L7.8 4.5 M-7.8 4.5 L7.8 -4.5 M-2.6 -7 L0 -5 L2.6 -7 M-2.6 7 L0 5 L2.6 7 M-8 -1 L-4 -2.3 L-5 -6 M8 1 L4 2.3 L5 6' },
  { echoes: ['pine', 'fir'], d: 'M-6 7 Q-1 3 5 -8 M-4 5 L-6 -2 M-1 2 L-3 -5 M2 -2 L1 -8 M-4 5 L3 6 M-1 2 L6 3 M2 -2 L8 -2' },
  { echoes: ['present'], d: 'M0 -1 C-10 -12 -12 6 0 -1 C12 -12 10 6 0 -1Z M0 -1 Q-1 4 -5 7 M0 -1 Q1 4 5 7' },
  { echoes: ['bell'], d: 'M-7 4 Q-5 2 -5 -1 C-5 -9 5 -9 5 -1 Q5 2 7 4Z M-2 7 Q0 9 2 7 M0 -8 V-6 M-4 0 H4' },
  { echoes: ['candycane'], d: 'M-5 -3 C-5 -10 5 -10 5 -3 V7 H1 V-3 Q0 -5 -1 -3Z M2 1 L4 -1 M2 5 L4 3' },
  { echoes: ['bauble'], d: 'M-2 -6 V-9 H2 V-6 M0 -6 C9 -6 9 8 0 8 C-9 8 -9 -6 0 -6Z M-6 -1 L-3 2 L0 -1 L3 2 L6 -1' },
  { echoes: ['fir', 'pine'], d: 'M0 -9 L-5 -2 H-2 L-7 5 H7 L2 -2 H5Z M0 5 V8 M-2 1 H2' },
  { echoes: ['star'], d: 'M2 -8 L4 -3 L9 -1 L4 1 L2 7 L0 1 L-4 -1 L0 -3Z M-9 1 L-6 2 M-7 6 L-3 4' },
  { echoes: ['present'], d: 'M-6 -2 H6 V7 H-6Z M0 -2 V7 M-6 1 H6 M0 -2 C-9 -3 -4 -12 0 -2 C9 -3 4 -12 0 -2' },
  { echoes: ['stocking'], d: 'M-2 -7 H6 V1 Q6 5 -2 7 C-8 8 -9 2 -2 1Z M-2 -3 H6 M-4 2 L-2 6' },
  { echoes: ['snowman'], d: 'M-5 -6 H5 M-3 -6 V-9 H3 V-6 M-4 -5 Q-5 -2 -3 0 C-11 12 11 12 3 0 Q5 -2 4 -5 M-4 0 H4 M0 4 v.2 M-1 -3 H1' },
  { echoes: [], d: 'M0 0 Q-5 1 -5 -2 Q-8 -2 -8 -5 Q-5 -6 -3 -4 Q0 -5 0 0 Q0 -5 3 -4 Q5 -6 8 -5 Q8 -2 5 -2 Q5 1 0 0 M-4 3 h.7 M3 3 h.7 M0 7 h.7' },
]

const miniatures = [
  'M0 -9 V9 M-8 -4.6 L8 4.6 M-8 4.6 L8 -4.6',
  'M0 -9 Q1 -1 8 0 Q1 1 0 9 Q-1 1 -8 0 Q-1 -1 0 -9Z',
  'M0 -9 V9 M-5 -4 L0 0 L5 -4 M-7 1 L0 6 L7 1',
  'M0 -9 V-5 M0 -5 C9 -5 9 8 0 8 C-9 8 -9 -5 0 -5Z',
]

export const maxPrints = 20

// Match the circular footprint of a stock punch without asking the maker
// to predict the shape or position of a leftover piece.
export function fitPrint(d: string, key: string) {
  const segments = lines(d)
  const points = segments.flat()
  const xs = points.map(p => p.x), ys = points.map(p => p.y)
  const x = (Math.min(...xs) + Math.max(...xs)) / 2
  const y = (Math.min(...ys) + Math.max(...ys)) / 2
  const radius = Math.max(...points.map(p => Math.hypot(p.x - x, p.y - y)))
  const length = segments.reduce((sum, [a, b]) => sum + a.distanceTo(b), 0)
  if (radius < .01 || length > 18 * radius)
    throw new Error(key + '：边角压花过小或过密，请用几笔概括轮廓')
  const normalized = svgpath(d).abs().unshort().translate(-x, -y).scale(10 / radius).round(3).toString()
  // Disconnected moves and Bézier control points may lie far outside the drawing.
  try { lines(normalized) }
  catch (e) { throw new Error(key + '：缩放后' + (e as Error).message) }
  return normalized
}

const inset = (p: Path64, mm: number) =>
  inflatePaths([p], -mm * 1000, JoinType.Round, EndType.Polygon, 2, 25).sort((a, b) => area(b) - area(a))

export function inkOn(sheet: Path64[], strokes: Path64[]) {
  const clipper = new Clipper64()
  clipper.addOpenSubject(strokes)
  clipper.addClip(sheet)
  const ink: Path64[] = []
  clipper.execute(ClipType.Intersection, FillRule.NonZero, [], ink)
  return ink
}

// Find a print site using the actual inset, not a bounding box centre
// (which is often outside the dough). The last nonempty inset is a safe
// place for an ornament of that radius even on a crescent-shaped biscuit.
function site(p: Path64, cap: number) {
  let lo = 0, hi = cap, tip = p[0]
  while (hi - lo > .25) {
    const radius = (lo + hi) / 2
    const [core] = inset(p, radius)
    if (core) { lo = radius; tip = core[0] }
    else hi = radius
  }
  return { x: tip.x / 1000, y: tip.y / 1000, r: lo }
}

export function printSite(tile: Path64) {
  const { x, y, r } = site(tile, 23)
  const radius = Math.min(14, r * .81)
  return { x, y, r, radius, printable: radius > 6 }
}

export function ornaments(tile: Path64, index: number, centre: number, border: Path64,
  { x, y, r, radius, printable }: ReturnType<typeof printSite>, punch: string | undefined,
  style: 'stock' | 'quiet' | 'christmas') {
  const stamps: Stamp[] = []
  const turn = (index * 23 % 53) - 26
  if (style === 'christmas' && !printable) {
    const die = miniatures[r < 3.6 ? 0 : index % miniatures.length]
    const d = svgpath(die).scale(radius / 10).rotate(turn).translate(x, y).round(2).toString()
    stamps.push(press(r > 5 ? 1.03 : .86, .57, d))
  } else if (!punch) {
    // Leave the rest quiet when the maker supplies the illustrations.
    const gap = Math.min(3.4, r * .42)
    stamps.push(dots(1.65, [x - gap, y], [x, y], [x + gap, y]))
  } else if (printable) {
    const d = svgpath(punch).scale(radius / 10).rotate(turn).translate(x, y).round(2).toString()
    stamps.push(press(radius > 10 ? 1.29 : 1.04, radius > 10 ? .76 : .62, d))
  } else if (r > 3.15) {
    stamps.push(press(r > 4.8 ? 1.1 : .88, .6, star(x, y, r * .64, 4, turn / 57)))
  } else {
    stamps.push(dots(1.75, [x, y]))
  }

  // Echo the sweep of the rolled tin with a broken fine border. Omit it
  // where the ornament already comes close to the rim.
  const clear = ellipse({ x: Math.round(x * 1000), y: Math.round(y * 1000) }, (radius + 2) * 1000, 0, 48)
  const corners = difference(inset(tile, 3.2), [clear], FillRule.NonZero)
  if (index % 3 !== 2) {
    for (const line of inkOn(corners, [border])) {
      const a = line[0], b = line.at(-1)!
      if (Math.hypot(b.x - a.x, b.y - a.y) < 8000) continue
      const d = 'M' + line.map(p => p.x / 1000 + ' ' + p.y / 1000).join(' L')
      stamps.push(press(1.02, .61, d))
    }
  }
  for (const p of corners.filter(p => area(p) > 50e6).slice(0, 2)) {
    const site2 = site(p, 10)
    if (site2.r < 2 || Math.hypot(site2.x - x, site2.y - y) < radius + 5) continue
    const a = Math.atan2(site2.y - centre, site2.x - centre)
    const b = Math.min(3.8, site2.r * .8)
    const here = (v: number): [number, number] =>
      [site2.x + v * Math.sin(a), site2.y - v * Math.cos(a)]
    if (style !== 'quiet' && site2.r >= (style === 'christmas' ? 4.8 : 6) && stamps.length < 3)
      stamps.push(press(1, .59, star(site2.x, site2.y, b, 4, a)))
    else if (b >= 2.6)
      stamps.push(dots(1.56, here(-b), here(0), here(b)))
    else stamps.push(dots(1.65, here(0)))
  }
  return stamps
}
