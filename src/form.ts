// A circle is the same swept profile with no straight runs between bends.
declare const __ROUND__: boolean
declare const __CHRISTMAS__: boolean
import type { Pack } from './gift-types.ts'
// This inert JSON is separate from the bundled JS and never becomes HTML.
const note: { postmark: string; pack: Pack } =
  JSON.parse(document.getElementById('parcel')!.textContent!)
export const round = __ROUND__
export const christmas = __CHRISTMAS__
export const { postmark, pack } = note
export const cx = round ? 0 : 69
export const cy = round ? 0 : 69
export const radius = round ? 80 : 10
