import {
  BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, IcosahedronGeometry,
  CylinderGeometry, Group, Mesh, MeshBasicMaterial, ShaderMaterial, SphereGeometry,
  TorusGeometry, TubeGeometry, Vector3,
} from 'three'
import { noise, random, smooth } from './noise.ts'
import { hallmark } from './signet.ts'

type Shadow = (outline: Vector3[], height: number) => void

export const winterSurface = `
  vec2 flax = texture2D(fabric, p / 36.).rg - .5;
  float weave = .32*flax.x + .14*flax.y + .36*speckle;
  // Dyed warp and weft threads, not a flat screen-space grid.
  vec2 yarn = p + .43*sin(.057*p.yx) + .21*thread + vec2(11.,-15.);
  vec2 aa = max(vec2(.035), fwidth(yarn)*.54);
  vec2 t = abs(fract(yarn/54.)-.5)*54.;
  vec2 wine = 1.-smoothstep(2.35-aa,2.35+aa,t);
  vec2 stitch = 1.-smoothstep(.28-aa,.28+aa,abs(t-4.4));
  vec2 pine = 1.-smoothstep(.49-aa,.49+aa,abs(t-24.));
  vec3 cloth = vec3(.871,.768,.634);
  cloth *= 1.-vec3(.04,.139,.113)*(wine.x+wine.y);
  cloth *= 1.-vec3(.15,.41,.34)*(stitch.x+stitch.y);
  cloth *= 1.-vec3(.24,.125,.164)*(pine.x+pine.y);
  vec3 base = cloth*(window + .72*fold + weave);`

