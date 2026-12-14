import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { area, difference, ellipse, EndType, FillRule, inflatePaths, intersect, JoinType } from 'clipper2-ts'
import { bake } from '../src/bake.ts'
import { design } from '../src/gift.ts'
import { motifs } from '../src/motifs.ts'
import { puzzle } from '../src/puzzle.ts'
import { lines } from '../src/path.ts'

const palette = ['butter', 'matcha', 'cocoa', 'ginger']
const make = (name, options = {}) => ({ name, shape: motifs[name] ? name : undefined, dough: 'butter', ...motifs[name], ...options })

// Work from the baked rims, not the clipping plan: both the noise and each
// biscuit's 3D placement can affect clearance.
function verify(t, round, heroes, flavours = palette) {
  const { pieces } = puzzle(round, heroes, flavours)
  assert.deepEqual(pieces.slice(0, heroes.length).map(p => p.name), heroes.map(h => h.name))
  verifyPieces(t, round, pieces, heroes.length, flavours)
  return pieces
}

function verifyPieces(t, round, pieces, count, flavours, checkGaps = false) {
  assert.ok(pieces.length > count && pieces.length < 30)
  let surface = 0, triangles = 0
  const borders = []
  for (let idx = 0; idx < pieces.length; idx++) {
    const piece = pieces[idx]
    assert.ok(flavours.includes(piece.dough))
    assert.ok(piece.stamps.length > 0)
    const { geometry, rim } = bake(piece)
    assert.ok(geometry.attributes.position.array.every(Number.isFinite))
    const marks = geometry.attributes.baking
    assert.ok(marks.array.some((value, i) => i % 4 === 1 && value > .25), piece.name + ' lacks relief')
    triangles += geometry.index.count / 3
    const ring = rim.map(p => ({
      x: Math.round((p.x + piece.at[0]) * 1000),
      y: Math.round((p.y - piece.at[1]) * 1000),
    }))
    for (const { x, y } of ring) {
      const run = round ? 0 : 69000
      const radius = round ? 80000 : 10000
      assert.ok(Math.hypot(Math.max(0, Math.abs(x) - run), Math.max(0, Math.abs(y) - run)) < radius)
    }
    const pieceArea = Math.abs(area(ring)) / 1e6
    if (idx >= count) assert.ok(pieceArea > 110, piece.name + ' is too tiny: ' + pieceArea.toFixed(1))
    surface += pieceArea
    const edge = inflatePaths([ring], 350, JoinType.Round, EndType.Polygon)
    for (const other of borders)
      assert.deepEqual(intersect(edge, other.edge, FillRule.NonZero), [], piece.name + ' touches ' + other.name)
    borders.push({ name: piece.name, edge, ring })
    geometry.dispose()
  }
  const coverage = surface / (round ? Math.PI * 6400 : 158 ** 2 - (4 - Math.PI) * 100)
  t.diagnostic(`${pieces.length} pieces, ${triangles} triangles, ${(coverage * 100).toFixed(1)}% covered`)
  assert.ok(coverage > .82 && coverage < .98)
  assert.ok(triangles < 1200000)
  if (checkGaps) {
    // A decent area ratio alone used to hide several 8–10 mm holes near
    // the umbrella. Sweep a 5 mm probe over the actual baked silhouettes.
    const offset = (paths, r) => inflatePaths(paths, r, JoinType.Round, EndType.Polygon, 2, 15)
    const core = round ? [ellipse({ x: 0, y: 0 }, 77500, 77500, 216)] :
      offset([[{ x: -69000, y: -69000 }, { x: 69000, y: -69000 },
        { x: 69000, y: 69000 }, { x: -69000, y: 69000 }]], 7500)
    const covered = offset(borders.map(b => b.ring), 2500)
    assert.deepEqual(difference(core, covered, FillRule.NonZero), [], 'bare paper inside the puzzle')
  }
}

test('a custom SVG plus a second shape recut the round tin with clear seams', t => {
  const fox = make('fox', {
    d: 'M2 10 L2 1 L8 5 Q12 3 16 5 L22 1 V10 C29 28 -5 28 2 10Z',
    strokes: ['M6 11 Q8 14 10 11 M14 11 Q16 14 18 11 M11 15 H13'],
    x: 50, y: 84, size: 64, angle: -8,
  })
  const heart = make('heart', { dough: 'cocoa', x: 115, y: 63, size: 48 })
  const result = verify(t, true, [fox, heart])
  assert.deepEqual(result[0].at, [-30, 4])
  assert.equal(result[1].dough, 'cocoa')
  const eyes = lines(result[0].stamps[0].d)
  assert.ok(eyes[0][0].y > eyes.at(-2)[1].y)
})

