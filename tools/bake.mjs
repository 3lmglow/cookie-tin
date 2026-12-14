// Make one local offline HTML gift from plain JSON recipe data.
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises'
import { resolve, basename, dirname, join, extname } from 'node:path'
import { build } from 'vite'
import { tinBuild } from '../vite.config.ts'
import { design } from '../src/gift.ts'
import { bake } from '../src/bake.ts'
import { doughs } from '../src/recipe.ts'

// Approximate the centre with a little edge colour for the flat proof.
const doughFill = Object.fromEntries(Object.entries(doughs).map(([name, { centre, toast }]) =>
  [name, '#' + centre.map((v, i) => Math.round(255 * (.9 * v + .1 * toast[i])).toString(16).padStart(2, '0')).join('')]))

function parseArgs(argv) {
  let file = '', out = '', previewSvg = false, svgPath = '', christmas = false, scene = ''
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    if (arg === '--christmas') {
      christmas = true
    } else if (arg === '--scene') {
      scene = argv[++i] ?? ''
      if (!scene || scene.startsWith('-')) throw new Error('--scene 需要一个圣诞场景名：morning / hearth / snow / post')
      christmas = true
    } else if (arg === '--out' || arg === '-o') {
      out = argv[++i] ?? ''
      if (!out) throw new Error('--out 需要指定输出目录或 .html 文件路径')
    } else if (arg === '--preview-svg') {
      previewSvg = true
      if (argv[i + 1] && !argv[i + 1].startsWith('-')) svgPath = argv[++i]
    } else if (arg.startsWith('-')) {
      throw new Error('未知参数：' + arg + '（可用 --christmas、--scene <场景>、--out <路径>、--preview-svg [路径]）')
    } else if (!file) {
      file = arg
    } else {
      throw new Error('一次只处理一份配方文件：' + arg)
    }
  }
  if (christmas && !file) file = 'gifts/christmas.json'
  return { file, out, previewSvg, svgPath, christmas, scene }
}

function renderPreviewSvg(gift) {
  const size = gift.round ? 160 : 158
  const pad = 8
  const board = gift.round
    ? `<circle cx="80" cy="80" r="80" fill="#f7ead4" stroke="#8c6c4a" stroke-width="1.2"/>`
    : `<rect x="0" y="0" width="158" height="158" rx="10" fill="#f7ead4" stroke="#8c6c4a" stroke-width="1.2"/>`
  const items = gift.pieces.map((p, idx) => {
    const fill = doughFill[p.dough]
    const stamps = p.stamps.map(s =>
      `<path d="${s.d}" fill="none" stroke="#694324" stroke-width="${(s.width * 0.65).toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" opacity="0.72"/>`
    ).join('')
    const isHero = !p.name.startsWith('Garland ')
    return `<g data-piece="${idx}" data-name="${p.name}"><path d="${p.outline}" fill="${fill}" stroke="${isHero ? '#593317' : '#8b6239'}" stroke-width="${isHero ? '1.1' : '0.65'}"/>${stamps}</g>`
  }).join('\n')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-pad} ${-pad} ${size + pad * 2} ${size + pad * 2}" width="640" height="640">\n` +
    `<rect x="${-pad}" y="${-pad}" width="${size + pad * 2}" height="${size + pad * 2}" fill="#e6d3b5"/>\n${board}\n${items}\n</svg>\n`
}

async function run(argv) {
  const major = Number(process.versions.node.split('.')[0])
  if (major < 22) {
    throw new Error(`当前 Node.js 为 v${process.versions.node}，需要 Node.js 22.18+ 或 24（支持 TypeScript 运行）`)
  }
  const { file, out, previewSvg, svgPath, christmas, scene } = parseArgs(argv)
  if (!file || !/^[\p{L}\p{N}_-]{1,60}\.json$/u.test(basename(file)))
    throw new Error('使用方法：npm run bake -- gifts/moon.json [--out 输出路径] [--preview-svg]（配方文件名限汉字、字母、数字、短横或下划线）')
  const info = await stat(file)
  if (!info.isFile() || info.size > 32768) throw new Error('请提供不超过 32 KiB 的 JSON 文件')
  const card = JSON.parse((await readFile(file, 'utf8')).replace(/^\uFEFF/, ''))
  const seasonalCopy = christmas && card?.paper !== 'christmas' && card?.scene === undefined
  if (card && typeof card === 'object' && !Array.isArray(card)) {
    if (seasonalCopy) card.paper = 'christmas'
    if (scene) card.scene = scene
  }
  const gift = design(card)

  // Validate all solids before writing the gift.
  let triangles = 0
  for (const piece of gift.pieces) {
    try {
      const { geometry } = bake(piece)
      triangles += geometry.index.count / 3
      geometry.dispose()
      if (triangles > 1600000) throw new Error('细节过多，请减少线条')
    } catch (error) {
      throw new Error(piece.name + '：' + error.message)
    }
  }

  const suffix = scene ? '-' + gift.pack.scene : seasonalCopy ? '-christmas' : ''
  let outDir = resolve('dist', 'Gifts', 'tin-' + basename(file, '.json') + suffix)
  let fileName = 'Cookie-Tin.html'
  if (out) {
    const resolved = resolve(out)
    if (extname(resolved).toLowerCase() === '.html') {
      outDir = dirname(resolved)
      fileName = basename(resolved)
    } else {
      outDir = resolved
    }
  }

  await build({ ...tinBuild(gift.round, gift, outDir, fileName), configFile: false, logLevel: 'warn' })
  if (previewSvg) {
    const targetSvg = svgPath ? resolve(svgPath) : join(outDir, 'preview.svg')
    await mkdir(dirname(targetSvg), { recursive: true })
    await writeFile(targetSvg, renderPreviewSvg(gift), 'utf8')
    console.log('2D 预览：' + targetSvg)
  }
  const custom = card.cookies.filter(c => c.d).length
  console.log(gift.pieces.length + ' 块曲奇 · ' + new Set(gift.pieces.map(p => p.dough)).size + ' 种面团 · ' + triangles + ' 个三角形')
  const borders = gift.pieces.length - card.cookies.length
  const drawn = card.prints?.length ?? 0
  const auto = gift.pack.paper === 'christmas' ? `，自动圣诞压花 ${borders - drawn} 块` : ''
  console.log(`轮廓：自定义 SVG ${custom} 块，内置模具 ${card.cookies.length - custom} 块，自动补边 ${borders} 块；边角自画压花 prints：${drawn}/${gift.printSlots} 块${auto}`)
  console.log(join(outDir, fileName))
}

run(process.argv.slice(2)).catch(error => {
  console.error('Cookie Tin: ' + error.message)
  process.exitCode = 1
})
