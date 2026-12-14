import { CanvasTexture } from 'three'
import { pack } from './form.ts'
import { lines } from './path.ts'

// The same dies print on paper, spot-colour plates and curved metal.
// Use the maker's drawings only; the letter never feeds the artwork.
export function die(d:string) {
  const rim=lines(d).flat()
  const xs=rim.map(v=>v.x),ys=rim.map(v=>v.y)
  const x=(Math.max(...xs)+Math.min(...xs))/2, y=(Math.max(...ys)+Math.min(...ys))/2
  // Fit even the corners of rectangular cutters inside a round signet.
  const radius=Math.max(...rim.map(v=>Math.hypot(v.x-x,v.y-y)))
  const design=new Path2D(d)
  return (p:CanvasRenderingContext2D,cx:number,cy:number,r:number,ink:string | CanvasGradient,w=0) => {
    const fitted=new Path2D()
    fitted.addPath(design,new DOMMatrix().translate(cx,cy).scale(r/radius).translate(-x,-y))
    if (w) {
      p.lineCap=p.lineJoin='round'
      p.strokeStyle=ink
      p.lineWidth=w
      p.stroke(fitted)
    } else {
      p.fillStyle=ink
      p.fill(fitted)
    }
  }
}

export const accents = pack.accents.map(die)

export function hallmark() {
  const sheet = document.createElement('canvas')
  sheet.width = sheet.height = 128
  const pen = sheet.getContext('2d')!
  ;(accents[0] ?? die(pack.card.emblem))(pen, 64, 64, 54, '#fff', 8)
  return new CanvasTexture(sheet)
}
