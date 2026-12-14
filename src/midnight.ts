import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, DoubleSide,
  Float32BufferAttribute, Group, LatheGeometry, Mesh, PlaneGeometry, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { random } from './noise.ts'
import { accents } from './signet.ts'

// Indigo book cloth, lit diffusely from the upper left. Keep the linen and
// the couched gold thread in the same coordinates as the contact shadows.
export const winterSurface = `
  vec2 flax=texture2D(fabric,p/47.).rg-.5;
  vec2 v=xy+.13*flax;
  float nap=.88*flax.x+.44*flax.y+.51*thread.x;
  float lamp=1.-smoothstep(36.,258.,length(xy-vec2(-110.,83.)));
  vec3 linen=vec3(.019,.015,.052)+vec3(.024,.011,.014)*lamp;
  vec3 base=linen*(.41+.59*window)*(1.+nap);

  vec2 pole=v+vec2(22.,12.);
  float orbit=length(pole);
  float az=atan(pole.y,pole.x);
  float rails=min(abs(orbit-132.),abs(orbit-135.));
  float aa=max(.07,.54*fwidth(orbit));
  float stitch=1.-smoothstep(.13-aa,.13+aa,rails);
  float dots=length(vec2(orbit-138.,(fract(az*31.831)-.5)*4.33));
  stitch+=1.-smoothstep(.31-aa,.31+aa,dots);
  // A loose scatter of embroidered points. Size and angle vary by cell.
  vec2 cell=floor(v/34.);
  vec3 h=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
  h+=dot(h,h.yzx+33.33);
  h=fract((h.xxy+h.yzz)*h.zyx);
  vec2 star=(fract(v/34.)-.18-.64*h.xy)*34.;
  vec2 rays=abs(star+vec2(star.y,-star.x)*(.47-h.x));
  float size=.25+2.35*h.z*h.z*h.z;
  float shape=(sqrt(rays.x*1.14)+sqrt(rays.y));
  float flare=1.-smoothstep(size-aa,size+aa,shape*shape);
  float glint=max(flare,1.-smoothstep(.5*sqrt(size)-aa,.5*sqrt(size)+aa,length(star)));
  vec3 gilt=vec3(.72,.393,.115)*(.79+.46*lamp+nap);
  base=mix(base,gilt,max(.48*stitch,glint*(.34+.44*h.z)));`

const tau = 2*Math.PI
const { sin, cos } = Math
type Pen = CanvasRenderingContext2D

function plate(width:number, height:number, scale:number) {
  const canvas = document.createElement('canvas')
  canvas.width = width*scale
  canvas.height = height*scale
  const p = canvas.getContext('2d')!
  p.scale(scale,scale)
  p.translate(width/2,height/2)
  p.textAlign='center'
  p.textBaseline='middle'
  p.lineCap=p.lineJoin='round'
  return p
}
function circle(p:Pen, x:number,y:number,r:number, ink:string, w=0) {
  p.beginPath()
  p.arc(x,y,r,0,tau)
  if (w) {
    p.lineWidth=w
    p.strokeStyle=ink
    p.stroke()
  } else {
    p.fillStyle=ink
    p.fill()
  }
}
function mark(p:Pen,x:number,y:number,r:number,ink:string) {
  p.save()
  p.translate(x,y)
  p.scale(r,r)
  p.fillStyle=ink
  p.fill(new Path2D('M0 -1 Q.11 -.12 .8 0 Q.1 .12 0 1 Q-.1 .12 -.8 0 Q-.1 -.12 0 -1'))
  p.restore()
}

