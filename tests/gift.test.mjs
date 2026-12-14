import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { build } from 'vite'
import { tinBuild } from '../vite.config.ts'
import { design } from '../src/gift.ts'
import { motifs } from '../src/motifs.ts'
import { bake } from '../src/bake.ts'
import { crumb } from '../src/grain.ts'
import { lines } from '../src/path.ts'

const card = { to: 'A', from: 'B', text: '那扇窗还亮着。' }
const minimal = { cookies: ['house'], card }

test('the recipes in the agent guide are complete and bake without editing the engine', async () => {
  const guide = await readFile(new URL('../skills/cookie-tin/SKILL.md', import.meta.url), 'utf8')
  const examples = [...guide.matchAll(/`{3}json\r?\n([\s\S]*?)`{3}/g)]
  assert.ok(examples.length >= 2)
  for (const [, json] of examples) {
    const raw = JSON.parse(json)
    const { pieces, pack } = design(raw)
    assert.equal(pack.card.text, raw.card.text)
    assert.ok(pieces.length > raw.cookies.length)
    assert.ok(new Set(pieces.map(p => p.dough)).size <= 5)
    for (const p of pieces) bake(p).geometry.dispose()
  }
})

test('change packing without redrawing the board and echo the selected cutter', () => {
  const a = design(minimal)
  const b = design({ ...minimal, finish: 'navy', paper: 'cotton', card: { ...card, style: 'fold' } })
  assert.deepEqual(a.pieces, b.pieces)
  assert.notDeepEqual(a.pack, b.pack)
  assert.equal(a.pack.card.emblem, motifs.house.d)
  assert.equal(a.pack.hero, 0)
  const custom = { d: 'M0 0H10V8H0Z', dough: 'sesame' }
  const c = design({ cookies: ['flower', custom], card: { ...card, emblem: 2 }, palette: ['milk', 'honey', 'sesame'] })
  assert.equal(c.pack.card.emblem, custom.d)
  assert.equal(c.pack.hero, 1)
  assert.equal(c.pieces[1].dough, 'sesame')
  assert.ok(c.pieces.every(p => ['milk', 'honey', 'sesame'].includes(p.dough)))
})

test('flavour choices change the crumb, not the drawing, positions or border cuts', () => {
  const shapes = ['mug', 'book', 'cat', 'leaf', 'bell']
  const original = design({ scene: 'post', card, cookies: shapes })
  const palette = ['milk', 'butter', 'strawberry', 'purplePotato', 'redVelvet']
  const cookies = shapes.map((shape, i) => ({ shape, dough: palette[i] }))
  const painted = design({ scene: 'post', card, cookies, palette })
  assert.deepEqual(painted.pieces.slice(0, shapes.length).map(p => p.dough), palette)
  assert.ok(painted.pieces.every(p => palette.includes(p.dough)))
  const withoutFlavour = ({ dough, ...piece }) => piece
  assert.deepEqual(painted.pieces.map(withoutFlavour), original.pieces.map(withoutFlavour))
  assert.deepEqual(painted.pack, original.pack)
  const grains = palette.slice(2).map(dough => crumb(dough, true))
  for (const [i, texture] of grains.entries()) {
    const data = texture.image.data
    assert.ok(data.some(v => v !== 0))
    for (const other of grains.slice(0, i)) assert.notDeepEqual(data, other.image.data)
    texture.dispose()
  }
})