// One length of silk. The first end lies flat beneath the letter. The
// leading edge curls up on the return pass, showing the wine-coloured back.
function ribbon(cast: Shadow, compact: boolean) {
  // Centre in mm, then the unwrapped roll about the warp (radians).
  const path = [
    [-178,11,.125,0], [-174,-2,.125,0], [-170,-15,.125,0], [-166,-21,1.32,-.11], [-161,-27,3.3,-.15],
    [-159,-33,1.7,.12], [-160,-44,.31,-.02], [-168,-59,1.52,-.17],
    [-180,-68,4.52,-.57], [-190,-67,7.8,-1.13], [-195,-57,8.9,-1.76],
    [-190,-48,10.4,-2.32], [-178,-44,12.4,-2.69], [-158,-43,13.2,-3.29],
    [-142,-46,8.4,-3.87], [-133,-55,4.73,-3.68], [-127,-67,1.45,-3.25],
    [-118,-77,4.1,-2.65], [-108,-81.5,3.1,-2.81], [-97,-83,.72,-3.19],
  ]
  const curve = new CatmullRomCurve3(path.map(([x,y,z]) => new Vector3(x,y,z)))
  const roll = new CatmullRomCurve3(path.map((p,i) => new Vector3(i,p[3],0)), false, 'catmullrom')
  const vertices: number[] = [], across: number[] = [], uv: number[] = [], indices: number[] = []
  const rows = (path.length-1)*(compact ? 10 : 16), cols = compact ? 12 : 20
  const length = curve.getLength()
  let distance = 0, previous: Vector3[] = []
  let last = curve.getPoint(0)
  for (let i=0; i<=rows; i++) {
    const t = i/rows
    const center = curve.getPoint(t), tangent = curve.getTangent(t)
    distance += center.distanceTo(last)
    last = center
    const cross = new Vector3(-tangent.y,tangent.x,0).normalize().applyAxisAngle(tangent,roll.getPoint(t).y)
    const up = tangent.clone().cross(cross)
    const current: Vector3[] = []
    const pinch = Math.exp(-(((distance-44)/8)**2))
    const notch = smooth(1-distance/14)-smooth(1-(length-distance)/17)
    for (let k=0; k<=cols; k++) {
      const s = k*2/cols - 1
      // A pair of creases left by the knot, relaxing into the broad curl.
      const fold = 1.12*Math.cos(6*s+.09*distance) + .45*Math.sin(10*s-.23*distance)
      const crown = (.79+.39*Math.sin(distance*.18+s))*(1-s*s)
      const cut = 6.4*(1-Math.abs(s))*notch
      const p = center.clone().addScaledVector(cross,7.8*s*(1-.21*pinch))
      p.addScaledVector(up,crown*up.z+pinch*fold+.14*Math.abs(s)**8)
      p.addScaledVector(tangent,cut)
      // Keep the diagonal swept by the sliding corner of the envelope
      // pressed flat, not just the part covered in its final position.
      const loose = smooth((distance-35.5-9*s-2*s*s)/8)
      p.z = .125 + Math.max(0,p.z-.125)*loose
      current.push(p)
      vertices.push(p.x,p.y,p.z)
      across.push(cross.x,cross.y,cross.z)
      uv.push(distance+cut,s)
      if (i && k) {
        const end = i*(cols+1)+k, b = end-(cols+1)
        indices.push(b-1,end-1,b, b,end-1,end)
      }
    }
    if (i) {
      // The low hem can touch the cloth while the other edge is a full
      // ribbon-width above it. Give each strip its own penumbra; keep
      // the projected winding consistent on both sides of the turn.
      const step = cols/4
      for (let k=0; k<cols; k+=step) {
        const a=previous[k], b=current[k], c=current[k+step], d=previous[k+step]
        const forward = (b.x-a.x)*(c.y-a.y) > (b.y-a.y)*(c.x-a.x)
        cast(forward ? [a,b,c,d] : [d,c,b,a],(a.z+b.z+c.z+d.z)/4)
      }
    }
    previous = current
  }
  const g = new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute(vertices,3))
  g.setAttribute('across',new Float32BufferAttribute(across,3))
  g.setAttribute('uv',new Float32BufferAttribute(uv,2))
  g.setIndex(indices)
  g.computeVertexNormals()
  return new Mesh(g,new ShaderMaterial({
    side: DoubleSide,
    uniforms: { run: { value:distance } },
    vertexShader:`
      attribute vec3 across;
      varying vec3 pos, N, warpDir;
      varying vec2 thread;
      varying float occlusion;
      void main(){
        thread=uv;
        pos=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        warpDir=mat3(modelMatrix)*cross(across,normal);
        // The return pass casts a soft shadow across the lower fold.
        vec2 d=(position.xy-vec2(-155.,-48.))/vec2(23.,14.);
        occlusion=1.-.64*exp(-dot(d,d))*(1.-smoothstep(2.,10.,position.z));
        gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
      }`,
    fragmentShader:`
      varying vec3 pos, N, warpDir;
      varying vec2 thread;
      varying float occlusion;
      uniform float run;
      void main(){
        vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.), v=normalize(cameraPosition-pos);
        vec3 key=normalize(vec3(-.66,.52,.54));
        float facing=max(dot(n,key),0.);
        vec3 h=normalize(key+v);
        float gloss=max(dot(n,h),0.);
        // The window reflection spreads along the weft of the satin.
        float along=dot(normalize(warpDir),h);
        float sheen=pow(gloss,6.)*exp(-18.*along*along);
        float rim=pow(1.-clamp(dot(n,v),0.,1.),3.);
        float s=abs(thread.y);
        float warp=sin(thread.x*34.)*.052*(1.-smoothstep(.064,.23,fwidth(thread.x)));
        float weft=sin(thread.y*208.)*.09*(1.-smoothstep(.01,.04,fwidth(s)));
        vec3 f=fract(vec3(floor(thread.x*19.),floor(thread.y*138.),floor(thread.x*5.))*.1031);
        f+=dot(f,f.yzx+33.33);
        float lint=(fract((f.x+f.y)*f.z)-.5)*.14;
        vec3 dye=gl_FrontFacing?vec3(.377,.012,.031):vec3(.29,.007,.024);
        vec3 silk=dye*(.22+.87*facing+.39*pow(gloss,5.)+lint)
                 +vec3(.25,.092,.079)*(.73*sheen+.54*rim);
        float aa=clamp(fwidth(s)*.55,.002,.14);
        float stitch=1.-smoothstep(.018-aa,.018+aa,abs(s-.865));
        float edge=smoothstep(.965-aa,.965+aa,s);
        vec3 trim=vec3(.88,.48,.135)*(.31+.75*facing+sheen*.9+.14*sin(thread.x*9.)+lint*2.);
        // Echo the tiny four-point gilded stars on the bauble at the cut end.
        vec2 p=vec2(run-thread.x-13.5,thread.y*7.8);
        float star=dot(sqrt(abs(p)/vec2(3.7,2.9)),vec2(1.));
        float foil=1.-smoothstep(.97-fwidth(star)*.5,1.02+fwidth(star)*.5,star);
        vec3 fabric=mix(silk,trim,.9*max(foil,max(edge,stitch)));
        float shade=.68+.3*smoothstep(85.,118.,max(abs(pos.x),abs(pos.y)));
        gl_FragColor=vec4(fabric*occlusion*shade*(1.+weft+warp),1.);
        #include <colorspace_fragment>
      }`,
  }))
}

