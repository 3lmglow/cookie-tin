import type { Pack } from './gift-types.ts'
import type { Biscuit } from './recipe.ts'

declare const __CHRISTMAS__: boolean
type Parcel = { round: boolean; pieces: Biscuit[]; postmark: string; pack: Pack }

// Only the Python-only edition needs a layout worker. Its source is part of
// the prebuilt oven; the recipe crosses the boundary as data, never code.
async function unpack(): Promise<Parcel> {
  const slot = document.getElementById('parcel')!
  const data = JSON.parse(slot.textContent!)
  const cutter = document.getElementById('tin-layout')
  if (!cutter) return data

  const url = URL.createObjectURL(new Blob([cutter.textContent!], { type: 'text/javascript' }))
  let worker: Worker | undefined
  let timeout: number | undefined
  try {
    const gift = await new Promise<Parcel>((resolve, reject) => {
      worker = new Worker(url)
      timeout = window.setTimeout(() => reject(new Error('排版超时，请简化造型或在制作端预排版。')), 90000)
      worker.onerror = () => reject(new Error('排版工具未能启动，请用系统浏览器打开。'))
      worker.onmessage = ({ data }) => data.error ? reject(new Error(data.error)) : resolve(data)
      worker.postMessage(data)
    })
    slot.textContent = JSON.stringify(gift)
    return gift
  } finally {
    clearTimeout(timeout)
    worker?.terminate()
    URL.revokeObjectURL(url)
    cutter.remove()
  }
}

export function showError(text: string) {
  document.getElementById('unwrap')?.remove()
  const message = document.createElement('p')
  message.textContent = text
  document.querySelector('canvas')?.replaceWith(message)
}

const note = await unpack().catch(error => {
  showError('这份配方没能装盒：' + error.message)
  throw error
})
export const { round, pieces, postmark, pack } = note
export const christmas = __CHRISTMAS__
export const cx = round ? 0 : 69
export const cy = round ? 0 : 69
export const radius = round ? 80 : 10