test('square box: automatic placement for three different cutters', t => {
  verify(t, false, [make('cat'), make('star', { dough: 'ginger' }), make('leaf', { dough: 'matcha' })])
})

test('square and round boxes: five dense builtin heroes stay collision-free with no tiny crumbs', t => {
  const five = ['butter', 'ginger', 'honey', 'milk', 'sesame']
  const heroes = [
    make('cat', { dough: 'butter' }),
    make('house', { dough: 'ginger' }),
    make('flower', { dough: 'honey' }),
    make('book', { dough: 'milk' }),
    make('whale', { dough: 'sesame' }),
  ]
  verify(t, false, heroes, five)
  verify(t, true, heroes, five)
})

test('a small, opposite-winding interior cutter is framed by solid pieces', t => {
  verify(t, true, [make('bare', { d: 'M1 1V20H20V1Z', strokes: [], size: 18, x: 112, y: 53 })])
})

test('the rain story fits nine custom drawings and independent prints in a round tin', async t => {
  const recipe = JSON.parse(await readFile(new URL('../gifts/rain.json', import.meta.url), 'utf8'))
  const { pieces, printSlots, round } = design(recipe)
  assert.equal(new Set(recipe.cookies.map(c => c.d)).size, 9)
  assert.ok(recipe.prints.length > 0 && printSlots >= recipe.prints.length)
  verifyPieces(t, round, pieces, recipe.cookies.length, recipe.palette, true)
  const plain = design({ ...recipe, prints: [], card: { ...recipe.card, emblem: 9 } })
  assert.equal(plain.pack.card.emblem, recipe.cookies[8].d)
  assert.equal(printSlots, plain.printSlots)
  const layout = p => [p.outline, p.dough, p.at]
  assert.deepEqual(pieces.map(layout), plain.pieces.map(layout))
  assert.deepEqual(pieces.slice(0, 9), plain.pieces.slice(0, 9))
})

test('the festive square keeps the miniature train, tree and other silhouettes tightly nested', async t => {
  const recipe = JSON.parse(await readFile(new URL('../gifts/christmas.json', import.meta.url), 'utf8'))
  const { pieces, pack, round } = design(recipe)
  assert.equal(round, false)
  assert.equal(pack.paper, 'christmas')
  assert.equal(recipe.prints, undefined, 'the example should use automatic Christmas stamps')
  for (const piece of pieces.slice(recipe.cookies.length))
    assert.ok(lines(piece.stamps[0].d).some(([a, b]) => a.distanceTo(b) > .25))
  verifyPieces(t, round, pieces, recipe.cookies.length, recipe.palette, true)
})

test('even a tilted set of headphones leaves room for dough between the ear cups', t => {
  const cookies = ['guitar', 'headphones', 'palette', 'yarn'].map(shape => ({ shape, angle: 45 }))
  const { pieces } = design({ tin: 'square', cookies, card: { to: 'A', from: 'B', text: 'Music.' } })
  verifyPieces(t, false, pieces, 4, ['butter', 'matcha', 'cocoa', 'milk'], true)
})

test('automatic layouts give original silhouettes more room without crowding out the moulds', t => {
  const custom = i => make('sketch'+i, { d: 'M10 5H60Q70 5 70 15V70Q70 80 60 80H10Q0 80 0 70V15Q0 5 10 5Z', strokes: [] })
  const group = [custom(1), custom(2), { ...custom(3), angle: 15 }, make('house'), make('cat'), make('book'), make('leaf')]
  const span = piece => {
    const xs = lines(piece.outline, true).map(([p]) => p.x)
    return Math.max(...xs) - Math.min(...xs)
  }
  for (const round of [false, true]) {
    const pieces = verify(t, round, group)
    assert.ok(span(pieces[0]) > span(pieces[1]))
    assert.ok(span(pieces[1]) > 1.26 * Math.max(...pieces.slice(3,7).map(span)))
    assert.deepEqual(pieces, puzzle(round, group, palette).pieces)
  }
})