const cutEnd = new Vector3(-228,149,2.5)
const fork = new Vector3(-210,141,5.3)
const lights = [
  new Vector3(-179,98,12), new Vector3(-159,112,15), new Vector3(-126,86,15),
  new Vector3(-104,113,13), new Vector3(-61,144,11), new Vector3(-59,117,14),
  new Vector3(-36,105,12),
]

// A single clipped bough, batched into one mesh. Each spray grows from a
// point on its parent, including the reverse side exposed by a low orbit.
function fir(cast: Shadow, compact: boolean) {
  const rng = random(1944)
  const points: number[] = [], colors: number[] = [], faces: number[] = []
  const key = new Vector3(-.66,.52,.54)
  const vertex = (p:Vector3, r:number, g:number, b:number) => {
    points.push(p.x,p.y,p.z)
    colors.push(r,g,b)
    return points.length/3-1
  }
  // Tapered wood. The cut is slanted towards the viewer, with a pale
  // centre and a narrow ring of bark. The other ends hide in the needles.
  function stem(a:Vector3, b:Vector3, r:number, tip:number, cut=false) {
    const dir = b.clone().sub(a).normalize()
    const side = new Vector3(-dir.y,dir.x,0).normalize()
    const up = dir.clone().cross(side)
    const count = cut ? 24 : compact ? 6 : 8
    const base = points.length/3
    const heart: Vector3[] = []
    for (let i=0; i<count; i++) {
      const theta = i*2*Math.PI/count
      const n = side.clone().multiplyScalar(Math.cos(theta)).addScaledVector(up,Math.sin(theta))
      const l = (.44+.48*Math.max(0,key.dot(n))+.34*n.z)*(1+.17*Math.cos(5*theta)+.14*Math.sin(9*theta))
      const offset = n.clone().multiplyScalar(r)
      if (cut) {
        offset.addScaledVector(dir,r*(.93*n.z-.81*Math.cos(theta)))
        heart.push(a.clone().addScaledVector(offset,.79))
      }
      vertex(a.clone().add(offset),.125*l,.053*l,.023*l)
      vertex(b.clone().addScaledVector(n,tip),.093*l,.048*l,.02*l)
      const j = base+2*i, next = base+2*((i+1)%count)
      faces.push(j,j+1,next,next,j+1,next+1)
      if (cut) {
        const centre = base+count*2
        const p = centre+1+i, q = centre+1+(i+1)%count
        faces.push(j,next,p,p,next,q,centre,p,q)
      }
    }
    if (cut) {
      vertex(a,.24,.098,.039)
      for (const p of heart) vertex(p,.47,.247,.104)
    }
    cast([a.clone().addScaledVector(side,r),a.clone().addScaledVector(side,-r),
      b.clone().addScaledVector(side,-tip),b.clone().addScaledVector(side,tip)],(a.z+b.z)/2)
  }
  function blade(a:Vector3, b:Vector3, half:number) {
    const side = new Vector3(a.y-b.y,b.x-a.x,0).normalize()
      .applyAxisAngle(b.clone().sub(a).normalize(),(rng()-.5)*1.17)
    const light = (.36+rng()*.72)*(.68+Math.min(1,b.z/18))
    let glow = 0
    for (const bulb of lights) glow += Math.max(0,1-bulb.distanceToSquared(b)/132)**2
    const g = .063+rng()*.056, r = g*(.24+rng()*.27), bv = g*(.42+rng()*.28)
    const shade = []
    const bend = (rng()-.5)*half*3
    for (const t of [0,.51,1]) {
      const w = half*(t===1 ? .09 : t===0 ? .7 : 1)
      const axis = a.clone().lerp(b,t)
      axis.z += Math.sin(t*Math.PI)*half*.72
      axis.addScaledVector(side,bend*Math.sin(t*Math.PI))
      for (const k of [-1,0,1]) {
        const p = axis.clone().addScaledVector(side,w*k)
        if (k===0) p.z+=w*.42
        const l = light*(.28+.85*t)*(k===0?1.22:k===-1?.69:.9)
        const id = vertex(p,(r+.061*glow)*l,(g+.029*glow)*l,bv*l)
        if (k) shade.push(p)
        if (t && k!==-1) faces.push(id-4,id-3,id-1, id-3,id,id-1)
      }
    }
    cast([shade[0],shade[2],shade[4],shade[5],shade[3],shade[1]],(a.z+b.z)/2)
  }
  function twig(a:Vector3, x:number, y:number, z:number, scale:number, width=1, tip=.36) {
    const b = new Vector3(x,y,z)
    const axis = Math.atan2(y-a.y,x-a.x)
    const at = (t=1) => a.clone().lerp(b,t)
    stem(a,b,width*scale,tip*scale)
    const count = Math.ceil(a.distanceTo(b)*(compact ? 1.65 : 2.55))
    for (let i=0; i<count; i++) {
      const t = i/count
      const root = at(t)
      const spread = (i%2?1:-1)*(.37+rng()*.94)*(1-.38*t)
      const len = scale*(9+9.6*rng())*(1.1-.29*t)
      const lift = (rng()-.37)*len*1.09
      const end = new Vector3(root.x + len*Math.cos(axis+spread),
        root.y + len*Math.sin(axis+spread),Math.max(.5,root.z+lift))
      blade(root,end,(.38+.41*rng())*scale)
    }
    return at
  }
  stem(cutEnd,fork,2.15,1.94,true)
  const base = twig(fork,-167,130,8.3,1.04,1.86,1.5)
  const spine = twig(base(),-102,119,7.4,1,1.58,1.11)
  const end = twig(spine(),-74,115,6,1,1.13,.89)
  twig(end(),-24,105,7,.81)
  twig(spine(.98),-56,105,4.1,.88)
  twig(spine(),-52,125,6,1.02)
  // A loose fan behind the crest, and one spray curling up off the cloth.
  const back = twig(base(.47),-121,139,9,.9,1.34,.96)
  twig(back(),-50,149,5.2,.92)
  twig(back(.18),-145,161,5.7,.89)
  twig(back(.62),-96,156,12,.82)
  twig(back(.83),-86,139,7,.84)
  twig(base(.58),-141,126,15.2,.8)
  // Lower fork over the envelope, with the original berry clusters.
  const front = twig(fork,-155,104,7.2,1.02,1.54,1.02)
  twig(front(.22),-193,106,4.7,.75)
  twig(front(.54),-168,86,8,.84)
  twig(front(.82),-128,85,6.5,1)
  twig(front(),-111,89,5,.91)
  twig(base(.4),-134,118,6,.95)
  twig(base(),-113,109,12,.91)
  twig(spine(.13),-103,91,9.3,.76)
  twig(front(.36),-180,98,7.5,.71)
  twig(cutEnd.clone().lerp(fork,.77),-187,148,10,.72)
  const shape = new IcosahedronGeometry(1, compact ? 1 : 2)
  const attr = shape.getAttribute('position')
  const sun = new Vector3(-.47,.21,.86).normalize()
  for (const [x,y,z,r] of [
    [-150,94,16,5.2],[-141,88,16,4.8],[-151,83,16,4.5],
    [-83,117,16,5.1],[-74,110,15,4.8],[-72,120,15,4.1],
  ]) {
    stem(x< -100 ? front() : end(.32),new Vector3(x,y,z),.67,.34)
    const scar = new Vector3(rng()-.53,rng()-.41,.82).normalize()
    const base = points.length/3
    for (let i=0; i<attr.count; i++) {
      const n = new Vector3().fromBufferAttribute(attr,i)
      const p = n.clone().multiplyScalar(r).add(new Vector3(x,y,z))
      const fleck = noise(5*p.x,5*p.y)
      const shine = .45*Math.max(0,n.dot(sun))**37
      const l = (.38+.58*Math.max(0,n.dot(key))+.11*fleck)*(.67+.33*n.z)
      if (n.dot(scar)>.968+.015*fleck) vertex(p,.046,.014,.009)
      else vertex(p,.577*l+shine,.017*l+.64*shine,.026*l+.54*shine)
      faces.push(base+i)
    }
    cast(Array.from({length:18},(_,i)=>new Vector3(x+r*Math.cos(i*.349),y+r*Math.sin(i*.349),z)),z)
  }
  // Reuse the berry mesh for small opaque bulbs, so no length of wire
  // can be visible through the middle of a light viewed from the side.
  for (const light of lights) {
    const first = points.length/3
    for (let i=0; i<attr.count; i++) {
      const p = new Vector3().fromBufferAttribute(attr,i).multiplyScalar(1.24).add(light)
      vertex(p,1,.925,.54)
      faces.push(first+i)
    }
  }
  shape.dispose()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setAttribute('color',new Float32BufferAttribute(colors,3))
  geometry.setIndex(faces)
  return new Mesh(geometry,new MeshBasicMaterial({vertexColors:true,side:DoubleSide}))
}

