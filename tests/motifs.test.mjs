import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { design } from '../src/gift.ts'
import { cutters, festive, motifs } from '../src/motifs.ts'
import { bake } from '../src/bake.ts'
import { lines } from '../src/path.ts'
import { winterPunches } from '../src/filler.ts'

const card = { to: 'A', from: 'B', text: 'A little something.' }
const compact = { step: .225, rings: 7 }

test('the Christmas drawer works on either surface, with winter dies only on the seasonal table', () => {
  const rows = [
    ['candycane', 'gingerbread', 'bauble', 'stocking', 'bell', 'present'],
    ['fir', 'chalet', 'snowman', 'reindeer', 'mitten', 'snowglobe'],
  ]
  assert.deepEqual(Object.keys(festive).sort(), rows.flat().sort())
  assert.equal(Object.keys(cutters).length, Object.keys(motifs).length + rows.flat().length)
  for (const { d } of winterPunches) {
    for (const p of lines(d).flat()) assert.ok(p.length() <= 10, 'winter stamp exceeds footprint')
  }
  for (const names of rows) {
    const recipe = { cookies: names.map(shape => ({ shape, angle: 45 })), card }
    const ordinary = design(recipe)
    const winter = design({ ...recipe, paper: 'christmas' })
    assert.equal(ordinary.pack.paper, 'linen')
    const layout = p => [p.outline, p.dough, p.at]
    assert.deepEqual(ordinary.pieces.map(layout), winter.pieces.map(layout))
    assert.deepEqual(ordinary.pieces.slice(0, 6), winter.pieces.slice(0, 6))
    for (const [i, name] of names.entries()) {
      const piece = ordinary.pieces[i]
      assert.equal(piece.stamps.length, festive[name].strokes.length)
      bake(piece, compact).geometry.dispose()
    }
    for (const piece of winter.pieces.slice(6)) {
      const marks = lines(piece.stamps[0].d)
      assert.ok(marks.length >= 3 && marks.some(([a,b]) => a.distanceTo(b) > .3), 'no blank seasonal offcuts')
    }
  }
})

test('every name in the skill drawer makes a distinct, stamped biscuit in a crowded tin', async () => {
  const guide = await readFile(new URL('../skills/cookie-tin/SKILL.md', import.meta.url), 'utf8')
  const names = guide.split(/\r?\n/).filter(row => row.startsWith('|'))
    .flatMap(row => [...row.matchAll(/`([a-z]+)`/g)].map(match => match[1]))
  assert.deepEqual(names.toSorted(), Object.keys(motifs).sort())
  assert.equal(new Set(names.map(name => motifs[name].d)).size, names.length)

  // The last four slots of a five-piece tin have the smallest automatic sizes.
  // At 45 degrees the fitting step shrinks them further.
  for (let i = 0; i < names.length; i += 4) {
    const tin = i % 8 === 0 ? 'round' : 'square'
    const small = names.slice(i, i + 4).map(shape => ({ shape, angle: 45 }))
    const cookies = [names[(i + 4) % names.length], ...small]
    const { pieces } = design({ tin, cookies, card })
    for (const [j, { shape }] of small.entries()) {
      const piece = pieces[j + 1]
      assert.equal(piece.stamps.length, motifs[shape].strokes.length, shape)
      const { geometry } = bake(piece, compact)
      const marks = geometry.getAttribute('baking')
      assert.ok(marks.array.some((v, k) => k % 4 === 1 && v > .25), shape + ' lost its relief')
      geometry.dispose()
    }
  }
})

test('one recipe can mix a named cutter, replacement engraving and a new silhouette', () => {
  const peaks = 'M27 51 L40 35 L54 54 M48 46 L59 32 L73 51'
  const cookies = ['camera', { shape: 'heart', strokes: [peaks] }, { d: 'M0 0H80V60H0Z' }]
  const { pieces, pack } = design({ cookies, card: { ...card, emblem: 2 } })
  assert.equal(pack.card.emblem, motifs.heart.d)
  const original = design({ cookies: ['camera', 'heart', cookies[2]], card })
  assert.deepEqual(pieces[0], original.pieces[0])
  assert.equal(pieces[1].outline, original.pieces[1].outline)
  assert.notDeepEqual(pieces[1].stamps, original.pieces[1].stamps)
  assert.ok(pieces[2].stamps.length > 0)
})
