import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { build as bundle } from 'esbuild'
import { build } from 'vite'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import { backgrounds, tinTemplate } from '../../vite.config.ts'
import { finishes, styles, scenes, papers, fonts } from '../../src/gift-types.ts'
import { cutters } from '../../src/motifs.ts'
import { doughs } from '../../src/recipe.ts'
import { maxCookies } from '../../src/puzzle.ts'
import { maxPrints } from '../../src/filler.ts'
import { typecase } from './typecase.mjs'

const text = file => readFile(file, 'utf8')
// GitHub's releases/latest/download link needs the same asset name in every release.
const archive = 'dist/cookie-tin-standalone.zip'
const files = {}
function include(path, bytes) {
  files['cookie-tin/' + path] = Buffer.from(bytes)
}

// No recursive copying: neither local recipes nor any part of the developer's
// working directory can enter the archive by accident.
const guide = await text('skills/cookie-tin/SKILL.md')
include('SKILL.md', guide.replace('../../gifts/christmas-cutters.jpg', 'references/christmas-cutters.jpg')
  .replace('src/motifs.ts', 'references/motifs.json'))
include('references/motifs.json', JSON.stringify(cutters, null, 2))
include('references/cutters.jpg', await readFile('skills/cookie-tin/references/cutters.jpg'))
include('references/christmas-cutters.jpg', await readFile('gifts/christmas-cutters.jpg'))
include('bake.py', await readFile('tools/standalone/bake.py'))
include('LICENSE', await readFile('LICENSE'))
const clipper = 'clipper2-ts · TypeScript port by Jeremy Tribby · Clipper2 Copyright Angus Johnson 2010-2025\n' +
  await text('node_modules/clipper2-ts/LICENSE')
const terms = [await text('NOTICE'), clipper]
for (const name of ['three', 'delaunator', 'robust-predicates', 'simplex-noise', 'svgpath', '@fontsource/caveat',
  '@fontsource/lxgw-wenkai', '@fontsource-variable/noto-serif-sc']) {
  terms.push(name + '\n' + (name.endsWith('noto-serif-sc') ? 'Copyright 2012 Google Inc. All Rights Reserved.\n' : '') +
    await text('node_modules/' + name + '/LICENSE'))
}
include('NOTICE', terms.join('\n\n'))
include('oven/catalog.json', JSON.stringify({
  finishes, styles, scenes: Object.keys(scenes), papers, backgrounds, fonts, shapes: Object.keys(cutters),
  doughs: Object.keys(doughs), maxCookies, maxPrints, clipper,
}))

for (const entry of ['baker','layout']) {
  const node = entry === 'baker'
  const result = await bundle({
    entryPoints: ['tools/standalone/' + entry + '.mjs'], write: false, metafile: true,
    bundle: true, minify: true, platform: node ? 'node' : 'browser',
    target: node ? 'node18' : 'es2022', format: node ? 'cjs' : 'iife',
  })
  const imports = Object.values(result.metafile.outputs).flatMap(item => item.imports)
  if (imports.some(x => !node || !x.path.startsWith('node:'))) throw new Error('External runtime dependency')
  const code = result.outputFiles[0].text
  if (!node && /<\/script/i.test(code)) throw new Error('Unsafe worker text')
  include(node ? 'bake.cjs' : 'oven/layout.js', code)
}

for (const scene of [undefined, ...Object.keys(scenes)]) {
  const cfg = tinTemplate(scene)
  const result = await build({ ...cfg, configFile: false, logLevel: 'error', build: { ...cfg.build, write: false } })
  const html = result.output[0].source
  if (result.output.length !== 1 || html.split('<!--TIN_CONTENT-->').length !== 2 ||
    html.split('__TIN_NOTICES__').length !== 2 || (!scene && !html.includes('__TIN_GROUND__')))
    throw new Error('Unexpected template: ' + scene)
  include('oven/' + (scene ?? 'plain') + '.template.html', html)
}
for (const style of fonts) {
  console.log('Preparing type: ' + style)
  include('oven/' + style + '.json', await typecase(style))
}
const bytes = zipSync(files, { mtime: new Date(2000, 0, 1) })
await mkdir('dist', { recursive: true })
await writeFile(archive, bytes)
console.log(archive, bytes.length, 'bytes · SHA-256', createHash('sha256').update(bytes).digest('hex'))
