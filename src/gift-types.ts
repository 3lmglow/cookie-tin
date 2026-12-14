export const finishes = ['jade', 'navy', 'cranberry', 'ivory', 'rose', 'violet'] as const
export const papers = ['linen', 'cotton', 'stripe', 'sage', 'christmas'] as const
export const styles = ['seal', 'fold', 'postcard', 'cotton'] as const
export const fonts = ['ink', 'print'] as const

// One choice supplies the table, enamel and stationery. Only the maker
// resolves module names; the recipe can select a key, never a path.
export const scenes = {
  morning:   { table: 'evergreen', finish: 'jade',      style: 'seal',     ground: '#ecdfca' },
  hearth:    { table: 'hearth',    finish: 'cranberry', style: 'fold',     ground: '#613c2c' },
  snow:      { table: 'snow',      finish: 'navy',      style: 'cotton',   ground: '#c5d6e3' },
  post:      { table: 'post',      finish: 'ivory',     style: 'postcard', ground: '#cdb08a' },
  sugarplum: { table: 'sugarplum', finish: 'rose',      style: 'seal',     ground: '#efcbd0' },
  midnight:  { table: 'midnight',  finish: 'violet',    style: 'fold',     ground: '#231e3a' },
} as const
export type SceneName = keyof typeof scenes

export type Card = {
  style: typeof styles[number]
  font: typeof fonts[number]
  to: string
  from: string
  text: string
  emblem: string
}
export type Pack = {
  finish: typeof finishes[number]
  paper: typeof papers[number]
  scene?: SceneName
  card: Card
  hero: number
  accents: string[]
  secrets: (string | null)[]
}

// Reject control characters, surrogates, line/paragraph separators, BiDi overrides
// and invisible zero-width padding while keeping emoji joiners (ZWJ / VS16).
const forbidden = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u200B\u200C\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/u

export function plain(value: unknown, key: string, limit: number, multiline = false) {
  if (typeof value === 'string') {
    const text = value.replace(/\r\n?/g, '\n')
    const visible = text.replace(/[\s\u200D\uFE0E\uFE0F]/g, '')
    if (visible && [...text].length <= limit && !forbidden.test(multiline ? text.replaceAll('\n', '') : text)) {
      return text
    }
  }
  throw new Error(key + ' 请提供 1–' + limit + ' 字' + (multiline ? '正文，可换行（不含控制字符）' : '单行文字（不含控制字符）'))
}

export function address(fields: Record<string, unknown>) {
  const { font = 'ink', to, from, text } = fields
  if (font !== 'ink' && font !== 'print') throw new Error('card.font 请选择 ink 或 print')
  return {
    font, to: plain(to, 'card.to', 32), from: plain(from, 'card.from', 32),
    text: plain(text, 'card.text', 1800, true),
  } as const
}
