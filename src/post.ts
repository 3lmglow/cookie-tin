import {
  CanvasTexture, CatmullRomCurve3, DoubleSide, Group, LatheGeometry,
  Mesh, MeshBasicMaterial, PlaneGeometry, ShaderMaterial, SRGBColorSpace, TubeGeometry, Vector2, Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { random } from './noise.ts'
import { accents } from './signet.ts'

// A sheet of unbleached parcel paper over the leather sorting desk.
// Sample the grain on the bias, so the flax weave doesn't show through.
export const winterSurface = `
  vec2 fibre = texture2D(fabric, xy.yx / vec2(32.,69.)).gr-.5;
  float tooth = .5*speckle + .19*fibre.x + .26*fibre.y;
  float flake = smoothstep(.13,.32,fibre.y) - smoothstep(.13,.32,-fibre.y);
  vec2 q = mat2(.934,-.358,.358,.934)*xy;
  float crease = abs(mod(q.y+q.x*.08+65.+.2*sin(.12*q.x),109.)-54.5);
  float ridge = .045*exp(-crease*1.4)-.027*exp(-abs(crease-1.1)*2.);
  float deckle = q.y-108.+.17*thread.x;
  vec3 kraft = vec3(.747,.495,.278)*(1.+tooth+.17*flake+ridge+.46*fold);
  vec3 leather = vec3(.209,.027,.041)*(1.+tooth*1.2);
  float glint = 1.-smoothstep(.08,.36,abs(abs(deckle-7.)-1.));
  leather = mix(leather,vec3(.78,.445,.145),glint*.62);
  leather *= 1.-.46*exp(-max(0.,deckle)*.51);
  vec3 base = mix(kraft,leather,smoothstep(-.17,.17,deckle))*window;`

const tau = Math.PI*2
type Ink = CanvasRenderingContext2D
function press(width: number, height: number, unit: number) {
  const c = document.createElement('canvas')
  c.width = width*unit
  c.height = height*unit
  // These small print plates are read back as texture pixels, not animated.
  const ink = c.getContext('2d', { willReadFrequently: true })!
  ink.scale(unit,unit)
  ink.lineCap = ink.lineJoin = 'round'
  return ink
}
function print(ink: Ink) {
  const map = new CanvasTexture(ink.canvas)
  map.colorSpace = SRGBColorSpace
  map.anisotropy = 4
  return map
}
function path(ink: Ink, data: string, paint: string, weight = 0) {
  if (weight) {
    ink.strokeStyle = paint
    ink.lineWidth = weight
    ink.stroke(new Path2D(data))
  } else {
    ink.fillStyle = paint
    ink.fill(new Path2D(data))
  }
}
function dot(ink: Ink, x: number, y: number, r: number, color: string, weight = 0) {
  ink.beginPath()
  ink.arc(x,y,r,0,tau)
  if (weight) {
    ink.strokeStyle = color
    ink.lineWidth = weight
    ink.stroke()
  } else {
    ink.fillStyle = color
    ink.fill()
  }
}
function star(ink: Ink, x: number, y: number, r: number, color: string) {
  ink.save()
  ink.translate(x,y)
  ink.scale(r,r)
  path(ink,'M0 -1 Q.11 -.11 .8 0 Q.11 .11 0 1 Q-.11 .11 -.8 0 Q-.11 -.11 0 -1',color)
  ink.restore()
}

// The same engraving appears in reverse on the rubber face of the handstamp.
function cancellation(die: boolean, compact: boolean) {
  const p = press(die ? 32 : 66,32,compact ? 10 : 16)
  const red = die ? '#a94232' : '#7e2026'
  p.translate(16,16)
  if (die) p.scale(-.94,.94)
  dot(p,0,0,14.2,red,.57)
  dot(p,0,0,13.2,red,.22)
  dot(p,0,0,8.8,red,.33)
  p.fillStyle = red
  p.textAlign = 'center'
  p.textBaseline = 'middle'
  p.font = 'bold 2.95px serif'
  for (const [line,sign] of [['NORTH POLE',1],['EXPRESS',-1]] as const) {
    for (let i=0; i<line.length; i++) {
      p.save()
      p.rotate(sign*(i-(line.length-1)*.5)*.262)
      p.fillText(line[i],0,-11*sign+.15)
      p.restore()
    }
  }
  for (const x of [-11,11]) star(p,x,0,1.6,red)
  p.font = 'bold 3.72px serif'
  p.fillText('24 DEC',0,.23,14.6)
  path(p,'M-8.36 -2.7 H8.36 M-8.36 2.7 H8.36',red,.47)
  for (const y of [-5.55,5.55]) {
    star(p,0,y,2.13,red)
    for (const x of [-3.8,3.8]) star(p,x,y,.88,red)
  }
  if (!die) {
    for (let i=-2; i<=2; i++) {
      p.save()
      p.translate(15.5,2.75*i)
      path(p,'M0 0 C6 4 10 -4 16 0 S26 -4 32 0',red,.63)
      p.restore()
    }
    const rng = random(2412)
    const pixels = p.getImageData(0,0,p.canvas.width,p.canvas.height)
    for (let i=3; i<pixels.data.length; i+=4) pixels.data[i] *= .97 - .92*rng()**4
    p.putImageData(pixels,0,0)
  }
  return print(p)
}

const ivory = '#ffefc9'
const dusk = '#193d52'
const vermilion = '#b73127'
const gold = '#f7bb59'

// Two tiny woodcuts, drawn in millimetres directly on the stamp stock.
function postage(house: boolean, compact: boolean) {
  const p = press(24,30,compact ? 12 : 20)
  const ink = house ? dusk : '#1b5249'
  const edge = house ? '#336679' : '#8e2826'
  p.fillStyle = ivory
  p.fillRect(0,0,24,30)
  p.fillStyle = edge
  p.fillRect(1.6,1.6,20.8,26.8)
  p.lineWidth = .19
  p.strokeStyle = ivory
  p.strokeRect(2.17,2.17,19.66,25.66)
  p.save()
  p.beginPath()
  p.rect(2.78,2.78,18.44,21.25)
  p.clip()
  p.fillStyle = house ? '#4b8191' : '#97b4a1'
  p.fillRect(2,2,20,23)
  const rng = random(house ? 134 : 781)
  for (let i=0; i<69; i++) dot(p,3+18*rng(),3+20*rng(),.05+.16*rng(),ivory)
  for (const [x,y,r] of [[9,5.4,.81],[19.6,8.2,.65],[5.3,11,.82],[16,4.7,.56]])
    star(p,x,y,r,ivory)
  if (house) {
    dot(p,13.9,9.1,3.84,'#fbd175')
    path(p,'M1 15 L7 10 L11 14 L17 10 L23 15 V24 H1','#a2bfbc')
    path(p,'M3 22 Q17 17 23 18 V25 H3',ivory)
  }
  function pine(x: number, y: number, h: number) {
    p.save()
    p.translate(x,y)
    p.scale(h/10,h/10)
    path(p,'M-.22 0 V-1.45 H.22 V0 M0 -10 L-1.53 -6.5 L-.84 -6.77 L-2.2 -4 L-1.15 -4.5 L-2.97 -1.61 Q0 -.57 2.97 -1.61 L1.15 -4.5 L2.2 -4 L.84 -6.77 L1.53 -6.5Z',ink)
    path(p,'M-1.4 -6.72 L0 -10 M-2 -4.1 L-1 -6 M-2.8 -1.8 L-1.35 -4.23',ivory,.31)
    p.restore()
  }
  pine(3.5,20,12)
  pine(7.05,21,8.6)
  pine(20.5,20.5,13.6)
  path(p,'M0 21 Q6 17 13 20 T24 18 V26 H0',ivory)
  if (house) {
    path(p,'M8 21 V16 L11.5 12 L18 16 V21Z',vermilion)
    path(p,'M14.8 16 L18 16 V21 H14.8 M15.4 13 V10.4 H16.8 V14',ink)
    path(p,'M16 10 C16 8 12.7 9.5 13.3 7.1 S10 6.24 10.7 4.4',ivory,.55)
    path(p,'M7.4 16.8 L11.4 11.9 H15.9 L19.1 16.8 H14.9 L11.4 12.5Z',dusk)
    path(p,'M7.2 16.3 L11.4 11.35 H16.25 L19.22 15.91 Q17 15.11 14.54 15.78 L11.34 12.46 L7.48 16.9Z',ivory)
    path(p,'M9.4 20 V16.55 H13.15 V20 M15.6 19.45 V17.34 H17.18 V19.45Z',gold)
    path(p,'M11.27 16.5 V20.6 M9 18.24 H13.37',ink,.34)
    path(p,'M5 21.12 Q8 19 12.5 20 T22 20 V25 H5',ivory)
    path(p,'M9.2 21.57 Q14 20.46 18.2 21.34 M11 22.2 Q13 21.74 15 22 M4 23 L7.7 22.8','#81a9a9',.28)
    pine(5.5,23.7,11.2)
  } else {
    // A robin waiting on the snowy roof of a pillar box.
    path(p,'M7.9 10 H16.1 V22 H7.9',vermilion)
    path(p,'M14.5 10 H16.3 V22 H14.5 M7.2 21 H16.8 V22.6 H7.2','#812123')
    path(p,'M6.6 10.6 Q12 6.4 17.4 10.6 V11.4 H6.6Z',vermilion)
    path(p,'M6.4 10.4 Q6.6 8.34 9.9 8.3 Q15 7.8 17.6 10.4 C13 9.4 10 11.2 6.4 10.4',ivory)
    path(p,'M9 12.4 H15 V14 H9Z',ink)
    path(p,'M9 12.28 H15 M9.8 15.5 H14.2 V18.5 H9.8Z M9.8 15.5 L12 17.3 L14.2 15.5',ivory,.35)
    star(p,12,19.83,.94,gold)
    path(p,'M12 7 L14.2 5 L17.63 4.6 L15.8 6.71 Q15.4 8.57 12 8.6Z',ink)
    dot(p,12.65,6.72,1.91,ink)
    dot(p,12.32,7.42,1.29,vermilion)
    dot(p,11.89,5.94,.25,ivory)
    path(p,'M10.9 6.2 L9.51 6.8 H11.1',gold)
    path(p,'M3 21.41 Q8 22.47 11.3 21.9 T22 21 V25 H3',ivory)
  }
  path(p,'M2 2 H7.9 V7 L5.34 8.5 L2 7Z',edge)
  p.textAlign = 'center'
  p.font = 'bold 3.78px serif'
  p.fillStyle = ivory
  p.fillText(house ? '10' : '5',5.34,6.5)
  p.restore()
  p.fillStyle = ivory
  p.textAlign = 'center'
  p.font = 'bold 2.44px serif'
  p.fillText('N O Ë L',12,26.8)
  for (const x of [5,19]) star(p,x,25.88,.92,gold)
  p.globalCompositeOperation = 'destination-out'
  for (let i=0;i<15;i++) {
    for (const x of [0,24]) dot(p,x,i*2+1,.65,'black')
    if (i<12) for (const y of [0,30]) dot(p,i*2+1,y,.65,'black')
  }
  for (const x of [0,24]) for (const y of [0,30]) dot(p,x,y,.6,'black')
  const paper = new PlaneGeometry(24,30,16,18)
  const v = paper.attributes.position
  for (let i=0;i<v.count;i++) {
    const x=v.getX(i)/12, y=v.getY(i)/15
    v.setZ(i,.23+.15*x*x+.84*Math.max(0,(x+y)*.5)**5)
  }
  const material=finish(`
    vec4 pigmentInk=texture2D(pigment,st);
    if(pigmentInk.a<.56)discard;
    vec3 result=pigmentInk.rgb*(1.025+.09*grain);
  `,print(p))
  material.side=DoubleSide
  return new Mesh(paper,material)
}

// All three materials see the same high window as the tin. q stays in
// object space for turned grooves, paper creases and the lay of the yarn.
function finish(fragment: string, paint?: CanvasTexture) {
  return new ShaderMaterial({
    uniforms: paint ? { pigment:{ value:paint } } : {},
    vertexShader:`
      varying vec3 q, N, pos, side;
      varying vec2 st;
      void main(){
        q=position; st=uv; side=normal;
        pos=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      varying vec3 q, N, pos, side;
      varying vec2 st;
      uniform sampler2D pigment;
      void main(){
        vec3 n=normalize(N), v=normalize(cameraPosition-pos);
        vec3 sun=normalize(vec3(-.66,.52,.54));
        vec3 refl=reflect(-v,n);
        float lit=max(dot(n,sun),0.);
        float shine=max(dot(refl,sun),0.);
        float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
        vec3 cell=fract(vec3(floor(st*vec2(925.,547.)),floor(q.z*14.))*.1031);
        cell+=dot(cell,cell.yzx+33.33);
        float grain=fract((cell.x+cell.y)*cell.z)-.5;
        ${fragment}
        gl_FragColor=vec4(result,1.);
        #include <colorspace_fragment>
      }`,
  })
}

function shadows() {
  return [new Path2D(),new Path2D(),new Path2D()]
}

// A single lathe profile, from the rubber printing plate through the
// knurled brass ferrule to a French-polished rosewood handle.
function handstamp(compact: boolean) {
  const turn = [
    [0,0],[13.9,0],[14.4,.1],[14.72,.5],[14.72,1.75],[14.43,2],[13.8,2.1],
    [13.8,2.26],[15.68,2.26],[16,2.58],[16.1,2.84],[16.1,3.24],[15.66,3.55],
    [15.64,5.9],[16.1,6.15],[16.1,6.51],[15.84,6.81],[15.2,6.87],[15.2,7.21],
    [15.52,7.45],[15.5,8.42],[15.15,8.92],[14.82,9.11],[14,9.22],[13.6,9.41],
    [13.53,9.86],[12.98,10.22],[11,10.66],[9.2,11.36],[8.16,12.25],[7.9,13.2],
    [8.31,13.5],[8.5,13.86],[8.42,14.31],[8.16,14.54],[7.53,14.61],
    [7.43,15],[7.73,15.22],[7.73,18.21],[7.9,18.5],[7.9,18.9],[7.53,19.13],
    [6.86,19.13],[6.86,19.37],[7.52,19.62],[8.1,20.14],[8.36,20.82],[8.33,21.44],
    [8.06,22.01],[7.36,22.47],[6.49,22.83],[6.25,23.53],[6.22,24.6],
    [6.49,24.79],[6.49,25.34],[6.2,25.52],[5.86,26.89],[5.51,29.33],[5.5,31],
    [5.84,34.38],[6.57,37.34],[7.71,40.35],[9.34,44.03],[11.03,48.78],
    [12.11,52.6],[12.68,55.9],[12.67,58.49],[12.17,60.94],[11.21,63.1],
    [9.62,65.01],[8,66.18],[6.43,66.97],[4.6,67.51],[2.8,67.84],[0,68],
  ]
  const shape = new LatheGeometry(turn.map(([r,y])=>new Vector2(r,y)),compact ? 56 : 84)
  const handle = new Mesh(shape,finish(`
    float y=q.y, a=st.x*6.2831853;
    float light=.32+.95*lit+.13*n.z+.07*grain;
    float window=pow(shine,18.)+.59*pow(shine,95.);
    float soft=pow(shine,4.);
    vec3 result;
    if(y<.17){
      vec2 die=q.xz/32.+.5;
      float raised=texture2D(pigment,die).a;
      float bevel=texture2D(pigment,die+.004).a-texture2D(pigment,die-.004).a;
      vec3 rubber=mix(vec3(.107,.018,.015),vec3(.31,.067,.037),raised);
      result=rubber*(.73+.41*lit+.07*grain+.51*bevel);
    }else if(y<2.19){
      result=vec3(.126,.021,.018)*light;
    }else if(y<7.12 || (y>14.86&&y<19.25)){
      float knurl=1.;
      if(y>3.68 && y<5.78){
        knurl=.85+.14*sin(a*96.+y*3.)+.08*sin(a*96.-y*3.);
      }
      float stripe=.5+.5*cos(13.*refl.x+2.*refl.z);
      vec3 brass=vec3(.93,.493,.118)*(.17+.78*lit+.48*soft+.16*grain);
      brass*=.75+.32*stripe+.21*step(.27,refl.z);
      result=knurl*(brass+vec3(1.,.81,.41)*(1.5*window+.31*rim));
    }else{
      // End grain follows the flare in the handle rather than its UV rows.
      float grainline=1.3*sin(a*5.+.18*y)+.65*cos(a*11.-.21*y);
      float fibre=.14*sin(a*34.+grainline*3.)+.049*sin(a*117.+grainline*6.);
      float flame=.17*sin(a*4.+.17*y)+.12*cos(a*10.-y*.08);
      vec3 wood=vec3(.238,.044,.015)*(1.+fibre+flame);
      if(y<15.)wood*=vec3(.69,.64,.72);
      result=wood*light+vec3(.92,.64,.4)*(.42*window+.072*soft+.16*rim);
    }
    result*=.49+.51*smoothstep(-1.,.15,n.z);
  `,cancellation(true,compact)))
  // Both the rim and the bulb rest on the desk.
  handle.rotation.x=-.067
  handle.position.z=16.52
  const paths = shadows()
  for (const [i,y,w,h] of [[0,5,8,3],[0,57,6,7],[1,5,14,5.5],[1,56,10,11]]) {
    paths[i].moveTo(w,y)
    paths[i].ellipse(0,y,w,h,0,0,tau)
  }
  const outline = [...turn,...turn.slice().reverse().map(([r,y])=>[-r,y])]
  for (const [r,y] of outline) paths[2].lineTo(r,y)
  paths[2].closePath()
  return { mesh:new Group().add(handle), paths }
}

// A brass post horn and red bow on a clipped-corner luggage label.
const tagShape = 'M0 5 L5 0 H34 V17 H5 L0 12Z'
function tag(compact: boolean) {
  const p = press(34,17,compact ? 10 : 16)
  path(p,tagShape,ivory)
  path(p,'M1 5.5 L5.5 1 H33 V16 H5.5 L1 11.5Z','#ae7643',.26)
  path(p,'M31.94 1.52 V15.48','#ae7643',.16)
  for (const x of [9,29.3]) star(p,x,8.5,1.43,vermilion)
  dot(p,4.4,8.5,2.12,'#a66c33')
  dot(p,4.4,8.5,1.79,gold)
  dot(p,4.4,8.5,1.28,'#392114')
  p.translate(19.2,8.5)
  if (accents.length) {
    dot(p,0,0,5.85,'#ae7643',.33)
    dot(p,0,0,5.19,'#ae7643',.14)
    accents[0](p,0,0,4.45,vermilion,.6)
  } else {
    p.rotate(-.27)
    const sienna='#ac5d21'
    dot(p,-.2,.55,3.72,sienna,1.49)
    dot(p,-.2,.55,3.72,'#edb14c',.81)
    path(p,'M-3.76 1.27 Q-4.3 -2 -7.43 -2.82 M-7.16 -3.55 L-7.61 -2.13',sienna,.92)
    path(p,'M2.94 2.83 Q5 -.51 7.65 -.66 L5.53 -5.37 Q4.33 -2.52 1.03 -2.83Z',sienna)
    path(p,'M3.35 1.34 Q5.2 -.78 7.2 -.88 L5.75 -4.61 Q4.85 -2.51 2.34 -2.31Z','#e4a340')
    path(p,'M5.52 -5.41 L7.8 -.43',sienna,.87)
    path(p,'M0 4 Q-5 .54 -4.66 4 Q-4.63 6 0 4 Q5 6.43 4.89 4 Q5 1.27 0 4 M-.3 3 L-3 6.41 L-1.33 6.14 L0 4.36 L1.44 6.3 L3 6.62Z',vermilion)
  }
  const label = new Mesh(new PlaneGeometry(34,17),new MeshBasicMaterial({map:print(p),alphaTest:.48}))
  label.rotation.z=-.24
  label.position.set(14,-16,21.82)
  return label
}

function wrapping(compact: boolean) {
  const unit=compact ? 6 : 10
  // Reserve the last 22 mm of the texture for unshadowed side panels.
  const ink=press(94,84,unit)
  ink.fillStyle='#185046'
  ink.fillRect(0,0,94,84)
  ink.translate(47,31)
  const rng=random(2525)
  for (let j=-3;j<=5;j++) {
    for (let i=-4;i<=4;i++) {
      ink.save()
      ink.translate(i*14+7*(Math.abs(j)%2)+2,j*11-2)
      ink.rotate(.45*rng())
      if ((i+j)%2) {
        for (let k=0;k<6;k++) {
          path(ink,'M0 0 L0 -3.3 M-.89 -2.48 L0 -1.54 L.89 -2.48','#cbb06e',.25)
          ink.rotate(tau/6)
        }
      } else {
        star(ink,0,0,1.89,'#eed091')
        for (const x of [-2.6,2.6]) dot(ink,x,0,.31,'#debb79')
      }
      ink.restore()
    }
  }
  for (let i=0;i<321;i++) dot(ink,94*rng()-47,84*rng()-31,.08+rng()*.18,'#c8c182')
  // Contact and cast shadows on the wrapping, distinct from the larger
  // silhouettes on the desk. Canvas coordinates point down the sheet.
  ink.save()
  ink.translate(14.6,16.6)
  ink.rotate(.24)
  ink.shadowBlur=unit*1.6
  ink.shadowColor='#130d05'
  ink.translate(-17,-8.5)
  path(ink,tagShape,'#071f17')
  ink.restore()
  return {ink,unit}
}

function parcel(compact: boolean) {
  const mesh=new Group()
  const paths=shadows()
  for (const path of paths) path.roundRect(-46.8,-30.8,93.6,61.6,1.17)
  const {ink,unit}=wrapping(compact)
  const paper=new Mesh(new RoundedBoxGeometry(94,62,20,3,1.24),finish(`
    vec2 uv=vec2(q.x/94.+.5,(q.y+53.)/84.);
    vec3 top=texture2D(pigment,uv).rgb;
    // Visible end flaps, with a paper lip on the top half of each fold.
    float sideX=step(.6,abs(side.x));
    float along=mix(q.x,q.y,sideX);
    float margin=mix(47.,31.,sideX)-abs(along);
    float tuck=margin-(10.-abs(q.z));
    float seam=min(abs(tuck),max(abs(q.z-.5),-tuck));
    float crease=exp(-3.*seam);
    float strand=mix(abs(q.x+10.),abs(q.y+5.),sideX);
    vec2 backUV=vec2(along/94.+.5,(q.z+11.)/84.);
    vec3 edge=texture2D(pigment,backUV).rgb;
    edge*=1.-.65*crease-.49*exp(-strand*.8);
    edge*=1.+.23*smoothstep(-.15,.35,tuck);
    vec3 pine=mix(edge,top,smoothstep(.37,.77,side.z));
    vec3 result=pine*(.37+1.06*lit+.14*grain+.22*rim+.26*pow(shine,10.));
    result*=.68+.32*smoothstep(-10.,-5.,q.z);
  `,print(ink)))
  paper.position.z=11.72
  mesh.add(paper,tag(compact))

  const yarn=finish(`
    float phase=st.x*.156+st.y;
    float spin=cos(6.2831853*phase);
    float twill=sin(6.2831853*(10.*phase-5.*st.y));
    float aa=clamp(fwidth(phase)*2.5,.06,.52);
    vec3 dye=mix(vec3(.569,.016,.027),vec3(1.,.859,.643),smoothstep(-aa,aa,spin+.17));
    float thread=.82+.18*abs(spin)+.1*twill+.11*grain;
    vec3 result=dye*thread*(.41+1.09*lit+.16*rim)+vec3(.16,.1,.072)*pow(shine,14.);
    result*=.71+.29*n.z;
  `)
  // Tube UV is measured in mm so both short loops and the long free end
  // have exactly the same twist pitch, including around the folded corners.
  function tie(knots: number[][], loop=false) {
    const curve=new CatmullRomCurve3(knots.map(([x,y,z])=>new Vector3(x,y,z)),loop)
    const run=curve.getLength()
    const count=Math.ceil(run*(compact ? 1.32 : 2.2))
    const steps=compact ? 8 : 12
    const shape=new TubeGeometry(curve,count,.92,steps,loop)
    const uv=shape.attributes.uv
    const length=loop ? Math.round(run*.156)/.156 : run
    for (let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*length)
    if (!loop) {
      const index=Array.from(shape.index!.array)
      const tip=(steps+1)*count
      for (let i=1;i<steps-1;i++) index.push(0,i+1,i,tip,tip+i,tip+i+1)
      shape.setIndex(index)
    }
    mesh.add(new Mesh(shape,yarn))
    const line=curve.getSpacedPoints(count)
    // Project only the string visible outside the parcel onto the desk.
    const contact=new Path2D(),raised=new Path2D()
    for (let i=1;i<line.length;i++) {
      const a=line[i-1],b=line[i]
      if (Math.abs(a.x)>46 || Math.abs(a.y)>30) {
        const h=a.z
        const cast=paths[h<4?0:h<10?1:2]
        const u=new Vector2(b.y-a.y,a.x-b.x).setLength(1.08)
        cast.moveTo(a.x+u.x,a.y+u.y)
        cast.lineTo(b.x+u.x,b.y+u.y)
        cast.lineTo(b.x-u.x,b.y-u.y)
        cast.lineTo(a.x-u.x,a.y-u.y)
        cast.closePath()
      }
      if (a.z<21.1) continue
      const cast=a.z<24 ? contact : raised
      cast.moveTo(a.x,-a.y)
      cast.lineTo(b.x,-b.y)
    }
    for (const [i,stroke] of [contact,raised].entries()) {
      ink.save()
      ink.strokeStyle=i ? '#0712073b' : '#0c1a13a0'
      ink.lineWidth=i ? 2.5 : 2
      ink.shadowColor='#1b0901'
      ink.shadowBlur=unit*(i ? 3.5 : 1.22)
      ink.shadowOffsetX=unit*(i ? 2.28 : .75)
      ink.shadowOffsetY=unit*(i ? 1.8 : .61)
      ink.stroke(stroke)
      ink.restore()
    }
  }
  for (const cross of [false,true]) {
    const d=cross ? 47 : 31
    const front=[[0,22.64],[d-8,22.64],[d-2,22.64],[d+.15,22.24],[d+.9,20.44],
      [d+.93,16],[d+.93,6],[d+.91,3.24],[d+.55,1.57],[d-.9,.92],[d-6,.92]]
    const ring=[...front,[0,.92],...front.slice(1).reverse().map(([v,z])=>[-v,z])]
    tie(ring.map(([v,z])=>cross ? [v,-5,z] : [-10,v,z]),true)
  }
  tie([[-9,-5,24],[-16,-3,27],[-26,6,27],[-33,7,24.5],[-34,3,23.5],
    [-30,-1,23.5],[-21,-2,23.9],[-11,-5,24]])
  tie([[-10,-5,24.1],[-3,5,26.8],[6,12,24.9],[11,11,23.5],[10,6.2,23.2],
    [5,2,23.45],[-3,-2,23.87],[-10,-5,25.8]])
  tie([[-12,-6.5,22.7],[-10,-7.8,24.5],[-9,-7.1,26.48],[-9.9,-5,27.23],
    [-11,-3,26.2],[-11.4,-2.8,24.3],[-10.37,-3.1,23.7]])
  tie([[-10,-5,25],[-19,-10,24],[-24,-16,23.2],[-33,-18.5,22.8],[-40,-17.5,22.8]])
  tie([[-10,-4.8,25],[-5,-7.5,24],[-1,-12,23.6],[1.56,-13.02,22.64]])
  tie([[-9,-5,25],[-4,0,26],[8,4,27.2],[20,5,23.1],[32,6,22.7],[43,9,22.88],
    [47.6,10,22.22],[50.3,12,18],[53,14,8],[57,15,2],[64,17,1],
    [80,24,1],[99,25,1.24],[116,25,1.15],[132,31,1.3],[141,42,1.13],
    [132,46,1.2],[118,41,1.6],[114,32,2.45],[121,25,3.52],[140,23,1.15],
    [155,32,1.08],[172,40,1.55],[189,41,1.03]])
  return {mesh,paths}
}

export function winterTable(compact: boolean) {
  const box=parcel(compact)
  const stamp=handstamp(compact)
  const pair=[postage(false,compact),postage(true,compact)]
  const mark=new Mesh(new PlaneGeometry(66,32),new MeshBasicMaterial({
    map:cancellation(false,compact),transparent:true,depthWrite:false,opacity:.83,
  }))
  mark.geometry.translate(17,0,.07)
  const meshes=[box.mesh,stamp.mesh,mark,...pair]
  function arrange(wide: boolean) {
    const paths=shadows()
    function place(mesh: Group|Mesh,x: number,y: number,theta: number,cast?: Path2D[]) {
      mesh.position.set(x,y,0)
      mesh.rotation.z=theta
      if (!cast) return
      mesh.updateMatrix()
      const transform=new DOMMatrix(mesh.matrix.elements)
      for (const [i,path] of cast.entries()) paths[i].addPath(path,transform)
    }
    const paper=new Path2D()
    paper.rect(-11.94,-14.94,23.88,29.88)
    if (wide) {
      place(box.mesh,-167,107,-.178,box.paths)
      place(stamp.mesh,-112,-77,1.23,stamp.paths)
      place(mark,-185,-79,-.21)
      place(pair[0],-144,-29,-.21,[paper])
      place(pair[1],-113,-24,.19,[paper])
    } else {
      place(box.mesh,-53,139,-.025,box.paths)
      place(stamp.mesh,-68,-121,-2.88,stamp.paths)
      place(mark,70,-163,1.26)
      place(pair[0],32,123,-.21,[paper])
      place(pair[1],63,132,.17,[paper])
    }
    // In landscape the card slides over the stamp stock on its way out.
    // Press those two sheets below its underside but above its shadow.
    for (const sheet of pair) {
      sheet.scale.z=wide ? .025 : 1
      sheet.position.z=wide ? .094 : 0
    }
    return paths
  }
  return {meshes,arrange}
}
