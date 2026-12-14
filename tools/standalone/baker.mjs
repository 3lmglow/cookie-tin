// esbuild bundles this entry as bake.cjs. All external imports are Node built-ins.
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { run } from '../oven.mjs'

const asset = file => readFile(join(__dirname, 'oven', file), 'utf8')

run(process.argv.slice(2), async ({ pack, postmark, pieces, round }, outDir, fileName) => {
  const [sheet, palette, type] = await Promise.all([
    asset((pack.scene ?? 'plain') + '.template.html'), asset('catalog.json'), asset(pack.card.font + '.json'),
  ])
  const { controls, css, blocks, notices } = JSON.parse(type)
  const chars = new Set(controls + pack.card.to + pack.card.from + pack.card.text + postmark + pack.secrets.join(''))
  const styles = css + blocks.filter(([text]) => [...text].some(c => chars.has(c))).map(([, rule]) => rule).join('')
  const parcel = JSON.stringify({ round, pieces, postmark, pack }).replaceAll('<', '\\u003c')
  const head = '<style>' + styles + '</style><script id="parcel" type="application/json">' + parcel + '</script>'
  const html = sheet.replaceAll('__TIN_GROUND__', JSON.parse(palette).backgrounds[pack.paper])
    .replace('__TIN_NOTICES__', () => notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;'))
    .replace('<!--TIN_CONTENT-->', () => head)
  await mkdir(outDir, { recursive: true })
  await writeFile(join(outDir, fileName), html)
}).catch(error => {
  console.error('Cookie Tin: ' + error.message)
  process.exitCode = 1
})