// One blown-glass bauble lying on the cloth, outside both possible card
// positions. Its ferrule, eyelet and trailing thread follow the same axis.
function bauble(cast: Shadow) {
  const group = new Group()
  const r = 15.8, centre = new Vector3(48, 114, r)
  const axis = new Vector3(-.94, .34, 0).normalize()
  const glass = new Mesh(new SphereGeometry(r, 56, 32), new ShaderMaterial({
    uniforms: { axis: { value: axis }, mark: { value: hallmark() } },
    vertexShader: `
      varying vec3 N, pos;
      void main() {
        N = normal;
        pos = (modelMatrix * vec4(position,1.)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(pos,1.);
      }`,
    fragmentShader: `
      varying vec3 N, pos;
      uniform vec3 axis;
      uniform sampler2D mark;
      void main() {
        vec3 n = normalize(N), v = normalize(cameraPosition-pos);
        vec3 ray = reflect(-v,n);
        vec3 key = normalize(vec3(-.64,.49,.68));
        float a = atan(n.z, dot(n.xy,vec2(axis.y,-axis.x)));
        float b = dot(n,axis);
        float lit = max(dot(n,key),0.);
        float ribs = (.5+.5*cos(a*36.))*(1.-smoothstep(.86,1.,abs(b)));
        float sheen = pow(max(0.,dot(ray,key)),12.);
        float glint = pow(max(0.,dot(ray,key)),115.);
        float rim = pow(1.-clamp(dot(n,v),0.,1.),3.);
        vec3 red = vec3(.38,.009,.023)*(.30+lit*1.3+sheen*.42+.073*ribs);
        red += vec3(.14,.022,.011)*rim + vec3(.068,.012,.006)*max(-ray.z,0.);
        // Alternate little gold portraits with eight-point compass glints.
        float line = min(abs(abs(b)-.32),abs(abs(b)-.39));
        float x = abs(fract(a*1.27323954+.5)-.5)*2.;
        float spark = sqrt(x*.74)+sqrt(abs(b)*1.7);
        float foil = max(1.-smoothstep(.009,.025,line),1.-smoothstep(.59,.70,spark));
        vec2 crest = vec2(fract(a*.63661977+.5)-.5,b);
        if (abs(crest.x)<.18 && abs(b)<.30)
          foil = texture2D(mark,.5+crest*vec2(2.8,-1.68)).a;
        vec3 gold = vec3(.99,.54,.14)*(.43+lit+.44*sheen);
        vec3 result = mix(red,gold,foil)+vec3(1.,.86,.61)*(.28*sheen+.87*glint);
        gl_FragColor = vec4(result*(.46+.54*smoothstep(-1.,-.12,n.z)),1.);
        #include <colorspace_fragment>
      }`,
  }))
  glass.position.copy(centre)
  group.add(glass)
  const brass = new ShaderMaterial({
    vertexShader: `
      varying float light;
      void main() {
        vec3 n=normalize(mat3(modelMatrix)*normal);
        light=.22+.53*max(0.,dot(n,vec3(-.65,.48,.59)))+.8*pow(max(0.,dot(n,vec3(-.35,.24,.905))),15.);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying float light;
      void main() {
        gl_FragColor=vec4(vec3(1.,.57,.16)*light,1.);
        #include <colorspace_fragment>
      }`,
  })
  const cap = new Mesh(new CylinderGeometry(3.15,4.1,4.6,22,1,false),brass)
  cap.quaternion.setFromUnitVectors(new Vector3(0,1,0),axis)
  cap.position.copy(centre).addScaledVector(axis,r+1.2)
  const loop = new Mesh(new TorusGeometry(2.4,.4,6,24),brass)
  loop.position.copy(centre).addScaledVector(axis,r+5.4)
  // Thread both ends through the eyelet; the relaxed loop rests on the cloth.
  const cord = new CatmullRomCurve3([
    loop.position, new Vector3(25,122.5,14.6), new Vector3(12,122,2), new Vector3(7,121,.65),
    new Vector3(-9,119,.5), new Vector3(-23,128,.5), new Vector3(-7,143,.5),
    new Vector3(11,136,.65), new Vector3(16,132,2), new Vector3(22,124,11), new Vector3(25,122.5,17),
  ],true,'centripetal')
  group.add(cap, loop, new Mesh(new TubeGeometry(cord,100,.36,6,true),brass))
  const thread = cord.getPoints(100)
  for (let i=1;i<thread.length;i++) {
    const a=thread[i-1], b=thread[i]
    const side = new Vector3(a.y-b.y,b.x-a.x,0).normalize().multiplyScalar(.52)
    cast([a.clone().add(side),b.clone().add(side),b.clone().sub(side),a.clone().sub(side)],b.z)
  }
  for (const [size,z] of [[.48,2],[.8,7],[1,15]]) {
    cast(Array.from({length:40},(_,i) => {
      const a=i*Math.PI/20
      return new Vector3(centre.x+r*size*Math.cos(a),centre.y+r*size*Math.sin(a),z)
    }),z)
  }
  return group
}

