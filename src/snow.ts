import {
  BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, Group,
  Mesh, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { noise, random, smooth } from './noise.ts'
import { hallmark } from './signet.ts'

// A blue herringbone runner in the light of a tall window. The diagonal ribs
// reverse direction every few ends of the warp; filter them out in the distance.
export const winterSurface = `
  vec2 slub = texture2D(fabric,p/47.).rg-.5;
  vec2 yarn = p + .45*sin(p.yx*.044) + .16*thread;
  float rib = abs(fract(yarn.x/10.)-.5)*10.;
  float twill = yarn.y + .67*rib;
  float grain = .061*cos(5.39*twill)*(1.-smoothstep(.24,.69,fwidth(twill)));
  float weave = grain + .5*slub.x + .13*slub.y + .48*speckle;
  float nap = .027*sin(.62832*yarn.x) + .015*cos(.7*rib);
  vec2 pane = mat2(.84,-.54,.54,.84)*xy;
  float sun = (1.-smoothstep(28.,79.,abs(pane.x+87.)))
            + (1.-smoothstep(36.,87.,abs(pane.x-56.)));
  sun *= 1.-.81*(1.-smoothstep(2.,29.,abs(pane.y-69.)));
  vec3 sky = vec3(.235,.37,.51)*(.49+.49*window+weave+nap+1.26*fold);
  vec3 base = sky + vec3(.29,.3,.288)*sun*(.48+.52*window+weave);
  // Small, scattered stars woven with pearl cotton.
  vec2 repeatCell = yarn/vec2(49.,40.);
  repeatCell.x += .5*mod(floor(repeatCell.y),2.);
  vec2 ray = abs((fract(repeatCell)-.5)*vec2(49.,40.));
  float tuft = min(max(ray.x,ray.y*7.5),max(ray.y,ray.x*7.5));
  float crossStitch = min(tuft, max(.92*(ray.x+ray.y),6.*abs(ray.x-ray.y)));
  float aa = clamp(fwidth(crossStitch)*.54,.2,1.6);
  base += vec3(.24,.21,.18)*(1.-smoothstep(2.3-aa,2.3+aa,crossStitch));`

const tau = Math.PI*2
const zAxis = new Vector3(0,0,1)

// Each still life has a local contact print that follows it between layouts.
function setting() {
  const group = new Group()
  const paths = [new Path2D(),new Path2D(),new Path2D()]
  function shade(outline: Vector3[], z: number) {
    const path = paths[z<4?0:z<10?1:2]
    let area = 0
    for (let i=0; i<outline.length; i++) {
      const p = outline[i], q = outline[(i+1)%outline.length]
      area += p.x*q.y - p.y*q.x
    }
    if (area<0) outline.reverse()
    path.moveTo(outline[0].x,outline[0].y)
    for (let i=1; i<outline.length; i++) path.lineTo(outline[i].x,outline[i].y)
    path.closePath()
  }
  function stroke(a: Vector3, b: Vector3, radius: number) {
    const n = new Vector3(a.y-b.y,b.x-a.x,0).normalize().multiplyScalar(radius)
    shade([a.clone().add(n),b.clone().add(n),b.clone().sub(n),a.clone().sub(n)],(a.z+b.z)/2)
  }
  function spot(p: Vector3, r: number) {
    const path = paths[p.z<4?0:p.z<10?1:2]
    path.moveTo(p.x+r,p.y)
    path.arc(p.x,p.y,r,0,tau)
    path.closePath()
  }
  function place(shadows: Path2D[], x: number, y: number, angle: number, scale: number) {
    group.position.set(x,y,0)
    group.rotation.z = angle
    group.scale.setScalar(scale)
    group.updateMatrix()
    const transform = new DOMMatrix(group.matrix.elements)
    paths.forEach((path,i)=>shadows[i].addPath(path,transform))
  }
  return { group, shade, stroke, spot, place }
}
type Setting = ReturnType<typeof setting>

// Openwork sterling silver. A wire outline, cup and jump ring are real round
// sections; the colour in the cuts of the stones comes from the blue runner.
function pendant({group,stroke,spot}: Setting, compact: boolean) {
  const metal: BufferGeometry[] = [], glass: number[] = []
  const sides = compact ? 7 : 10
  const wire = (path: Vector3[], r: number, count: number, closed=false) => {
    const curve = new CatmullRomCurve3(path,closed)
    metal.push(new TubeGeometry(curve,count,r,sides,closed))
    const points = curve.getPoints(count)
    for (let i=1; i<points.length; i++) stroke(points[i-1],points[i],r)
  }
  function bead(p: Vector3, radius: number) {
    metal.push(new SphereGeometry(radius,sides+2,sides).translate(p.x,p.y,p.z))
    spot(p,radius)
  }
  // A table, two staggered rows of facets and a pointed pavilion.
  function jewel(p: Vector3, w: number, h: number, turn: number, sides: number, depth: number) {
    const point = (i: number, radius: number, rise: number) => new Vector3(
      w*radius*Math.cos(tau*i/sides),h*radius*Math.sin(tau*i/sides),rise*depth,
    ).applyAxisAngle(zAxis,turn).add(p)
    for (let i=0; i<sides; i++) {
      const a = point(i,.52,.96), b = point(i+1,.52,.96)
      const c = point(i-.5,.88,.54), d = point(i+.5,.88,.54)
      const e = point(i,1,0), f = point(i+1,1,0)
      for (const q of [point(0,0,1),a,b, a,c,d, a,d,b, c,e,d, d,e,f, e,point(0,0,-.61),f])
        glass.push(q.x,q.y,q.z)
    }
    spot(p,Math.min(w,h))
  }
  for (let i=0; i<6; i++) {
    const a = tau*i/6
    const q = (x: number, y: number, z=1.64) => new Vector3(x,y,z).applyAxisAngle(zAxis,a)
    const point = (r: number, ang: number) => q(r*Math.sin(ang),r*Math.cos(ang))
    // Each spoke is a pierced silver leaf with two pairs of branches.
    for (const s of [-1,1]) {
      wire([q(0,4),q(s*2.45,8),q(s*2.58,10),q(s*1.65,12.6),q(0,15.4)],.62,12)
      for (const [start,x,y,r] of [[14,7,19.6,1.42],[19,4.6,22.9,1]]) {
        const tip = q(s*x,y)
        wire([q(0,start),q(s*x*.57,y-2.6),tip],r*.58,6)
        bead(tip,r)
      }
    }
    wire([q(0,14.8),q(0,19),q(0,22.8)],1.03,4)
    wire([q(0,22),q(2.05,25.6),q(0,28.3),q(-2.05,25.6)],.54,14,true)
    jewel(q(0,25.34),1.94,3.01,a,4,1.74)
    jewel(q(0,9.3),1.85,4.63,a,8,1.95)
    const bridge = point(13.29,tau/12)
    wire([q(2.6,9.7),bridge,point(10.04,tau/6-.26)],.54,7)
    bead(bridge,1.25)
    bead(q(0,15.42,2.02),1.49)
    bead(point(4.96,tau/12),.93)
  }
  metal.push(new TorusGeometry(4.58,.77,sides,36).translate(0,0,1.65))
  jewel(new Vector3(0,0,1.985),4.4,4.4,.26,12,3.25)
  wire(Array.from({length:10},(_,i)=>new Vector3(2.35*Math.cos(tau*i/10),
    30.63+2.35*Math.sin(tau*i/10),2.26+.75*Math.sin(tau*i/10))),.55,24,true)
  const cuts = new BufferGeometry()
  cuts.setAttribute('position',new Float32BufferAttribute(glass,3))
  cuts.computeVertexNormals()
  const vertexShader = `
    varying vec3 pos,N;
    varying vec2 local;
    void main(){
      local=position.xy;
      pos=(modelMatrix*vec4(position,1.)).xyz;
      N=mat3(modelMatrix)*normal;
      gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
    }`
  const mark=hallmark()
  for (const [crystal,shape] of [mergeGeometries(metal),cuts].entries()) {
    group.add(new Mesh(shape,new ShaderMaterial({
      vertexShader, transparent:!!crystal, depthWrite:!crystal,
      defines:{ CRYSTAL:crystal }, uniforms:{mark:{value:mark}},
      fragmentShader:`
        varying vec3 pos,N;
        varying vec2 local;
        uniform sampler2D mark;
        void main(){
          vec3 n=normalize(N), eye=normalize(cameraPosition-pos);
          vec3 r=reflect(-eye,n);
          float fresnel=pow(1.-clamp(dot(n,eye),0.,1.),3.);
          float key=dot(r,normalize(vec3(-.58,.54,.65)));
          float streak=abs(r.z+.15*r.y);
          float window=1.-smoothstep(.26,.47,abs(r.x+.49));
          window*=smoothstep(-.04,.07,r.z)*(1.-smoothstep(.5,.8,abs(r.y-.23)));
          float glint=pow(max(0.,key),51.)*2.2 + pow(max(0.,r.x),25.);
          vec3 plane=mix(vec3(.04,.08,.14),vec3(.81,.88,.975),smoothstep(.04,.34,streak));
          plane*=.29+.71*smoothstep(-.12,.54,r.z);
          plane*=1.-.63*smoothstep(.17,.35,r.x+r.y*.31)*(1.-smoothstep(.39,.5,r.x+r.y*.31));
          plane+=vec3(1.,.97,.88)*(.93*window+glint);
          #if CRYSTAL
            float blue=.5+.5*sin(7.1*r.y-5.3*r.x);
            vec3 cut=mix(vec3(.022,.135,.255),vec3(.63,.915,1.),blue);
            vec3 ice=mix(cut,plane,.18+.5*fresnel)+.37*window+glint;
            if(length(local)<4.) {
              float etch=texture2D(mark,local/7.9+.5).a;
              ice=mix(ice*.56,vec3(.98,.98,.92),etch);
            }
            gl_FragColor=vec4(ice,.94+.06*fresnel);
          #else
            gl_FragColor=vec4(plane*(.65+.35*smoothstep(-.67,.38,n.z)),1.);
          #endif
          #include <colorspace_fragment>
        }`,
    })))
  }
}

// Pearl satin. The second spline carries the two selvedges through the
// return of each loop, including where the centreline is nearly vertical.
function bow({group,shade}: Setting, compact: boolean) {
  const points: number[] = [], uv: number[] = [], faces: number[] = []
  const cols = compact ? 10 : 16
  function strip(controls: number[][], tail=false) {
    const rows = (controls.length-1)*(compact ? 7 : 11)
    const path = new CatmullRomCurve3(controls.map(([x,y,z])=>new Vector3(x,y,z)),false,'catmullrom')
    const edge = new CatmullRomCurve3(controls.map(c=>new Vector3(c[3],c[4],c[5])),false,'catmullrom')
    const length = path.getLength()
    let prev: Vector3[] = []
    let mm = 0, last = path.getPoint(0)
    for (let i=0; i<=rows; i++) {
      const t = i/rows, center = path.getPoint(t), tangent = path.getTangent(t)
      const across = edge.getPoint(t)
      const normal = tangent.clone().cross(across).normalize()
      mm += center.distanceTo(last)
      last = center
      const row: Vector3[] = []
      for (let j=0; j<=cols; j++) {
        const v = j*2/cols-1
        const curve = (.54+.19*Math.sin(v+mm*.36))*(1-v*v)
        const press = .48*Math.sin(6.4*v+.17*mm)*Math.exp(-Math.abs(center.x)*.13)
        const cut = tail ? (Math.abs(v)-1)*3.85*smooth((mm+9-length)/9) : 0
        const p = center.clone().addScaledVector(across,v).addScaledVector(normal,curve*normal.z+press)
          .addScaledVector(tangent,cut)
        p.z = Math.max(.2,p.z)
        row.push(p)
        const k = points.length/3, b = k-cols-1
        points.push(p.x,p.y,p.z)
        uv.push(mm+cut,v)
        if (i && j) faces.push(b-1,k-1,b,b,k-1,k)
      }
      if (i) for (const j of [0,cols/2]) {
        const k=j+cols/2
        shade([prev[j],row[j],row[k],prev[k]],(prev[j].z+row[k].z)*.5)
      }
      prev=row
    }
  }
  strip([
    [0,34,1.37,-1.6,1.4,.2],[-9,29,.87,-2.2,3,.12],[-21,23,.83,-2.7,3.49,.07],
    [-30,14,3.62,-3.2,2,2.53],[-36,4,6.3,-.8,0,4.6],[-36,-4,4.32,3.16,-.8,3.27],
    [-33,-10,1.33,4.1,-1.4,.4],[-32,-16,1.01,4.3,.09,-.7],[-35,-22,2.8,3.4,2.5,-1.7],
  ],true)
  strip([
    [0,34,1.36,1.5,1.5,-.1],[8,29,.82,2.14,2.8,.04],[15,24,1,2.4,3.42,.34],
    [24,21,4.65,.92,3,2.83],[32,21.5,2.7,-.8,4.2,1.6],[38,21,1,-.4,4.4,-.48],
    [44,17,2,2.18,3.7,-.86],
  ],true)
  for (const s of [-1,1]) {
    strip([
      [0,34,2.6,0,1.84,.23],[s*9,34,3.28,-s*.73,3.5,.51],[s*17,34+s*1.8,3.01,-s*1.1,4.32,1.42],
      [s*21,35+s*2,5.96,-s*1.2,4.23,1.35],[s*18,36+s*2,10.55,-s*.82,4.16,.75],
      [s*11,36+s*2,10.74,-s*.8,3.83,.39],[s*6,35+s,8.2,-s*.81,2.88,-.36],[0,34,5.9,0,2.24,.49],
    ])
  }
  strip([
    [-.32,34,.66,3,0,0],[-.26,30,2.31,3.34,.06,-.32],[-.12,29.95,6.78,3.24,.37,.53],
    [0,32,8.53,3.12,.31,.24],[0,37,8.43,3.4,.2,-.11],[.01,38,6.17,3.6,.07,-.47],
    [0,37.96,1.54,3.43,.04,0],[-.32,34,.66,3,0,0],
  ])
  const silk = new BufferGeometry()
  silk.setAttribute('position',new Float32BufferAttribute(points,3))
  silk.setAttribute('uv',new Float32BufferAttribute(uv,2))
  silk.setIndex(faces)
  silk.computeVertexNormals()
  group.add(new Mesh(silk,new ShaderMaterial({
    side:DoubleSide,
    vertexShader:`
      varying vec3 pos,N;
      varying vec2 satin;
      varying float shade;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        satin=uv;
        vec2 d=(position.xy-vec2(0.,35.))/vec2(19.,6.);
        shade=1.-.64*exp(-dot(d,d))*(1.-smoothstep(1.,8.,position.z));
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      varying vec3 pos,N;
      varying vec2 satin;
      varying float shade;
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.), eye=normalize(cameraPosition-pos);
        vec3 l=normalize(vec3(-.65,.45,.62));
        float key=max(0.,dot(n,l));
        float gloss=pow(max(0.,dot(n,normalize(eye+l))),14.);
        float rim=pow(1.-clamp(dot(eye,n),0.,1.),3.);
        float s=abs(satin.y), aa=clamp(fwidth(s)*.51,.003,.12);
        float piping=1.-smoothstep(.032-aa,.032+aa,abs(s-.864));
        float edge=smoothstep(.94-aa,.94+aa,s);
        float knot=sin(satin.x*6.1)*.06;
        float hem=(1.-smoothstep(.024-aa,.024+aa,abs(s-.73)))*smoothstep(-.4,.15,cos(satin.x*4.9));
        float grain=fract(sin(dot(floor(satin*vec2(11.,67.)),vec2(.1365,7.561)))*451.84)-.5;
        vec3 pearl=vec3(.19,.236,.305)+vec3(.658,.63,.54)*key+.34*gloss+.086*rim+.07*grain;
        vec3 thread=vec3(.18,.32,.48)*(.27+.73*key+gloss+knot);
        vec3 band=mix(mix(pearl,thread,max(piping,.68*hem)),vec3(.93,.76,.46)*(.37+.69*key+.5*gloss),edge);
        gl_FragColor=vec4(band*shade,1.);
        #include <colorspace_fragment>
      }`,
  })))
}

// Two fallen cones and a sprig of snowberries. All the fine pieces share one
// draw call. The pigment deepens as a scale disappears under its neighbours.
function winterSprig({group,stroke,spot,shade}: Setting, compact: boolean) {
  const rng = random(11282)
  const positions: number[] = [], colour: number[] = [], faces: number[] = []
  function vertex(p: Vector3, r: number, g: number, b: number) {
    positions.push(p.x,p.y,p.z)
    colour.push(r,g,b)
    return positions.length/3-1
  }
  const sphere = new SphereGeometry(1,compact ? 18 : 26,compact ? 12 : 18)
  const sample = sphere.getAttribute('position')
  function sphereFaces(first: number) {
    for (const k of sphere.index!.array) faces.push(first+k)
  }
  function cone(x: number, y: number, angle: number, size: number) {
    const axis = new Vector3(Math.cos(angle),Math.sin(angle),-.15).normalize()
    const side = new Vector3(-axis.y,axis.x,0).normalize()
    const up = axis.clone().cross(side)
    const base = positions.length
    // A dark heart is visible between the open scales at grazing angles.
    for (let i=0; i<sample.count; i++) {
      const q = new Vector3().fromBufferAttribute(sample,i)
      const p = axis.clone().multiplyScalar(q.x*17).addScaledVector(side,q.y*10).addScaledVector(up,q.z*10)
      vertex(p,.028,.012,.007)
    }
    sphereFaces(base/3)
    const rings = compact ? 10 : 16
    const count = 69
    const start = rng()*tau
    // Golden-angle spirals on a tapered ellipsoid. Each scale grows from
    // the heart, flares, then closes again at a little off-centre point.
    for (let i=0; i<count; i++) {
      const w = 2*(i+.5)/count-1
      const a = i*2.399963 + start + rng()*.09
      const r = Math.sqrt(1-w*w)
      const radial = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up,Math.sin(a))
      const center = axis.clone().multiplyScalar(20.5*w).addScaledVector(radial,13.82*r*(1-.22*w))
      const n = radial.clone().multiplyScalar(r).addScaledVector(axis,w)
      const t = axis.clone().multiplyScalar(r).addScaledVector(radial,-w)
      const b = axis.clone().cross(radial)
      const spread = (.91+.16*rng())*(1-.16*w)
      const twist = (rng()-.5)*1.55
      const ochre = .75+.53*rng()
      const frost = .73*n.z + .67*rng() - .49
      const baseIndex = positions.length/3
      const sections = [
        [-4.1,-8.8,.06,.04],[-4.46,-4.1,2.35,.41],[-3.2,-1.28,3.17,.85],
        [-.62,-.07,4.15,1.04],[1.18,.72,4.42,.99],[2.55,1.56,3.87,.79],
        [3.66,1.88,2.47,.51],[4.31,1.92,.85,.39],[4.54,1.83,.01,.01],
      ]
      for (const [j,[d,h,width,thick]] of sections.entries()) {
        for (let k=0; k<rings; k++) {
          const u = Math.sin(tau*k/rings), v = Math.cos(tau*k/rings)
          const grain = noise(7*u, .21*d+2*a)
          const ridge = .56*Math.exp(-Math.abs(u)*7)+grain*.21
          const p = center.clone().addScaledVector(t,d+grain*.15)
            .addScaledVector(n,h+v*(thick+ridge)+twist*u)
            .addScaledVector(b,(u*width+twist*.19*d)*spread)
          const flurry = noise(p.x*.75+p.z*.63,p.y*.91)
          const white = smooth((frost+(d-3.5)*.28+flurry*.49+.13*v)*5.8)
          const bark = (.14+.98*smooth((h+v+.85)/3.2))*ochre*(1+.4*grain+.16*flurry)
          const wood = bark*(1-white), snow = white*(1+.135*flurry)
          vertex(p,.376*wood+.945*snow,.155*wood+.972*snow,.062*wood+.996*snow)
          if (j) {
            const m = baseIndex+j*rings+k, next = baseIndex+j*rings+(k+1)%rings
            faces.push(m-rings,next-rings,m, m,next-rings,next)
          }
        }
      }
    }
    let floor = Infinity
    for (let i=base+2; i<positions.length; i+=3) floor=Math.min(floor,positions[i])
    for (let i=base; i<positions.length; i+=3) {
      positions[i]=x+positions[i]*size
      positions[i+1]=y+positions[i+1]*size
      positions[i+2]=(positions[i+2]-floor)*size
    }
    for (const [scale,z] of [[.68,1.1],[.89,5],[1,13]]) shade(
      Array.from({length:30},(_,i)=>{
        const c = Math.cos(tau*i/30), s = Math.sin(tau*i/30)
        return new Vector3(x,y,z).addScaledVector(axis,22.5*size*scale*c)
          .addScaledVector(side,15.5*size*scale*s*(1-.16*c))
      }),z)
  }
  cone(0,0,-.39,1.04)
  cone(-42,1.2,-2.1,.76)
  function stem(from: Vector3, to: Vector3, root: number, end: number) {
    const t = to.clone().sub(from).normalize()
    const u = t.clone().cross(zAxis).normalize(), v = t.clone().cross(u)
    const count = 7
    const start = positions.length/3
    for (let i=0; i<count; i++) {
      const a = tau*i/count
      const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(v,Math.sin(a))
      vertex(from.clone().addScaledVector(n,root),.159,.075,.032)
      vertex(to.clone().addScaledVector(n,end),.25,.154,.075)
      const k = start+i*2, j=start+(i+1)%count*2
      faces.push(k,j,k+1, j,j+1,k+1)
    }
    stroke(from,to,(root+end)*.5)
    return (t=1)=>from.clone().lerp(to,t)
  }
  function leaf(a: Vector3, x: number, y: number, z: number, w: number) {
    const tip = new Vector3(x,y,z)
    const axis = tip.clone().sub(a).normalize()
    const side = new Vector3(-axis.y,axis.x,0).normalize().applyAxisAngle(axis,(rng()-.5)*1.14)
    const rows = compact ? 13 : 19, cols=12
    const outline: Vector3[] = []
    const dye = .74+.48*rng(), bend = (rng()-.5)*w
    for (let i=0; i<=rows; i++) {
      const t=i/rows
      const curve=Math.sin(t*Math.PI)
      const center=a.clone().lerp(tip,t).addScaledVector(side,bend*curve)
      center.z+=curve*w*.53
      const width = w*curve**.68*(.71+.63*t)
      for (let j=0; j<=cols; j++) {
        const s=j*2/cols-1
        const p=center.clone().addScaledVector(side,s*width*(1+.026*noise(t*8,s)))
        p.z=Math.max(.45,p.z+width*(.37*Math.abs(s)-.22*s*s+.086*Math.sin(5*t+s)))
        const margin = Math.abs(s)===1 ? .24 : 0
        const vein = s===0 ? .205 : .031*Math.cos(34*t-6*Math.abs(s))
        const bloom = margin+vein+.05*noise(p.x*.87,p.y*.76)+.093*t
        const l = dye*(.63+.37*t)*(s<0 ? .87 : 1.03)
        const k=vertex(p,(.045+bloom)*l,(.183+bloom)*l,(.151+bloom)*l)
        if (!j) outline.push(p)
        if (j===cols) outline.unshift(p)
        if (i && j) faces.push(k-cols-2,k-1,k-cols-1, k-cols-1,k-1,k)
      }
    }
    shade(outline,(a.z+z)*.5)
  }
  function berry(a: Vector3, x: number, y: number, z: number, size: number) {
    const center = new Vector3(x,y,z)
    stem(a,center,.62,.4)
    const crown = new Vector3(rng()-.43,rng()-.52,.67).normalize()
    const first = positions.length/3
    for (let i=0; i<sample.count; i++) {
      const n = new Vector3().fromBufferAttribute(sample,i)
      const p = center.clone().addScaledVector(n,size)
      const hue = noise(p.x*1.3,p.y+p.z)*.06
      const scar = smooth((n.dot(crown)-.975+hue*.15)*67)
      const l = (1+hue)*(.59+.41*n.z)
      vertex(p,.99*l*(1-.72*scar),.93*l*(1-.86*scar),.816*l*(1-.94*scar))
    }
    sphereFaces(first)
    spot(center,size)
  }
  const fork = stem(new Vector3(-78,15,2),new Vector3(-28,23,3.4),1.55,1.3)
  const back = stem(fork(),new Vector3(4,26,5.1),1.31,1.15)
  const branch = stem(back(),new Vector3(39,20,6.5),1.16,1)
  const end = stem(branch(),new Vector3(89,15,3),1,.64)
  const top = stem(branch(.48),new Vector3(53,39,4),.89,.54)
  const low = stem(branch(.79),new Vector3(44,4,4),.89,.42)
  const start = stem(fork(.31),new Vector3(-73,-5,7),.74,.51)
  stem(fork(.76),new Vector3(-36,12,11),1.14,.95)
  stem(fork(),new Vector3(-15,6,15),1.28,1.09)
  leaf(start(.55),-79,-13,3,6)
  leaf(start(),-63,-19,2,7)
  leaf(fork(.51),-69,30,2,6)
  leaf(fork(.73),-52,39,3,7)
  leaf(fork(),-18,45,2,8)
  leaf(back(.48),4,43,3,7)
  leaf(back(),34,31,4,8)
  leaf(top(.76),63,52,2,7)
  leaf(top(),82,32,4,6)
  leaf(low(.33),26,-4,4,6.2)
  leaf(low(.63),49,-13,2,7.5)
  leaf(low(),63,7.4,3,5.1)
  leaf(end(.42),84,5,2,5.9)
  leaf(end(.61),95,28,3,5.1)
  leaf(end(.86),107,9,5,5.6)
  leaf(end(),114,19,3,4.7)
  const fruit = stem(fork(.87),new Vector3(-23,16,11),.84,.45)
  berry(fruit(),-27,10,12.5,4.55)
  berry(fruit(),-20,15,14,4.77)
  berry(fruit(),-31,19,13.3,4.2)
  berry(low(.54),39,12,11,4.26)
  berry(low(.54),45,7,11.4,4.66)
  berry(low(.54),49,14,10,3.96)
  berry(end(.41),67,16,7,3.28)
  berry(end(.41),62,21,8,3.36)
  sphere.dispose()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colour,3))
  geometry.setIndex(faces)
  geometry.computeVertexNormals()
  group.add(new Mesh(geometry,new ShaderMaterial({
    side:DoubleSide,vertexColors:true,
    vertexShader:`
      varying vec3 pos,N,pigment;
      void main(){
        pos=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        pigment=color*(.27+.73*smoothstep(.5,12.,position.z));
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      varying vec3 pos,N,pigment;
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
        vec3 key=normalize(vec3(-.65,.48,.61));
        vec3 h=normalize(key+normalize(cameraPosition-pos));
        float sun=max(dot(key,n),0.);
        vec3 f=fract(floor(pos*7.5)*.1031);
        f+=dot(f,f.yzx+33.33);
        float grain=(fract((f.x+f.y)*f.z)-.5)*.139;
        float sheen=pow(max(dot(n,h),0.),26.);
        vec3 light=vec3(.267,.292,.33)+vec3(.94,.887,.824)*(sun+grain);
        gl_FragColor=vec4(pigment*light+.083*sheen,1.);
        #include <colorspace_fragment>
      }`,
  })))
}

export function winterTable(compact: boolean) {
  const ornament = setting(), sprig = setting()
  pendant(ornament,compact)
  bow(ornament,compact)
  winterSprig(sprig,compact)
  function arrange(wide: boolean) {
    const shadows = [new Path2D(),new Path2D(),new Path2D()]
    if (wide) {
      ornament.place(shadows,-138,-65,.15,.96)
      sprig.place(shadows,-143,89,0,1)
    } else {
      ornament.place(shadows,-39,-193,1.89,.83)
      sprig.place(shadows,-31,119,.01,.96)
    }
    return shadows
  }
  return { meshes:[ornament.group,sprig.group],arrange }
}
