import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import type { Card } from '../src/gift-types.ts'

const local = createRequire(import.meta.url)
export const subset = local('subset-font') as (file: Buffer, text: string,
  options: { targetFormat: string; variationAxes?: { wght: number } }) => Promise<Buffer>
const ink = '@fontsource/lxgw-wenkai'
const print = '@fontsource-variable/noto-serif-sc'
const signature = '@fontsource/caveat'
const font = (pkg: string, file: string) => readFile(local.resolve(pkg + '/files/' + file))
export const inkSource = () => font(ink, 'lxgw-wenkai-latin-500-normal.woff')
export const printSource = (id: string) => font(print, 'noto-serif-sc-' + id.replace(/[\[\]]/g, '') + '-wght-normal.woff2')
export const printRanges: Record<string, string> = local(print + '/unicode.json')
export const controls = '轻触开盒正在装拖动细看轻点拆信曲奇翻面放回旋转拿起下一块上一块·' +
  Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')

export async function stationery(style: Card['font']) {
  const notices = []
  for (const pkg of [style === 'ink' ? ink : print, signature]) {
    const license = await readFile(local.resolve(pkg + '/LICENSE'), 'utf8')
    const copyright = pkg === print ? 'Copyright 2012 Google Inc. All Rights Reserved.\n' : ''
    notices.push(pkg + ' · SIL OFL 1.1\n' + copyright + license)
  }
  const css = face('TinSignature', await font(signature, 'caveat-latin-500-normal.woff2'))
  return { css, notices: notices.join('\n\n') }
}

export function face(name: string, data: Buffer, chars?: string[]) {
  const range = chars?.map(ch => 'U+' + ch.codePointAt(0)!.toString(16)).join(',')
  return '@font-face{font-family:' + name + ';src:url(data:font/woff2;base64,' +
    data.toString('base64') + ') format("woff2");' + (range ? 'unicode-range:' + range + ';' : '') + '}'
}

// Printed editions use the SC variable font, distributed as unicode-range
// shards. Subset each relevant shard locally; don't ship the whole CJK set.
export async function letterpress(card: Card, postmark: string, secrets: string) {
  const text = [...new Set(card.to + card.from + card.text + postmark + secrets + controls)].join('')
  const result = await stationery(card.font)
  if (card.font === 'ink') {
    result.css += face('TinLetter', await subset(await inkSource(), text, { targetFormat: 'woff2' }))
  } else {
    for (const [id, range] of Object.entries(printRanges)) {
      const intervals = range.split(',').map(r => r.slice(2).split('-').map(n => parseInt(n, 16)))
      const chars = [...text].filter(ch => {
        const cp = ch.codePointAt(0)!
        return intervals.some(([lo, hi = lo]) => cp >= lo && cp <= hi)
      })
      if (!chars.length) continue
      const data = await subset(await printSource(id), chars.join(''), { targetFormat: 'woff2', variationAxes: { wght: 450 } })
      result.css += face('TinLetter', data, chars)
    }
  }
  return result
}