// The fine brass wire wraps the stem twice before disappearing into the
// needles. The lights sit on the same path, not above the empty gaps.
function fairyLights() {
  const dir = fork.clone().sub(cutEnd).normalize()
  const side = new Vector3(-dir.y,dir.x,0).normalize()
  const up = dir.clone().cross(side)
  const turns = Array.from({length:27},(_,i) => {
    const a = i*Math.PI/6
    return cutEnd.clone().lerp(fork,.36+.013*i)
      .addScaledVector(side,2.18*Math.cos(a)).addScaledVector(up,2.18*Math.sin(a))
  })
  const cable = new CatmullRomCurve3([
    ...turns, new Vector3(-208,140,5), new Vector3(-194,123,6),
    lights[0], new Vector3(-171,102,6), lights[1], new Vector3(-141,100,6),
    lights[2], new Vector3(-115,99,6), lights[3], new Vector3(-101,124,5),
    new Vector3(-91,141,7), lights[4], new Vector3(-76,133,5),
    lights[5], new Vector3(-47,109,6), lights[6],
  ])
  const wire = new Mesh(new TubeGeometry(cable,348,.2,5),new MeshBasicMaterial({color:0x896538}))
  const points: number[] = [], uv: number[] = [], indices: number[] = []
  for (const {x,y,z} of lights) {
    const base = points.length / 3
    for (const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]) {
      points.push(x,y,z)
      uv.push(u,v)
    }
    indices.push(base,base+1,base+2,base,base+2,base+3)
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
  geometry.setIndex(indices)
  const glow = new Mesh(geometry,new ShaderMaterial({
    transparent:true,depthWrite:false,
    vertexShader:`
      varying vec2 p;
      void main() {
        p=uv;
        vec4 centre=modelViewMatrix*vec4(position,1.);
        centre.xy+=uv*10.;
        gl_Position=projectionMatrix*centre;
      }`,
    fragmentShader:`
      varying vec2 p;
      void main() {
        float d=length(p);
        float filament=1.-smoothstep(.105,.148,d);
        float glow=exp(-5.6*d);
        gl_FragColor=vec4(mix(vec3(1.,.42,.045),vec3(1.,.97,.67),filament),min(1.,filament+glow));
        #include <colorspace_fragment>
      }`,
  }))
  return new Group().add(wire, glow)
}

