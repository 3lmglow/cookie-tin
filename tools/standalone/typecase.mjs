// Cut the fonts here, not on the gift maker's computer. Each block carries
// its own CSS and lookup string, so Node and stock Python can select it alike.
import { convert } from 'fontverter'
import { createHash } from 'node:crypto'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { controls, face, inkSource, printRanges, printSource, stationery, subset } from '../letterpress.ts'

function expand(range) {
  return range.split(',').flatMap(value => {
    const [lo, hi = lo] = value.slice(2).split('-').map(n => parseInt(n, 16))
    return Array.from({ length: hi - lo + 1 }, (_, i) => String.fromCodePoint(lo + i))
  })
}

export async function typecase(style) {
  const key = createHash('sha256').update(style)
  for (const path of [import.meta.url, '../letterpress.ts', '../../package-lock.json'])
    key.update(await readFile(new URL(path, import.meta.url)))
  const cache = 'work/typecase/' + key.digest('hex') + '.json'
  try { return await readFile(cache) } catch (error) { if (error.code !== 'ENOENT') throw error }
  const bytes = Buffer.from(JSON.stringify(await cut(style)))
  await mkdir('work/typecase', { recursive: true })
  await writeFile(cache, bytes)
  return bytes
}

async function cut(style) {
  const ink = style === 'ink'
  const base = await stationery(style)
  const blocks = []
  const source = ink && await convert(await inkSource(), 'sfnt')
  const options = { targetFormat: 'sfnt', ...(!ink && { variationAxes: { wght: 450 } }) }
  const seen = new Set()
  async function split(font, chars, step) {
    for (let i = 0; i < chars.length; i += step) {
      const group = chars.slice(i, i + step)
      const text = group.join('')
      const sfnt = await subset(font, text, options)
      // Unmapped symbols can leave just a padding byte in glyf. WOFF2
      // turns that into a zero-length table, which browsers reject.
      const count = sfnt.readUInt16BE(4)
      let blank = false
      for (let j = 12; j < 12 + 16 * count; j += 16) {
        if (sfnt.toString('ascii', j, j + 4) === 'glyf' && sfnt.readUInt32BE(j + 12) <= 1) blank = true
      }
      if (blank) continue
      const bytes = await convert(sfnt, 'woff2')
      blocks.push([text, face('TinLetter', bytes, group)])
    }
  }
  // Keep the font vendor's frequency groups. Short blocks reduce the cost
  // of a single uncommon name. Controls and basic Latin always ship.
  for (const [id, range] of Object.entries(printRanges).reverse()) {
    const data = source || await convert(await printSource(id), 'sfnt')
    const chars = expand(range).filter(c => !seen.has(c) && !/\p{Cc}/u.test(c))
    for (const c of chars) seen.add(c)
    await split(data, chars.filter(c => controls.includes(c)), 128)
    await split(data, chars.filter(c => !controls.includes(c)), 40)
  }
  if (ink) {
    const extra = expand('U+4e00-9fff').filter(c => !seen.has(c))
    await split(source, extra, 64)
  }
  return { ...base, controls, blocks }
}
