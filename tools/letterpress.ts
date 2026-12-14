import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import type { Card } from '../src/gift-types.ts'

const local = createRequire(import.meta.url)
const subset = local('subset-font') as (file: Buffer, text: string,
  options: { targetFormat: string; variationAxes?: { wght: number } }) => Promise<Buffer>
const ink = '@fontsource/lxgw-wenkai'
const print = '@fontsource-variable/noto-serif-sc'
const signature = '@fontsource/caveat'
const font = (pkg: string, file: string) => readFile(local.resolve(pkg + '/files/' + file))

// Printed editions use the SC variable font, distributed as unicode-range
// shards. Subset each relevant shard locally; don't ship the whole CJK set.
export async function letterpress(card: Card, postmark: string, secrets: string) {
  const ui = '轻触开盒正在装拖动细看轻点拆信曲奇翻面放回旋转拿起下一块上一块·'
  const text = [...new Set(card.to + card.from + card.text + postmark + secrets + ui +
    Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join(''))].join('')
  const notices = []
  for (const pkg of [card.font === 'ink' ? ink : print, signature]) {
    const license = await readFile(local.resolve(pkg + '/LICENSE'), 'utf8')
    const copyright = pkg === print ? 'Copyright 2012 Google Inc. All Rights Reserved.\n' : ''
    notices.push(pkg + ' · SIL OFL 1.1\n' + copyright + license)
  }
  let css = ''
  function face(name: string, data: Buffer, range = '') {
    css += '@font-face{font-family:' + name + ';src:url(data:font/woff2;base64,' +
      data.toString('base64') + ') format("woff2");' + (range ? 'unicode-range:' + range + ';' : '') + '}'
  }
  face('TinSignature', await font(signature, 'caveat-latin-500-normal.woff2'))
  if (card.font === 'ink') {
    const source = await font(ink, 'lxgw-wenkai-latin-500-normal.woff')
    face('TinLetter', await subset(source, text, { targetFormat: 'woff2' }))
  } else {
    const ranges: Record<string, string> = local(print + '/unicode.json')
    for (const [id, range] of Object.entries(ranges)) {
      const intervals = range.split(',').map(r => r.slice(2).split('-').map(n => parseInt(n, 16)))
      const chars = [...text].filter(ch => {
        const cp = ch.codePointAt(0)!
        return intervals.some(([lo, hi = lo]) => cp >= lo && cp <= hi)
      })
      if (!chars.length) continue
      const source = await font(print, 'noto-serif-sc-' + id.replace(/[\[\]]/g, '') + '-wght-normal.woff2')
      face('TinLetter', await subset(source, chars.join(''), { targetFormat: 'woff2', variationAxes: { wght: 450 } }),
        chars.map(ch => 'U+' + ch.codePointAt(0)!.toString(16)).join(','))
    }
  }
  return { css, notices: notices.join('\n\n') }
}
