import { accents, die } from './signet.ts'
import { random } from './noise.ts'
import { christmas } from './form.ts'
import type { Card, Pack } from './gift-types.ts'

// All dimensions on the press are millimetres. Reuse its plates for the
// physical stationery, the opening animation and the letterhead.
export const width = 94, height = 64
export const seal = { x:47, y:36, size:26 }
type Pen = CanvasRenderingContext2D
type Ink = string | CanvasGradient

export function plate(w:number, h:number, scale:number) {
  const sheet = document.createElement('canvas')
  sheet.width = w*scale
  sheet.height = h*scale
  const p = sheet.getContext('2d')!
  p.scale(scale,scale)
  p.lineJoin = p.lineCap = 'round'
  return p
}

function gradient(p:Pen, x:number, y:number, x2:number, y2:number, ...inks:string[]) {
  const dye=p.createLinearGradient(x,y,x2,y2)
  inks.forEach((ink,i)=>dye.addColorStop(i/(inks.length-1),ink))
  return dye
}
function line(p:Pen, path:string, ink:Ink, thickness=.24) {
  p.lineWidth=thickness
  p.strokeStyle=ink
  p.stroke(new Path2D(path))
}
function dot(p:Pen, x:number,y:number,r:number,ink:Ink) {
  p.beginPath()
  p.arc(x,y,r,0,Math.PI*2)
  p.fillStyle=ink
  p.fill()
}
function glint(p:Pen, x:number,y:number,r:number,ink:Ink) {
  p.save()
  p.translate(x,y)
  p.scale(r,r)
  p.fillStyle=ink
  p.fill(new Path2D('M0 -1 Q.04 -.08 .8 0 Q.04 .08 0 1 Q-.04 .08 -.8 0 Q-.04 -.08 0 -1'))
  p.restore()
}

type Die = ReturnType<typeof die>

function stock() {
  const p=plate(128,128,1)
  const rng=random(454)
  const image=p.createImageData(128,128)
  for(let i=0;i<image.data.length;i+=4) {
    const grain=128+(rng()+rng()-1)*121
    image.data[i]=image.data[i+1]=image.data[i+2]=grain
    image.data[i+3]=255
  }
  p.putImageData(image,0,0)
  for (let i=0;i<550;i++) {
    const x=rng()*128, y=rng()*128
    p.beginPath()
    p.moveTo(x,y)
    p.lineTo(x+(rng()-.5)*15,y+(rng()-.5)*12)
    p.strokeStyle=rng()>.5?'#fffaed60':'#3929194a'
    p.stroke()
  }
  return p.canvas
}

function name(p:Pen, to:string, x:number, y:number, size:number, span:number, ink:Ink) {
  p.save()
  p.textAlign='center'
  p.textBaseline='middle'
  p.font=size+'px TinLetter, serif'
  const natural=p.measureText(to).width
  if (natural>span) p.font=size*Math.max(.54,span/natural)+'px TinLetter, serif'
  p.fillStyle=ink
  p.fillText(to,x,y,span)
  p.restore()
}

// Branch plate shared by the wax envelope, the folding card and the letter.
function firSprig(p:Pen, gold:Ink) {
  for (const [x,y,a,s] of [[0,0,-.41,1],[9,-4,-.97,.59],[16,-7,.08,.54]]) {
    p.save()
    p.translate(x,y)
    p.rotate(a)
    p.scale(s,s)
    line(p,'M0 0 Q18 1 36 -2',gold,.7)
    for(let j=0;j<8;j++) {
      const u=4+j*3.7, v=.12-u*u*.0016
      const length=6.5-j*.35
      for(const dir of [-1,1]) {
        p.save()
        p.translate(u,v)
        p.rotate(dir*(.86-j*.057)-.13)
        p.fillStyle=(j+dir)%3===0?'#59806a':'#174f3b'
        p.fill(new Path2D(`M0 0 Q2.5 -1.7 ${length} 0 Q2.5 1.5 0 0`))
        p.restore()
      }
    }
    p.restore()
  }
  for(const [x,y] of [[10,-6],[13.1,-5.7],[11.5,-3.1],[24,-11],[27,-10],[26.7,-13]]) {
    dot(p,x,y,1.56,'#a12731')
    dot(p,x-.44,y-.46,.39,'#ffd7a4')
  }
}

