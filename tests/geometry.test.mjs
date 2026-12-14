import assert from 'node:assert/strict'
import test from 'node:test'
import { cutter, lines } from '../src/path.ts'
import { bake } from '../src/bake.ts'
import { design } from '../src/gift.ts'
import moon from '../gifts/moon.json' with { type: 'json' }
import garden from '../gifts/garden.json' with { type: 'json' }
import { Clipper, EndType, FillRule, JoinType } from 'clipper2-ts'

test('curves, relative commands, winding and open detail lines', () => {
  const forward = cutter('M0 0 h10 v10 H0 Z')
  const reversed = cutter('M0 0 v10 h10 V0 Z')
  const area = ring => ring.reduce((a, p, i) => a + p.cross(ring[(i + 1) % ring.length]), 0) * 0.5
  assert.ok(Math.abs(area(forward) - 100) < 0.1)
  assert.ok(Math.abs(area(reversed) - 100) < 0.1)
  assert.ok(lines('M0 0 C3 0 7 3 7 0 S14 3 14 0 Q15 2 16 0 t3 0').length > 20)
})

test('reject markup, arcs, open cuts, holes, crossing, thin bridges, unbounded input', () => {
  for (const path of [
    '<svg onload="alert(1)"><path d="M0 0 H10 V10 Z"/></svg>',
    'M0 0 A10 10 0 1 1 20 0Z',
    'M0 0 L10 0 L10 10',
    'M0 0 H10 V10 H0 Z M1 1 V2 H2 Z',
    'M0 0 L15 12 L0 12 L11 0 Z',
    'M0 0H24V10H16V1H8V10H0Z',
    'M1e400 0L10 0L0 10Z',
    'M0 0H20V10H0Z' + ' '.repeat(8500),
  ]) assert.throws(() => cutter(path), undefined, path.slice(0, 60))
})

function verifyMesh(g) {
  const p = g.attributes.position
  const indices = g.index.array
  const sizes = [p, g.attributes.normal, g.attributes.baking]
  for (const attr of sizes) assert.ok(attr.array.every(Number.isFinite))
  const edges = new Map()
  const edge = (a, b) => {
    const k = Math.min(a, b) * p.count + Math.max(a, b)
    const direction = a < b ? 1 : -1
    if (edges.has(k)) {
      assert.equal(edges.get(k), -direction, 'Edge must be used twice with opposite directions')
      edges.set(k, 0)
    } else edges.set(k, direction)
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i], b = indices[i + 1], c = indices[i + 2]
    edge(a, b); edge(b, c); edge(c, a)
    const dx = p.getX(b) - p.getX(a), dy = p.getY(b) - p.getY(a), dz = p.getZ(b) - p.getZ(a)
    const ex = p.getX(c) - p.getX(a), ey = p.getY(c) - p.getY(a), ez = p.getZ(c) - p.getZ(a)
    const twiceArea = Math.hypot(dy * ez - dz * ey, dz * ex - dx * ez, dx * ey - dy * ex)
    assert.ok(twiceArea > 1e-9, 'Collapsed triangle')
  }
  assert.ok([...edges.values()].every(value => value === 0), 'No open boundaries')
  assert.equal(p.count - edges.size + indices.length / 3, 2, 'Closed surface with no handles')
}

function verifyBoard(t, gift, quality) {
  const { pieces, round } = gift
  const runX = round ? 0 : 69, runY = round ? 0 : 69, radius = round ? 80 : 10
  assert.equal(new Set(pieces.map(p => p.name)).size, pieces.length)
  const borders = []
  let surface = 0, triangles = 0
  for (const recipe of pieces) {
    const { rim, geometry } = bake(recipe, quality)
    verifyMesh(geometry)
    const p = geometry.attributes.position, baking = geometry.attributes.baking
    let deep = 0, base = 0
    for (let k = 0; k < p.count; k++) {
      if (baking.getY(k) > 0.25 && p.getZ(k) < recipe.thickness - 0.35) deep++
      if (p.getZ(k) === 0) base++
    }
    assert.ok(deep > 20, recipe.name + ' lacks physical groove')
    assert.ok(base > rim.length, recipe.name + ' base must rest on the liner')
    triangles += geometry.index.count / 3
    const [x, y] = recipe.at
    const c = Math.cos(recipe.turn), s = Math.sin(recipe.turn)
    const ring = rim.map(pt => ({
      x: Math.round((x + c * pt.x - s * pt.y) * 1000),
      y: Math.round((-y + s * pt.x + c * pt.y) * 1000),
    }))
    surface += Math.abs(Clipper.area(ring))
    // Actual distorted top edge + clearance for each side's maximum oven spread.
    const edge = Clipper.inflatePaths([ring], 350, JoinType.Round, EndType.Polygon)
    for (const other of borders)
      assert.equal(Clipper.intersect(edge, other.edge, FillRule.NonZero).length, 0,
        recipe.name + ' meets ' + other.name)
    for (const pt of ring) {
      const distance = Math.hypot(Math.max(0, Math.abs(pt.x) - runX * 1000), Math.max(0, Math.abs(pt.y) - runY * 1000))
      assert.ok(distance < (radius + 1) * 1000, recipe.name + ' crosses the liner')
    }
    borders.push({ edge, name: recipe.name })
    geometry.dispose()
  }
  const ratio = surface / ((4 * (runX + radius) * (runY + radius) - radius ** 2 * (4 - Math.PI)) * 1e6)
  t.diagnostic(triangles + ' triangles; ' + (ratio * 100).toFixed(1) + '% of the board covered')
  assert.ok(ratio > .84 && ratio < .97)
  assert.ok(triangles < 1000000)
}

test('round sample bakes into separate closed manifolds in desktop quality', t => {
  verifyBoard(t, design(moon), { step: 0.175, rings: 9 })
})

test('square sample bakes into separate closed manifolds in compact mobile quality', t => {
  verifyBoard(t, design(garden), { step: 0.225, rings: 7 })
})