// Batch the shadow silhouettes by their distance from the table.
function silhouettes() {
  const paths = [new Path2D(),new Path2D(),new Path2D()]
  const cast: Shadow = (points, height) => {
    const path = paths[height<4?0:height<10?1:2]
    path.moveTo(points[0].x,points[0].y)
    for (const p of points.slice(1)) path.lineTo(p.x,p.y)
    path.closePath()
  }
  return { paths, cast }
}

export function winterTable(compact: boolean) {
  const fixed = silhouettes(), silk = silhouettes()
  const band = ribbon(silk.cast, compact)
  const meshes = [band, fir(fixed.cast, compact), bauble(fixed.cast), fairyLights()]
  function arrange(wide: boolean) {
    // Follow the letter from the left of the tin to below it. The ribbon
    // stays on the cloth when the letter is picked up to read.
    band.scale.setScalar(wide ? 1 : .71)
    band.rotation.z = wide ? 0 : -1.14
    band.position.set(0,0,0)
    if (!wide) {
      const tuck = new Vector3(-174,-2,.125).multiply(band.scale).applyQuaternion(band.quaternion)
      band.position.set(-38,-113,.125).sub(tuck)
    }
    band.updateMatrix()
    const transform = new DOMMatrix(band.matrix.elements)
    return fixed.paths.map((p,i) => {
      const path = new Path2D(p)
      path.addPath(silk.paths[i],transform)
      return path
    })
  }
  return { meshes, arrange }
}