// Fine botanical engravings, screen-printed over the laid cotton fibres.
function sprig(p:Pen, ink:Ink, gold:Ink) {
  if (christmas) return firSprig(p, gold)
  line(p,'M0 0 Q12 -14 30 -13 M12 -9 Q12 -15 16 -18 M18 -11 Q24 -8 30 -8',gold,.32)
  for(const [x,y,a] of [[4,-4,-1.6],[6,-5,.33],[10,-8,.22],[12,-11,-2.23],[15,-10,-.97],
    [18,-11,.88],[21,-12,-1.25],[24,-12.7,-.59],[26,-13,.38],[30,-13,-.15]]) {
    p.save()
    p.translate(x,y)
    p.rotate(a)
    p.fillStyle=ink
    p.fill(new Path2D('M0 0 Q2 -3.1 7 -.67 Q3.7 1.85 0 0'))
    line(p,'M.5 0 Q3.3 -.8 5.8 -.66',gold,.16)
    p.restore()
  }
  for(const [x,y,r] of [[15.8,-18,.84],[27,-8.6,.95],[30,-8,.73],[9,0,.54],[26,-6,.54]])
    dot(p,x,y,r,gold)
}

function envelope(p:Pen, ink:string, to?:string) {
  const gold=gradient(p,8,0,82,63,'#a56932','#ecc57b','#c08a4a','#9f642c')
  p.fillStyle=gradient(p,0,0,69,60,'#eedcbf','#e2ceb0')
  p.fillRect(0,0,width,height)
  if (to===undefined) {
    // The moving sheet is a separate layer. Only the lining remains when
    // it leaves the pocket, never the printed flap or its wax shadow.
    const mouth='M0 0 L47 24 L94 0'
    p.save()
    p.clip(new Path2D(mouth))
    p.fillStyle=gradient(p,0,0,0,22,'#b2916a','#e6cda9','#cfb18a')
    p.fillRect(0,0,width,24)
    p.restore()
    line(p,mouth,'#fffaeb',.32)
  }
  function panel(d:string,a:string,b:string) {
    p.save()
    p.fillStyle=gradient(p,40,0,40,64,a,b)
    p.shadowColor='#57321990'
    p.shadowBlur=23
    p.shadowOffsetX=4
    p.shadowOffsetY=10
    p.fill(new Path2D(d))
    p.shadowColor='transparent'
    line(p,d,'#fff8e9',.23)
    p.restore()
  }
  panel('M0 64 L44 25 Q47 22 50 25 L94 64 Z','#e1cca8','#fff0d9')
  if (to!==undefined) {
    panel('M0 0 L43 36 Q47 39 51 36 L94 0Z','#fff6e0','#f6e5cb')
    line(p,'M2 0 L43 34 Q47 37 51 34 L92 0',gold,.34)
    line(p,'M5 0 L42 30 M89 0 L52 30',gold,.14)
    line(p,'M28 19 H43 M51 19 H66',gold,.22)
    glint(p,47,19,2.1,gold)
    if(christmas) for(const x of [17,77]) {
      if (accents.length) {
        accents[(x === 17 ? 0 : 1) % accents.length](p,x,7.5,3.5,gold,.39)
        continue
      }
      p.save()
      p.translate(x,7.5)
      for(let i=0;i<6;i++) {
        line(p,'M0 0 V3.7 M-.96 2.95 L0 1.9 L.96 2.95',gold,.32)
        p.rotate(Math.PI/3)
      }
      p.restore()
    }
    name(p,to,47,11,8,45,ink)
    // The cast shadow has a dense contact rim and a soft sunward fall-off.
    for (const [x,y,r,d] of [[49.1,38.4,15.4,.35],[47.3,36.7,13.8,.59]]) {
      const shade=p.createRadialGradient(x,y,9,x,y,r)
      shade.addColorStop(0,'rgba(65,24,6,'+d+')')
      shade.addColorStop(1,'rgba(65,24,6,0)')
      p.fillStyle=shade
      p.fillRect(29,20,38,36)
    }
  }
  line(p,'M1 64 L37 34 M93 64 L57 34',gold,.22)
  for (const side of [-1,1]) {
    p.save()
    p.translate(47,58)
    const k = christmas ? .7 : .55
    p.scale(side*k,k)
    sprig(p,ink,gold)
    p.restore()
  }
  glint(p,47,56,1.6,gold)
}