test('automatic sizes fit a broad lead and a slender one without tiny neighbours or a single-colour ground', t => {
  const wide = 'M0 5Q0 0 5 0H85Q90 0 90 5V85Q90 90 85 90H5Q0 90 0 85Z'
  const slender = 'M10 0H34Q40 0 40 6V84Q40 90 34 90H10Q4 90 4 84V6Q4 0 10 0Z'
  const flavours = ['milk', 'honey', 'redVelvet', 'purplePotato', 'strawberry']
  const card = { to: 'A', from: 'B', text: 'Once upon a Christmas.' }
  for (const [tin, cookies] of [
    ['round', Array.from({ length: 3 }, () => ({ d: wide, angle: 45 }))],
    ['square', [{ d: slender, angle: -36 }, { d: wide, angle: 1 },
      ...['present', 'book', 'reindeer', 'fir', 'letter', 'headphones', 'cat']
        .map((shape, i) => ({ shape, angle: ((i + 2) * 37 + 9) % 90 - 45 }))]],
  ]) {
    const { round, pieces } = design({ scene: 'hearth', tin, cookies, card, palette: flavours })
    const board = round ? Math.PI * 6400 : 158 ** 2 - (4 - Math.PI) * 100
    const surface = new Map()
    for (const [i, piece] of pieces.entries()) {
      const rim = lines(piece.outline, true).map(([p]) => ({ x: Math.round(p.x * 1000), y: Math.round(p.y * 1000) }))
      const occupied = Math.abs(area(rim)) / 1e6
      surface.set(piece.dough, (surface.get(piece.dough) ?? 0) + occupied)
      if (i >= cookies.length) continue
      assert.ok(occupied <= board * .1801)
      // Undo the orientation to measure the actual cutter, not its rotated bounds.
      const turn = cookies[i].angle * Math.PI / 180
      const span = a => {
        const coords = rim.map(p => p.x * Math.cos(a) + p.y * Math.sin(a))
        return (Math.max(...coords) - Math.min(...coords)) / 1000
      }
      const size = Math.max(span(turn), span(turn + Math.PI / 2))
      assert.ok(size >= (cookies[i].d ? 27 : 24) - .01 && size <= 84.01)
    }
    assert.ok(Math.max(...surface.values()) / board < .4)
    verifyPieces(t, round, pieces, cookies.length, flavours, true)
  }
})

test('a hand-placed centre and eight rotated neighbours share a square tin', t => {
  const heroes = [make('flower', { size: 60, x: 80, y: 78 }), ...[
    'cat', 'house', 'book', 'leaf', 'heart', 'whale', 'star', 'moon',
  ].map((name, i) => make(name, { angle: 15 * i }))]
  const result = verify(t, false, heroes)
  assert.deepEqual(result[0].at, [1, -1])
  assert.deepEqual(result, puzzle(false, heroes, palette).pieces)
})

test('five rotating shapes get a reproducible plate even when the corners stick out', () => {
  const heroes = [45, 90, 0, -16, 27].map((angle, i) => make('box' + i, {
    angle, d: 'M0 0H22V22H0Z', strokes: [], dough: palette[i % palette.length],
  }))
  const { pieces: plate } = puzzle(true, heroes, palette)
  assert.deepEqual(plate, puzzle(true, heroes, palette).pieces)
  assert.equal(new Set(plate.map(p => p.name)).size, plate.length)
  assert.ok(plate.slice(5).every(p => p.stamps.length > 0))
})

test('the board rejects overlap, overhang, oversized perimeter, off-biscuit strokes and unsafe geometry', () => {
  for (const item of [
    [], [make('heart'), make('moon', { x: 50, y: 87 })], [make('heart', { x: 8 })],
    [make('cat', { d: 'M2 2L16 20L22 2L0 16Z' })],
    [make('cat', { d: 'M0 0H24V10H16V1H8V10H0Z', size: 20 })],
    [make('cat', { strokes: ['<path/>'] })],
  ]) assert.throws(() => puzzle(true, item, palette))
  assert.throws(() => puzzle(true, [make('cat', { strokes: ['M1 1L3 2'] })], palette), /strokes\[0\]/)
  assert.throws(() => puzzle(true, [make('box', { d: 'M30 30H70V70H30Z', strokes: ['M0 50H34'], size: 60 })], palette), /超过一半落在饼干外/)
  assert.throws(() => puzzle(true, [make('cat', { strokes: ['M12 50' + 'H85H12'.repeat(22)] })], palette), /压花线条过密/)
  assert.throws(() => puzzle(true, [make('whale', { size: 15 })], palette), /原图坐标/)
  const denseStar = Array.from({ length: 24 }, (_, i) => {
    const a = i * Math.PI / 12, r = i % 2 ? 22 : 48
    return (i ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1)
  }).join(' ') + ' Z'
  assert.throws(() => puzzle(true, [make('star12', { d: denseStar, strokes: [], size: 120 })], palette), /周长.*超过上限 550 mm/)
})