// A winter chart printed from two plates. The lines connect the belt and
// shoulders of Orion and run out of the lower margin towards Sirius.
function atlas(compact:boolean) {
  const p=plate(114,96,compact?7:12)
  const parchment='#dfbf87', indigo='#272745', gold='#e3b468', star='#ffe8ba'
  p.fillStyle=parchment
  p.fillRect(-57,-48,114,96)
  for(const [inset,w] of [[2,.55],[2.94,.17],[4,.24]]) {
    p.strokeStyle='#59371f'
    p.lineWidth=w
    p.strokeRect(-57+inset,-48+inset,114-2*inset,96-2*inset)
  }
  for(const i of [-1,1]) for(const j of [-1,1]) {
    p.save()
    p.scale(i,j)
    p.fillStyle=indigo
    p.fill(new Path2D('M-52.2 -43.2H-17Q-38 -36 -52.2 -11Z'))
    mark(p,-46,-37,5.5,gold)
    for(const [x,y] of [[-49,-28],[-36,-40],[-40,-35]]) mark(p,x,y,1.6,star)
    p.restore()
  }
  p.save()
  p.scale(1,.837)
  circle(p,0,0,51.8,indigo)
  circle(p,0,0,51.3,gold,.32)
  circle(p,0,0,49,gold,.23)
  for(let i=0;i<240;i++) {
    p.rotate(tau/240)
    p.lineWidth=i%5?.16:.32
    p.strokeStyle=gold
    p.beginPath()
    p.moveTo(0,-51.2)
    p.lineTo(0,i%5?-50.4:-49)
    p.stroke()
  }
  p.beginPath()
  p.arc(0,0,49,0,tau)
  p.clip()
  p.strokeStyle='#be95628c'
  p.lineWidth=.19
  for(let i=-5;i<=5;i++) {
    p.beginPath()
    p.moveTo(-55,10*i-8)
    p.quadraticCurveTo(0,10*i+17,55,10*i-8)
    p.moveTo(0,-53)
    p.quadraticCurveTo(i*18,0,0,53)
    p.stroke()
  }
  const rng=random(172)
  for(let i=0;i<580;i++){
    const x=100*rng()-50, y=100*rng()-50
    circle(p,x,y,.059+.26*rng()**4,star)
    if (i%16===0) mark(p,x,y,.43+1.29*rng(),star)
  }
  p.lineWidth=.45
  p.strokeStyle='#efc281'
  p.stroke(new Path2D('M-26 34 L-9 17 L-12 -1 L7 -3 L0 13 L11 32 L-9 17 M0 13 L-9 17 M-12 -1 L-23 -4 L-29 -18 L-19 -24 L-18 -13 L-12 -1 M7 -3 L19 7 L29 1 L32 10 L30 20 L24 30 M29 1 L28 -10 L24 -17 M-12 -1 L-4 -6 L7 -3'))
  for(const [x,y,r] of [[-26,34,3.5],[-9,17,2.67],[-4.5,15,2.35],[0,13,2.7],[11,32,4.1],
    [-12,-1,4.3],[7,-3,3.6],[-23,-4,2],[-29,-18,1.8],[-19,-24,2.2],[-18,-13,1.5],[-4,-6,2.7],
    [19,7,2.82],[29,1,2],[32,10,2],[30,20,2.3],[24,30,1.5],[28,-10,1.7],[24,-17,1.6]]) {
    circle(p,x,y,r*.35,star)
    mark(p,x,y,r,star)
    if(r>3) circle(p,x,y,r*.68,gold,.23)
  }
  p.font='italic 4.6px serif'
  p.fillStyle=star
  p.fillText('Orion',-4.5,30)
  p.font='italic 3.5px serif'
  p.fillText('Rigel',11,39)
  p.fillText('Bellatrix',15,-7)
  p.restore()
  // A small registration seal from the same die as the cookies.
  circle(p,45,36,5.2,'#953e2c')
  circle(p,45,36,4.67,parchment,.21)
  if(accents.length) accents[0](p,45,36,3.72,parchment,.42)
  else mark(p,45,36,3.66,parchment)
  const map=new CanvasTexture(p.canvas)
  map.colorSpace=SRGBColorSpace
  map.anisotropy=4
  const mesh=new Mesh(new PlaneGeometry(114,96),new ShaderMaterial({
    uniforms:{ atlas:{value:map} },
    vertexShader:`
      varying vec2 st;
      void main(){
        st=uv;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec2 st;
      uniform sampler2D atlas;
      void main(){
        vec2 p=(st-.5)*vec2(114.,96.);
        vec3 h=fract(floor(p.xyx*9.72)*vec3(.1031,.103,.0973));
        h+=dot(h,h.yzx+33.33);
        float grain=fract((h.x+h.y)*h.z)-.5;
        float d=abs(p.x-1.);
        float crease=.143*exp(-d*.94)-.22*exp(-abs(p.x)*1.26);
        float rim=min(57.-abs(p.x),48.-abs(p.y));
        vec3 pigment=texture2D(atlas,st).rgb;
        float glow=.59-.23*st.y+.33*st.x+.09*sin(p.y*.12+p.x*.038);
        vec3 light=vec3(1.,.907,.824)*(glow+.26*grain+crease-.18*exp(-rim));
        gl_FragColor=vec4(pigment*light+vec3(.003,.002,.013),1.);
        #include <colorspace_fragment>
      }`,
  }))
  return mesh
}

