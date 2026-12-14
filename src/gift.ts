import { address, finishes, papers, plain, scenes, styles, type Card, type Pack, type SceneName } from './gift-types.ts'
import { lines } from './path.ts'
import { cutters } from './motifs.ts'
import { maxCookies, puzzle, type Hero } from './puzzle.ts'
import { fitPrint, maxPrints } from './filler.ts'
import { doughs, type Dough } from './recipe.ts'

// Only the maker reads this format. Nothing in a recipe is a URL, a module,
// markup, CSS or code. The recipient gets the cut pieces and letter, not a parser.
const pantry = Object.keys(doughs) as Dough[]
const houseBlend: Dough[] = ['butter', 'matcha', 'cocoa', 'milk']

function object(raw: unknown, key: string, keys: string[]) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error(key + ' 应为 JSON 对象')
  for (const field of Object.keys(raw)) {
    if (!keys.includes(field)) throw new Error(key + ' 不支持字段 ' + field + '；可用 ' + keys.join(', '))
  }
  return raw as Record<string, unknown>
}

function choose<T extends string>(value: unknown, key: string, values: readonly T[]): T {
  if (typeof value === 'string' && values.includes(value as T)) return value as T
  throw new Error(key + ' 请从以下值中选择：' + values.join(', '))
}

function number(value: unknown, key: string, min: number, max: number) {
  if (value === undefined) return
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    throw new Error(key + ' 须为 ' + min + '–' + max + ' 之间的数字')
  return value
}

function drawing(value: unknown, closed: boolean, key: string) {
  try {
    if (typeof value !== 'string' || value.length > 2048 || lines(value, closed).length > 1200)
      throw new Error('请简化线条：每条上限 2048 字符、1200 个细分线段')
    return value
  } catch (e) { throw new Error(key + '：' + (e as Error).message) }
}

function cookie(raw: unknown, i: number) {
  const name = 'cookies[' + i + ']'
  const data = object(typeof raw === 'string' ? { shape: raw } : raw, name,
    ['shape', 'd', 'strokes', 'dough', 'x', 'y', 'size', 'angle', 'secret'])
  const { shape, d, strokes, dough, x, y, size, angle } = data
  if ((shape === undefined) === (d === undefined)) throw new Error(name + ' 选一个 shape 或自画 d，不要同时填')
  const shapeKey = shape === undefined ? undefined : choose(shape, name + '.shape', Object.keys(cutters))
  const builtin = shapeKey === undefined ? undefined : cutters[shapeKey]
  if (strokes !== undefined && (!Array.isArray(strokes) || strokes.length > 8))
    throw new Error(name + '.strokes 为至多 8 条压花路径的数组')
  if ((x === undefined) !== (y === undefined)) throw new Error(name + ' 自定位置时请一起写 x 和 y')
  return {
    name, shape: shapeKey, d: builtin?.d ?? drawing(d, true, name + '.d'),
    secret: data.secret === undefined ? null : plain(data.secret, name + '.secret', 32, true),
    strokes: strokes === undefined ? builtin?.strokes ?? [] :
      strokes.map((s, j) => drawing(s, false, name + '.strokes[' + j + ']')),
    dough: dough === undefined ? undefined : choose(dough, name + '.dough', pantry),
    x: number(x, name + '.x', 0, 160), y: number(y, name + '.y', 0, 160),
    angle: number(angle, name + '.angle', -360, 360), size: number(size, name + '.size', 15, 125),
  }
}

function blend(raw: unknown, requested: Dough[]) {
  if (new Set(requested).size > 5) throw new Error('同一盒最多使用 5 种面团，请让几块饼干共用一种口味')
  if (raw === undefined) {
    const palette = [...new Set([...requested, ...houseBlend])]
    return palette.slice(0, Math.max(4, new Set(requested).size))
  }
  if (!Array.isArray(raw) || raw.length < 3 || raw.length > 5 || new Set(raw).size !== raw.length)
    throw new Error('palette 请选择 3–5 种不同面团')
  const palette: Dough[] = raw.map(item => choose(item, 'palette', pantry))
  for (const dough of requested) if (!palette.includes(dough)) throw new Error(dough + ' 也要列入 palette')
  return palette
}

export function design(input: unknown) {
  const data = object(input, '配方', ['tin', 'finish', 'paper', 'scene', 'palette', 'postmark', 'cookies', 'prints', 'card'])
  const scene = data.scene !== undefined
    ? choose(data.scene, 'scene', Object.keys(scenes) as SceneName[])
    : data.paper === 'christmas' ? 'morning' : undefined
  const setting = scene && scenes[scene]
  const { cookies, prints = [], tin = 'round', finish = setting?.finish ?? 'jade', paper = scene ? 'christmas' : 'linen',
    postmark = paper === 'christmas' ? 'CHRISTMAS EVE' : 'COOKIE TIN' } = data
  if (scene && paper !== 'christmas') throw new Error('scene 已包含圣诞桌面，请移除日常桌面字段 paper')
  const round = choose(tin, 'tin', ['round', 'square']) === 'round'
  if (!Array.isArray(cookies) || cookies.length < 1 || cookies.length > maxCookies)
    throw new Error('cookies 请给出 1–' + maxCookies + ' 块饼干，边角可用 prints 自画压花')
  if (!Array.isArray(prints) || prints.length > maxPrints) throw new Error('prints 为至多 ' + maxPrints + ' 个边角压花的 SVG 路径数组')
  const punches = prints.map((value, i) => {
    const key = 'prints[' + i + ']'
    return fitPrint(drawing(value, false, key), key)
  })
  const raw = cookies.map(cookie)
  const palette = blend(data.palette, raw.flatMap(c => c.dough ? [c.dough] : []))
  const heroes: Hero[] = raw.map(({ secret, ...c }, i) => ({ ...c, dough: c.dough ?? palette[i % palette.length] }))
  const { style = setting?.style ?? 'seal', emblem = 1, ...fields } =
    object(data.card, 'card', ['style', 'font', 'to', 'from', 'text', 'emblem'])
  if (typeof emblem !== 'number' || !Number.isInteger(emblem) || !heroes[emblem - 1])
    throw new Error('card.emblem 请填主角序号（从 1 开始）')
  const card: Card = {
    ...address(fields), style: choose(style, 'card.style', styles), emblem: heroes[emblem - 1].d,
  }
  const pack: Pack = {
    secrets: raw.map(c => c.secret),
    accents: [...punches, ...heroes.filter((h, i) => !h.shape && i !== emblem - 1).map(h => h.d)].slice(0, 4),
    finish: choose(finish, 'finish', finishes), paper: choose(paper, 'paper', papers), scene, card, hero: emblem - 1,
  }
  const mark = plain(postmark, 'postmark', 20)
  return { round, pack, postmark: mark, ...puzzle(round, heroes, palette, punches, pack.paper === 'christmas') }
}