function fold(p:Pen,to:string,ink:string,stamp:Die) {
  p.fillStyle=ink
  p.fillRect(0,0,width,height)
  p.fillStyle=gradient(p,0,0,87,74,'#fff7e731','#fdfcde05','#05171941')
  p.fillRect(0,0,width,height)
  p.fillStyle=gradient(p,0,0,4,0,'#1d130ede','#fefcff29','#00000017','#00000000')
  p.fillRect(0,0,4,height)
  const foil=gradient(p,18,-4,91,58,'#deb779','#fff1bf','#b9823d','#f4d893','#ffeebb','#bc8d4e')
  line(p,'M4 2.6 H91.4 V61.4 H4 Z',foil,.22)
  line(p,'M6 11 Q12 11 12 4.6 H83 Q83 11 89.4 11 V53 Q83 53 83 59.4 H12 Q12 53 6 53 Z',foil,.35)
  for(const x of [8,87]) for(const y of [6.5,57.5]) glint(p,x,y,1.85,foil)
  for(const side of [-1,1]) {
    p.save()
    p.translate(47,1)
    p.scale(side,1)
    for(const [x,y,r] of [[26,16,1.9],[33,27,1.35],[21,47,1.1]]) glint(p,x,y,r,foil)
    line(p,'M4 52 H16 M5 36 Q23 32 18 15',foil,.26)
    for(let i=0;i<8;i++) {
      p.save()
      p.translate(4+16*Math.sin(.2*i),36-18*(1-Math.cos(i*.23)))
      p.rotate(-i*.24)
      p.fillStyle=foil
      p.fill(new Path2D('M0 0 Q-1 -2 -4 -2 Q-2 -.17 0 0 M0 .3 Q-1 3 -4 2 Q-2 .24 0 .3'))
      p.restore()
    }
    p.restore()
  }
  p.beginPath()
  p.arc(47,22,12,0,Math.PI*2)
  p.strokeStyle=foil
  p.lineWidth=.38
  p.stroke()
  for(let i=0;i<36;i++) {
    const t=i*Math.PI/18
    dot(p,47+13.65*Math.cos(t),22+13.65*Math.sin(t),i%3===0?.42:.23,foil)
  }
  if (accents.length) accents[0](p,47,53,2.85,foil,.34)
  else glint(p,47,53,1.95,foil)
  stamp(p,47,22,9.25,foil,.78)
  name(p,to,47,45.7,8.1,56,foil)
}

function postcard(p:Pen,to:string,ink:string,stamp:Die) {
  p.fillStyle='#f9e9c8'
  p.fillRect(0,0,width,height)
  p.save()
  p.beginPath()
  p.rect(1,1,92,62)
  p.rect(3.2,3.2,87.6,57.6)
  p.clip('evenodd')
  for(let x=-8;x<133;x+=5.8) {
    line(p,'M'+x+' 0 l-39 64',Math.round(x/5.8)%2?'#a7453c':'#345677',2.7)
  }
  p.restore()
  // A woodcut landscape and an actual perforated, cancelled stamp.
  p.save()
  p.clip(new Path2D('M7 55 V25 A17 17 0 0 1 41 25 V55 Q41 56 40 56 H8 Q7 56 7 55 Z'))
  p.fillStyle=christmas ? gradient(p,20,8,20,36,'#23395b','#54838f','#efbf96')
                       : gradient(p,20,8,20,49,'#88a39d','#e1d7b3','#ffeaba')
  p.fillRect(7,8,34,48)
  if (christmas) {
    dot(p,29.6,20,4.1,'#ffedbc')
    glint(p,18,17,2.6,'#fff2c9')
    glint(p,22,14,1.2,'#fff2c9')
  } else {
    dot(p,29.6,24,5.1,'#c26641')
    line(p,'M18 21 Q20 20 22 22 Q23 20 25 20 M12 24 Q13 23 15 25 Q16 23 18 23','#574f3f',.38)
  }
  p.fillStyle=christmas?'#507072':'#657b74'
  p.fill(new Path2D('M6 35 L11 28 L18 32 L24 28 L32 34 L40 26 L45 41 H6 Z'))
  p.fillStyle=christmas?'#fff3d8':'#e8cb96'
  p.fillRect(7,36,34,22)
  const rng=random(81)
  for(let y=37;y<56;y+=1.23) {
    p.fillStyle=ink+'99'
    p.fillRect(7,y,17+rng()*5,.35)
    p.fillRect(32-rng()*2,y,14,.35)
  }
  p.fillStyle=ink
  p.fill(new Path2D('M6 31 Q19 36 21 41 L8 43 L6 40 M42 38 Q38 43 35 44 L42 45 M6 45 Q23 44 39 56 H6 Z'))
  for (const [x,y,s] of [[11,32,.82],[16,37,1.1],[20,38,.48],[38,38,.68],[40,35,.65]]) {
    p.save()
    p.translate(x,y)
    p.scale(s,s)
    p.fill(new Path2D('M0 -6 L2 1 L1 1 L3 4 L-3 4 L-1 1 L-2 1 Z'))
    p.restore()
  }
  if (christmas) {
    // Snow capped cabin in the same three inks as the airmail border.
    p.fillStyle='#a7453c'
    p.fill(new Path2D('M23 37 V32 L26.5 28 L30 32 V37 Z'))
    p.fillStyle=ink
    p.fill(new Path2D('M26.5 28 H32 L36 32 H35 V37 H30 V32 Z'))
    line(p,'M22 32.6 L26.5 27.7 H32 L36.4 32.6 M26.5 27.7 L30.7 32.6','#fff6de',1.1)
    p.fillStyle='#ffdb76'
    for (const x of [24.4,26.9,31.5]) p.fillRect(x,33,1.6,2.4)
    for (let i=0;i<62;i++) dot(p,7+34*rng(),9+46*rng(),.1+.25*rng(),'#fff7e4')
  }
  p.restore()
  line(p,'M45 8 V56 M50 41 H85 M50 48 H85 M50 55 H85','#9e744d',.23)
  p.save()
  p.translate(80,14)
  p.rotate(.08)
  p.fillStyle='#fff8e4'
  p.fillRect(-7,-8,14,16)
  p.strokeStyle='#fff8e4'
  p.lineWidth=1.3
  p.setLineDash([.37,1.62])
  p.strokeRect(-7,-8,14,16)
  p.setLineDash([])
  p.fillStyle=ink
  p.fillRect(-6.2,-7.2,12.4,14.4)
  stamp(p,0,0,5,'#ffdda0',.53)
  p.restore()
  p.strokeStyle='#653f3099'
  p.beginPath()
  p.arc(68,19,7.6,0,Math.PI*2)
  p.stroke()
  if (accents.length) accents[0](p,69,19,3.1,'#653f30bb',.42)
  else glint(p,69,18,1.85,'#653f3099')
  for(const y of [16,18,20]) line(p,'M50 '+y+' q4 -1.8 8 0 t8 0','#533020a0',.28)
  name(p,to,67.5,35,7.4,35,ink)
}