// The red plate etches the brass, blue lays down vitreous enamel.
function engraving(compact:boolean) {
  const p=plate(56,56,compact?10:17)
  const gilt='#ff0000', etch='#130000', enamel='#0000ff'
  circle(p,0,0,30,gilt)
  circle(p,0,0,27.6,etch,.19)
  circle(p,0,0,25.92,etch,.18)
  circle(p,0,0,22.2,enamel)
  for(let i=0;i<144;i++){
    p.rotate(tau/144)
    p.fillStyle=etch
    p.fillRect(-.095,-27.58,.19,i%3?.83:1.71)
  }
  p.font='bold 3.24px serif'
  for(const hour of ['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']) {
    p.fillText(hour,0,-24.13)
    p.lineWidth=.083
    p.strokeText(hour,0,-24.13)
    p.rotate(tau/24)
    mark(p,0,-24.05,1.17,etch)
    p.rotate(tau/24)
  }
  p.save()
  p.beginPath()
  p.arc(0,0,22.1,0,tau)
  p.clip()
  for(let i=1;i<=8;i++) circle(p,0,-24,6*i,'#800083',.155)
  for(let i=-4;i<=4;i++) {
    p.strokeStyle='#800083'
    p.lineWidth=.155
    p.beginPath()
    p.moveTo(0,-24)
    p.quadraticCurveTo(i*8,0,i*6,26)
    p.stroke()
  }
  const rng=random(84)
  for(let i=0;i<166;i++) {
    const x=rng()*44-22, y=rng()*44-22
    if(i%7) circle(p,x,y,.09+.19*rng(),gilt)
    else mark(p,x,y,1.42,gilt)
  }
  p.restore()
  const image=new CanvasTexture(p.canvas)
  image.anisotropy=4
  return image
}

