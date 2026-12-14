export const maxTriangles = 1_600_000

// Centre and toasted edge are sRGB fractions. The baker, preview and renderer
// share this palette; each flavour has a repeatable crumb texture.
export const doughs = {
  butter:       { centre: [.990, .820, .532], toast: [.798, .456, .177], grain:  .98, leaf: 0,   seed: 634 },
  milk:         { centre: [.994, .921, .762], toast: [.824, .600, .371], grain:  .91, leaf: 0,   seed: 45  },
  ginger:       { centre: [.859, .552, .315], toast: [.603, .283, .134], grain: 1.03, leaf: 0,   seed: 628 },
  honey:        { centre: [.966, .717, .395], toast: [.740, .408, .154], grain:  .94, leaf: 0,   seed: 708 },
  matcha:       { centre: [.608, .736, .375], toast: [.506, .447, .181], grain: 1.13, leaf: 1,   seed: 992 },
  pistachio:    { centre: [.824, .849, .555], toast: [.651, .532, .254], grain:  .99, leaf: .27, seed: 544 },
  cocoa:        { centre: [.499, .311, .246], toast: [.294, .154, .116], grain: 1.14, leaf: 0,   seed: 423 },
  sesame:       { centre: [.776, .711, .639], toast: [.575, .446, .332], grain: 1.10, leaf: .19, seed: 133 },
  strawberry:   { centre: [.933, .629, .567], toast: [.712, .359, .227], grain:  .97, leaf: .36, seed: 327 },
  purplePotato: { centre: [.710, .552, .658], toast: [.536, .314, .279], grain: 1.06, leaf: .13, seed: 251 },
  redVelvet:    { centre: [.706, .310, .278], toast: [.461, .189, .127], grain: 1.04, leaf: 0,   seed: 866 },
} as const
export type Dough = keyof typeof doughs

// Millimetres, in the same Y-down coordinates an illustrator uses in SVG.
export type Stamp = { d: string; width: number; depth: number }
export type Biscuit = {
  name: string
  dough: Dough
  outline: string
  thickness: number
  stamps: Stamp[]
  center: [number, number]
  at: [number, number]
  turn: number
}

export const press = (width: number, depth: number, d: string): Stamp => ({ d, width, depth })

export function star(x: number, y: number, r: number, count: number, turn = 0) {
  const points = []
  for (let i = 0; i < count * 2; i++) {
    const a = turn + i * Math.PI / count
    const t = i % 2 ? r * (count === 4 ? 0.34 : 0.52) : r
    points.push((i ? 'L' : 'M') + (x + t * Math.sin(a)) + ' ' + (y - t * Math.cos(a)))
  }
  return points.join(' ') + ' Z'
}

// A round punch has a centre line of effectively zero length.
export function dots(width: number, ...points: [number, number][]) {
  return press(width, width * 0.45, points.map(([x, y]) => 'M' + x + ' ' + y + ' h0.01').join(' '))
}
