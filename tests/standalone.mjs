// Test the archive as received, not a source checkout with developer dependencies.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFile, writeFile, mkdtemp, mkdir, stat } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { parseArgs } from 'node:util'
import { unzipSync } from 'three/addons/libs/fflate.module.js'
import { design } from '../src/gift.ts'
import { finishes, scenes } from '../src/gift-types.ts'

const { values } = parseArgs({ options: { node: { type: 'string' }, python: { type: 'string' } } })
const node = resolve(values.node ?? process.execPath)
const python = values.python ?? (process.platform === 'win32' ? 'python' : 'python3')
const probe = spawnSync(python, ['-I', '-S', '-c', 'import sys; print(sys.executable)'], { encoding: 'utf8' })
assert.equal(probe.status, 0, probe.stderr || 'Python 3.8+ required')
const py = probe.stdout.trim()
const asset = 'cookie-tin-standalone.zip'
const archive = await readFile(join('dist', asset))
await mkdir('work', { recursive: true })
const root = await mkdtemp(resolve('work', 'standalone-'))
const kit = join(root, 'cookie-tin')
for (const [path, data] of Object.entries(unzipSync(archive))) {
  assert.match(path, /^cookie-tin\/(?:(?:oven|references)\/)?[\w.-]+$/)
  const file = join(root, path)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, data)
}
const guide = await readFile(join(kit, 'SKILL.md'), 'utf8')
const download = 'https://github.com/3lmglow/cookie-tin/releases/latest/download/' + asset
for (const doc of [guide, await readFile('README.md', 'utf8')]) {
  assert.ok(doc.includes('](' + download + ')'), 'Missing stable download link: ' + download)
}
for (const [, path] of guide.matchAll(/\]\(([^)]+\.jpg)\)/g)) assert.ok((await stat(join(kit, path))).size)
// A stale ZIP can still bake the original example while missing newer tables.
const catalog = JSON.parse(await readFile(join(kit, 'oven', 'catalog.json'), 'utf8'))
assert.deepEqual(catalog.scenes, Object.keys(scenes))
assert.deepEqual(catalog.finishes, finishes)
for (const scene of catalog.scenes) {
  const template = await readFile(join(kit, 'oven', scene + '.template.html'), 'utf8')
  assert.ok(template.includes('<body data-scene="' + scene + '">'), 'Wrong template: ' + scene)
  assert.ok(guide.includes('`' + scene + '`'), 'Scene missing from the bundled guide: ' + scene)
}
const sample = { scene: 'snow', tin: 'square', cookies: [
  { d: 'M0 10 Q0 0 10 0 H80 Q90 0 90 10 V50 H0Z', secret: '你好</script>☀' },
  'bell', 'mitten',
], card: { to: 'A', from: 'B', text: '🍊 雪花\n</script><b id="intruder">NAME</b> $& __TIN_GROUND__' } }
const input = join(root, '雪 夜', '曲奇.json')
await mkdir(dirname(input))
async function bake(mode, recipe, success = true) {
  await writeFile(input, '\ufeff' + JSON.stringify(recipe))
  const output = join(root, mode, 'Cookie-Tin.html')
  const args = mode === 'node' ? [join(kit, 'bake.cjs')] : ['-I', '-S', join(kit, 'bake.py')]
  if (mode === 'forced') args.push('--browser')
  args.push(input, '--out', output)
  if (mode === 'node') args.push('--preview-svg')
  // A Python-only maker has neither node nor npm on PATH.
  const env = { PATH: mode === 'python' ? root : dirname(node) }
  for (const key of ['SystemRoot', 'WINDIR', 'PATHEXT', 'TMP', 'TEMP', 'LANG'])
    if (process.env[key]) env[key] = process.env[key]
  const r = spawnSync(mode === 'node' ? node : py, args, { cwd: root, env, encoding: 'utf8', timeout: 90000 })
  assert.ifError(r.error)
  if (!success) {
    assert.equal(r.status, 1)
    assert.match(r.stderr, /Cookie Tin:/)
    return r.stderr
  }
  assert.equal(r.status, 0, r.stderr)
  assert.equal(r.stdout.trim().split(/\r?\n/).at(-1), output)
  const html = await readFile(output, 'utf8')
  assert.ok(!html.includes('<b id="intruder">') && !html.includes('__TIN_NOTICES__'))
  assert.ok(html.includes('data:font/woff2;base64,') && html.includes('id="third-party-notices"'))
  assert.ok(!/<script[^>]* src=|<link[^>]*href=/i.test(html))
  const data = JSON.parse(html.match(/<script id="parcel" type="application\/json">(.*?)<\/script>/s)[1])
  const deferred = mode === 'python' || mode === 'forced'
  assert.equal(html.includes('id="tin-layout"'), deferred)
  if (deferred) assert.ok(html.includes('Boost Software License'))
  console.log(mode, Buffer.byteLength(html), 'bytes')
  return data
}

const { round, pack, pieces, postmark } = design(sample)
const expected = JSON.parse(JSON.stringify({ round, pack, pieces, postmark }))
assert.deepEqual(await bake('node', sample), expected)
assert.match(await readFile(join(root, 'node', 'preview.svg'), 'utf8'), /<svg /)
assert.deepEqual(await bake('auto', sample), expected)
assert.deepEqual(await bake('python', sample), sample)
assert.deepEqual(await bake('forced', sample), sample)

for (const patch of [
  { scene: '../outside' }, { finish: 'constructor' }, { cookies: [{ d: '<script/>' }] },
  { card: { ...sample.card, font: '../not-a-font' } }, { cookies: ['invalid'] },
  { prints: ['url(http://example.invalid)'] }, { card: { ...sample.card, text: 'x'.repeat(1801) } },
]) {
  for (const mode of ['node','python']) await bake(mode, { ...sample, ...patch }, false)
}
const overlap = { ...sample, cookies: ['bell','house'].map(shape => ({ shape, x: 79, y: 79, size: 38 })) }
assert.match(await bake('auto', overlap, false), /重叠|相撞|相交|间距|相碰|太近|碰撞|间隙/)
assert.deepEqual(await bake('python', overlap), overlap)
console.log('Offline kit: identical prepared geometry, Python-only assembly, validation and literal text OK')