test('one scene selects matching stationery and enamel, never a different batch of cookies', () => {
  const morning = design({ ...minimal, paper: 'christmas' })
  for (const [scene, finish, style] of [
    ['morning', 'jade', 'seal'], ['hearth', 'cranberry', 'fold'],
    ['snow', 'navy', 'cotton'], ['post', 'ivory', 'postcard'],
    ['sugarplum', 'rose', 'seal'], ['midnight', 'violet', 'fold'],
  ]) {
    const gift = design({ ...minimal, scene })
    assert.equal(gift.pack.scene, scene)
    assert.equal(gift.pack.paper, 'christmas')
    assert.equal(gift.pack.finish, finish)
    assert.equal(gift.pack.card.style, style)
    assert.equal(gift.postmark, 'CHRISTMAS EVE')
    assert.deepEqual(gift.pieces, morning.pieces)
  }
  const custom = design({ ...minimal, scene: 'snow', finish: 'cranberry', card: { ...card, style: 'seal' } })
  assert.equal(custom.pack.finish, 'cranberry')
  assert.equal(custom.pack.card.style, 'seal')
  assert.equal(custom.pack.scene, 'snow')
  assert.equal(custom.pack.card.text, card.text)
})

test('each custom border sketch is stamped once, in order, with no recutting', () => {
  const { pieces, printSlots } = design(minimal)
  assert.ok(printSlots >= 2 && printSlots < 20)
  const first = 'M0 0 L10 10'
  const second = 'M4 5 h4 m2 0 h4'
  const printed = design({ ...minimal, prints: [first, second] }).pieces
  assert.deepEqual(printed.map(p => p.outline), pieces.map(p => p.outline))
  const strokes = printed.slice(1).map(p => lines(p.stamps[0].d))
  const drawings = strokes.filter(paths => paths.some(([a, b]) => a.distanceTo(b) > 1))
  assert.deepEqual(drawings.map(s => s.length), [1, 2])
  assert.deepEqual(design({ ...minimal, prints: ['M50 25 l20 20', second] }).pieces, printed)
  assert.throws(() => design({ ...minimal, prints: Array(printSlots + 1).fill(first) }), /块边角能放下图案/)
})

test('only the chosen cookie carries a note; private words never influence cutters or wrapping', () => {
  const sketch = { d: 'M0 0H12V17H0Z' }
  const original = { card, scene: 'post', cookies: ['book', sketch, 'cat'], prints: ['M0 0 L30 25'] }
  const a = design(original)
  const b = design({ ...original, cookies: ['book', { ...sketch, secret: '想起你。\r\n☀' }, 'cat'] })
  assert.deepEqual(b.pack.secrets, [null,'想起你。\n☀',null])
  assert.deepEqual(b.pieces, a.pieces)
  assert.equal(b.pack.accents[1], sketch.d)
  assert.deepEqual(b.pack.accents, a.pack.accents)
  for (const secret of [null, '', '\u200B', '\u202E', 42, {}, '长'.repeat(33)])
    assert.throws(() => design({ card, cookies: [{ shape: 'cat', secret }] }), /cookies\[0\]\.secret/)
})

test('reject unknown fields, BiDi/invisible controls, out-of-budget drawings and invalid combinations', () => {
  for (const patch of [
    { tin: '__proto__' }, { finish: 'constructor' }, { paper: 'css' }, { postmark: 'a\nb' }, { img: 'file' },
    { scene: '../snow' }, { scene: 'constructor' }, { scene: null }, { scene: 'post', paper: 'sage' },
    { message: 'hello' },
    { cookies: [] }, { cookies: Array(10).fill('house') }, { cookies: ['constructor'] },
    { prints: 'M1 1L3 2' }, { prints: ['<path/>'] }, { prints: Array(21).fill('M0 0 L1 1') },
    { prints: ['M1 2h0.001'] }, { prints: ['M0 1' + 'H50H0'.repeat(12)] },
    { cookies: ['milk', 'butter', 'matcha', 'cocoa', 'honey', 'ginger'].map(dough => ({ shape: 'book', dough })) },
    { cookies: [{ shape: 'star', size: 2 }] }, { cookies: [{ shape: 'star', x: 1 }] },
    { cookies: [{ d: '<svg/>' }] }, { cookies: [{ shape: 'book', d: 'M0 0H1V1Z' }] },
    { cookies: [{ shape: 'house', strokes: ['url(data)'] }] }, { cookies: [{ shape: 'house', angle: NaN }] },
    { cookies: [{ shape: 'cat', dough: 'lagoon' }] }, { cookies: [{ shape: 'cat', color: '#FF0000' }] },
    { palette: ['butter', 'cocoa', 'matcha', 'milk', 'ginger', 'honey'] },
    { palette: ['butter', 'butter', 'milk'] }, { palette: ['mint', 'milk', 'butter'] },
    { cookies: [{ shape: 'leaf', dough: 'matcha' }], palette: ['butter', 'milk', 'cocoa'] },
    { card: { ...card, emblem: 2 } }, { card: { ...card, font: 'https://example.invalid' } },
    { card: { ...card, text: 'x'.repeat(1801) } }, { card: { ...card, style: 'page' } },
    { card: { ...card, to: '  ' } }, { card: { ...card, to: '\u200B' } },
    { card: { ...card, to: 'E\u202EL' } }, { card: { ...card, html: 'x' } }, { card: null },
    JSON.parse('{"__proto__":{"tin":"square"}}'),
  ]) assert.throws(() => design({ ...minimal, ...patch }), undefined, JSON.stringify(patch).slice(0, 70))
})