function metal(compact:boolean) {
  return new ShaderMaterial({
    uniforms:{ engraving:{value:engraving(compact)} },
    side:DoubleSide,
    vertexShader:`
      varying vec3 N, local, world;
      void main(){
        local=position;
        world=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader:`
      varying vec3 N, local, world;
      uniform sampler2D engraving;
      void main() {
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        vec3 eye=normalize(cameraPosition-world), ray=reflect(-eye,n);
        float d=length(local.xy);
        vec3 seed=fract(floor(local*13.72)*vec3(.1031,.103,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        float grain=fract((seed.x+seed.y)*seed.z)-.5;
        float sun=max(0.,dot(n,normalize(vec3(-.52,.46,.74))));
        float phase=ray.x+ray.y*.29+.028*local.x-.014*local.y;
        float glow=1.-smoothstep(.01,.49,abs(phase-.55));
        float window=1.-smoothstep(.03,.18,abs(phase+.58));
        float rim=1.-smoothstep(.02,.22,abs(ray.z+.14));
        float shine=pow(max(0.,dot(ray,normalize(vec3(-.52,.46,.74)))),17.);
        float line=.5+.5*cos(6.*phase+.9);
        float room=.11+.27*sun+.48*smoothstep(-.17,.42,ray.z)+.17*rim;
        vec3 brass=mix(vec3(.153,.046,.01),vec3(.97,.536,.155),room);
        brass*=.58+.38*line+.5*glow+.19*grain;
        brass+=vec3(1.,.79,.46)*(.49*window+.39*glow+1.13*shine+.22*rim);
        // Coin-edge cutting on the vertical wall of the case.
        if(d>29.7 && abs(local.z-2.45)<.98)
          brass*=.72+.28*cos(105.*atan(local.y,local.x));
        if(abs(local.z-4.48)<.002 && d<28.06) {
          vec3 plate=texture2D(engraving,local.xy/56.+.5).rgb;
          vec3 sky=vec3(.009,.019,.07)*(.79+line+.39*grain)+vec3(.017,.04,.096)*glow;
          float edge=1.-.63*exp(-abs(22.26-d)*1.5)-.58*exp(-abs(28.1-d)*2.);
          float shadow=abs(length(local.xy-vec2(1.27,3.54))-16.65);
          float ambient=1.-.67*exp(-shadow*1.16);
          brass=(brass*plate.r*.85+sky*plate.b)*edge*ambient;
        }
        if(local.z>9.15 && d<2.95) {
          brass=vec3(.016,.057,.134)+vec3(.073,.35,.55)*pow(1.-abs(dot(n,eye)),2.)
               +.11*brass+vec3(1.,.95,.9)*pow(shine,2.5);
        }
        brass*=.63+.37*smoothstep(.2,3.9,local.z);
        gl_FragColor=vec4(brass,1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Hammered facets are separate triangles so each point catches a different
// reflection as the viewer moves. Also used on the small end of the fob.
function compassRose(points:number,r:number,z:number) {
  const vertices:number[]=[]
  const at=(a:number,l:number,h:number)=>[l*cos(a),l*sin(a),h]
  for(let i=0;i<points;i++) {
    const a=tau*i/points, step=tau/points
    const tip=at(a,r*(i%2?.61:1),z)
    const hub=[0,0,z+r*.167]
    for(let s of [-1,1]) {
      const valley=at(a+s*step*.5,r*.236,z)
      vertices.push(...hub,...tip,...valley, ...tip,0,0,z-.69,...valley)
    }
  }
  const shape=new BufferGeometry()
  shape.setAttribute('position',new Float32BufferAttribute(vertices,3))
  shape.computeVertexNormals()
  return shape
}

// A pocket astrolabe: turned case, engraved tympan, openwork rete and
// a pivoted star. The fob follows the dial between the two compositions.
function astrolabe(compact:boolean) {
  const group=new Group(), gold=metal(compact)
  const dial=new Group()
  const pieces:BufferGeometry[]=[]
  const contact=new Path2D(), raised=new Path2D()
  const sides=compact?6:9, sectors=compact?72:120
  const ring=(x:number,y:number,z:number,r:number,w:number)=>
    pieces.push(new TorusGeometry(r,w,sides,r>10?sectors:28).translate(x,y,z))
  const stud=(x:number,y:number,z:number,r:number)=>
    pieces.push(new SphereGeometry(r,14,9).translate(x,y,z))
  function turn(points:number[][]) {
    pieces.push(new LatheGeometry(points.map(([r,z])=>new Vector2(r,z)),sectors).rotateX(Math.PI/2))
  }
  turn([[.01,.08],[27.8,.08],[28.8,.26],[29.9,.8],[30,1.2],[29.8,1.47],[29.82,3.55],
    [30.1,3.79],[30.15,4.36],[29.91,4.89],[29.41,5.36],[28.9,5.58],[28.35,5.47],
    [28,5.12],[27.85,4.47]])
  pieces.push(new CircleGeometry(28,sectors).translate(0,0,4.48))
  ring(0,0,4.96,22.26,.56)
  ring(0,0,5.18,27.93,.27)
  ring(0,0,5.65,21.31,.51)
  ring(0,4.21,6.35,16.65,.87)
  ring(0,4.21,6.19,14.83,.26)
  // Finials on the ecliptic. Fine bridges suspend the inner wheel.
  for(let i=0;i<12;i++) {
    const a=i*tau/12
    stud(16.65*cos(a),4.21+16.65*sin(a),6.58,i%3?.63:1.19)
    if(i%3) continue
    for(const s of [1,-1]) {
      const path=[[0,2],[s*3.2,7],[s*2.1,11],[s*3.8,16],[0,21.21]]
      const curve=path.map(([x,y])=>new Vector3(x*cos(a)-y*sin(a),y*cos(a)+x*sin(a),5.67))
      pieces.push(new TubeGeometry(new CatmullRomCurve3(curve),20,.38,sides))
    }
  }
  ring(0,0,7,6.41,.54)
  const heart=compassRose(8,17.6,7.17)
  dial.add(new Mesh(heart.rotateZ(.48),gold))
  ring(0,0,9.62,3.12,.63)
  stud(0,0,9.12,2.87)
  for(const s of [1,-1]){
    ring(s*2.36,30.5,2.81,2.27,.73)
    stud(s*4.74,29.67,2.81,1.21)
  }
  ring(0,36.51,2.36,4.68,.97)
  stud(0,31.75,2.73,1.96)
  dial.add(new Mesh(mergeGeometries(pieces),gold))
  dial.rotation.z=1.136
  group.add(dial)
  for(const [path,r] of [[contact,29.4],[raised,30.12]] as const){
    path.moveTo(r,0)
    path.arc(0,0,r,0,tau)
  }
  raised.moveTo(-27.5,15.3)
  raised.arc(-33.12,15.3,5.62,0,tau)
  const links:BufferGeometry[]=[]
  const curve=new CatmullRomCurve3([[-37.52,17.45,2.57],[-44,20,1.45],[-53,20,1.07],
    [-60,15,1.09],[-61,6,1.2],[-57,-2,1.12],[-48,-5,1.12],[-42,-10,1.12],
    [-42,-16,1.15],[-48,-18,1.1],[-55,-14,1.11],[-61,-6,1.08]].map(([x,y,z])=>new Vector3(x,y,z)))
  const count=Math.round(curve.getLength()/2.27)
  for(let i=0;i<=count;i++){
    const p=curve.getPointAt(i/count), tangent=curve.getTangentAt(i/count)
    const angle=Math.atan2(tangent.y,tangent.x)
    links.push(new TorusGeometry(1.03,.311,sides,14).scale(1.58,1,1)
      .rotateX(i%2?.68:-.75).rotateZ(angle).translate(p.x,p.y,p.z))
    contact.moveTo(p.x+1,p.y)
    contact.arc(p.x,p.y,1,0,tau)
  }
  links.push(new TorusGeometry(1.58,.45,sides,20).translate(-62.5,-4.31,1.13),
    new SphereGeometry(1.08,12,8).translate(-63.96,-3.68,1.21))
  group.add(new Mesh(mergeGeometries(links),gold))
  const drop=compassRose(8,7.36,1.04).rotateZ(-.41).translate(-68.22,-1.65,0)
  group.add(new Mesh(drop,gold))
  contact.moveTo(-65,-1.65)
  contact.arc(-68.22,-1.65,3.22,0,tau)
  return {group, contact, raised}
}

export function winterTable(compact:boolean) {
  const instrument=astrolabe(compact), chart=atlas(compact)
  function arrange(wide:boolean, compactPortrait=false) {
    const shadows=[new Path2D(),new Path2D(),new Path2D()]
    const dial=instrument.group
    // Keep the star at the end of the chain in frame. Beside a letter
    // the chain hangs down instead of pointing past the left edge.
    if (wide) dial.position.set(-132,-50,0)
    else if (compactPortrait) dial.position.set(-67,-125,0)
    else dial.position.set(-30,130,0)
    dial.scale.setScalar(wide ? .95 : compactPortrait ? .61 : .9)
    dial.rotation.z=wide ? 0 : compactPortrait ? 1.48 : Math.PI
    dial.updateMatrix()
    const place=new DOMMatrix(dial.matrix.elements)
    shadows[0].addPath(instrument.contact,place)
    shadows[1].addPath(instrument.raised,place)
    // Slide the left corner under the letter, below its 0.08 mm shadow plate.
    // The opening prompt stays on plain cloth even on a tall phone.
    chart.position.set(wide ? -161 : compactPortrait ? 113 : 105,wide ? 126 : -159,.047)
    chart.rotation.z=wide?-.187:.31
    chart.updateMatrix()
    const page=new Path2D()
    page.rect(-57,-48,114,96)
    shadows[0].addPath(page,new DOMMatrix(chart.matrix.elements))
    return shadows
  }
  return {meshes:[chart,instrument.group],arrange}
}