function cotton(p:Pen,to:string,ink:string,stamp:Die) {
  p.fillStyle=gradient(p,19,0,74,64,'#fffaf0','#f3e6d3')
  p.fillRect(0,0,width,height)
  const gold=gradient(p,4,5,84,56,'#905b2a','#cd9a55','#9a6227')
  for (const i of [0,1]) {
    p.save()
    p.translate(i?88:6,i?58:6)
    p.rotate(i?-.1:Math.PI-.1)
    p.scale(-.71,.71)
    sprig(p,ink,gold)
    p.rotate(-1.2)
    p.scale(.78,-.78)
    sprig(p,ink,gold)
    p.restore()
  }
  stamp(p,47,19,7,gold,.54)
  if (accents.length) {
    accents[0](p,33,19,3.25,gold,.42)
    accents[1 % accents.length](p,61,19,3.25,gold,.42)
  } else {
    glint(p,34,19,1.75,gold)
    glint(p,60,19,1.75,gold)
  }
  name(p,to,47,36.2,9,52,ink)
  line(p,'M31 46 H44 M50 46 H63',gold,.24)
  glint(p,47,46,1.6,gold)
}

export function letterhead(card:Card,finish:Pack['finish']) {
  const ink={jade:'#1c5146',navy:'#213f63',cranberry:'#78283a',ivory:'#394766'}[finish]
  const stamp=die(card.emblem)
  const head=plate(24,24,10)
  stamp(head,12,12,8,ink,.65)
  head.strokeStyle='#be8e50'
  head.lineWidth=.32
  head.beginPath()
  head.arc(12,12,10.73,0,Math.PI*2)
  head.stroke()
  for(let i=0;i<12;i++) {
    const a=i*Math.PI/6
    dot(head,12+Math.sin(a)*10.73,12+Math.cos(a)*10.73,.46,'#ae8146')
  }
  const foot=christmas?plate(46,24,6):undefined
  if(foot) {
    foot.translate(2,22)
    firSprig(foot,'#b48340')
  }
  return {ink, stamp, grain:stock(), head:head.canvas, foot:foot?.canvas}
}

export function printPocket({ink,grain}:ReturnType<typeof letterhead>) {
  const p=plate(width,height,8)
  envelope(p,ink)
  return finish(p,grain)
}

export function printFace(card:Card,{ink,stamp,grain}:ReturnType<typeof letterhead>) {
  const p=plate(width,height,14)
  switch (card.style) {
    case 'seal': envelope(p,ink,card.to); break
    case 'fold': fold(p,card.to,ink,stamp); break
    case 'postcard': postcard(p,card.to,ink,stamp); break
    case 'cotton': cotton(p,card.to,ink,stamp); break
  }
  return finish(p,grain)
}

function finish(p:Pen,grain:HTMLCanvasElement) {
  p.resetTransform()
  p.globalCompositeOperation='overlay'
  p.globalAlpha=.22
  p.fillStyle=p.createPattern(grain,'repeat')!
  p.fillRect(0,0,p.canvas.width,p.canvas.height)
  return p.canvas
}