test('the single file stores a private letter as inert JSON, with offline licenses and no sample letter', async () => {
  const literal = 'Hi & </ScRiPt><b id="untrusted">literal</b>\n\n__VITE_PRELOAD__ 纸和笔。'
  const secret = '悄悄话</script><em>test</em>'
  const gift = design({ cookies: [{ shape: 'house', secret }], postmark: '<A & B>', card: { ...card, text: literal } })
  const config = tinBuild(gift.round, gift, 'dist/tests')
  const result = await build({ ...config, configFile: false, logLevel: 'warn', build: { ...config.build, write: false } })
  assert.equal(result.output.length, 1)
  const html = result.output[0].source
  assert.ok(!html.includes('<b id="untrusted">'))
  const parcel = JSON.parse(html.match(/<script id="parcel" type="application\/json">(.*?)<\/script>/s)[1])
  assert.equal(parcel.pack.card.text, literal)
  assert.equal(parcel.pack.secrets[0], secret)
  assert.ok(!html.includes(secret))
  assert.equal(html.split('悄悄话').length, 2, 'never inline a second copy into executable code')
  assert.equal(parcel.postmark, '<A & B>')
  assert.ok(html.includes('data:font/woff2;base64,'))
  assert.ok(!html.includes('modulepreload'))
  const sample = JSON.parse(await readFile(new URL('../gifts/christmas.json', import.meta.url), 'utf8'))
  assert.ok(!html.includes(sample.card.text.split('\n')[0]))
  for (const c of sample.cookies) if (c.secret) assert.ok(!html.includes(c.secret.split('\n')[0]))
  const license = await readFile(new URL('../LICENSE', import.meta.url), 'utf8')
  const notice = await readFile(new URL('../NOTICE', import.meta.url), 'utf8')
  const normalize = s => s.replaceAll('&lt;', '<').replaceAll('&amp;', '&').replace(/\s+/g, ' ').trim()
  const project = html.match(/<template id="cookie-tin-license"><pre>(.*?)<\/pre><\/template>/s)[1]
  assert.equal(normalize(project), normalize(license))
  assert.ok(project.startsWith('MIT License') && project.includes('Copyright (c)'))
  assert.ok(project.includes('The above copyright notice and this permission notice'))
  const bundled = normalize(html.match(/<template id="third-party-notices"><pre>(.*?)<\/pre><\/template>/s)[1])
  assert.ok(bundled.includes(normalize(notice)))
  for (const pkg of ['three', 'svgpath', 'delaunator', 'simplex-noise', 'robust-predicates',
    '@fontsource/caveat', '@fontsource/lxgw-wenkai']) {
    const terms = await readFile(new URL('../node_modules/' + pkg + '/LICENSE', import.meta.url), 'utf8')
    assert.ok(bundled.includes(normalize(terms)), 'Missing or truncated license: ' + pkg)
  }
})
