import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, Group,
  InstancedMesh, LatheGeometry, Matrix4, Mesh, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry, Vector2, Vector3,
} from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { round } from './form.ts'

// Shot silk. Long, irregular folds catch a broad reflection of the window.
// A finer perpendicular grain is only resolved when the viewer leans in.
export const winterSurface = `
  vec2 warp=mat2(.83,-.56,.56,.83)*xy;
  float u=warp.x+11.*sin(.028*warp.y+.009*warp.x)+6.*sin(.052*warp.y-.022*warp.x);
  float v=.057*u+.61*sin(.094*u)+1.2*sin(.028*warp.x);
  float ridge=.64*sin(v)+.21*sin(.185*u+.04*warp.y)+.15*cos(.30*u-.017*warp.y);
  float pull=.5+.5*sin(.029*warp.y+.04*u);
  float slope=ridge*(.33+.54*pull);
  vec3 viewer=normalize(cameraPosition-vec3(xy,-19.12));
  float glint=slope+.14+.29*viewer.x-.24*viewer.y;
  float silk=exp(-18.*glint*glint)*(.38+.62*pull);
  vec2 satin=texture2D(fabric,warp/vec2(21.,83.)).rg-.5;
  float threads=.22*speckle+.19*satin.x+.072*satin.y;
  float lustre=.79+.14*ridge+.045*cos(v)+.065*fold;
  vec3 pink=mix(vec3(.925,.285,.475),vec3(1.,.629,.752),lustre+threads);
  vec3 base=(pink*(.09+.94*lustre+threads)+silk*vec3(.245,.27,.264))*(.55+.45*window);`

const tau = Math.PI*2
const xyz = (x:number,y:number,z=0) => new Vector3(x,y,z)
const shadows = () => [new Path2D(),new Path2D(),new Path2D()]

function vignette() {
  const group = new Group()
  const paths = shadows()
  function place(shade:Path2D[], x:number,y:number,angle:number,scale=1) {
    group.position.set(x,y,0)
    group.rotation.z=angle
    group.scale.setScalar(scale)
    group.updateMatrix()
    const transform = new DOMMatrix(group.matrix.elements)
    paths.forEach((path,i)=>shade[i].addPath(path,transform))
  }
  function cast(points:Vector3[], z:number) {
    const path=paths[z<4?0:z<10?1:2]
    let area=0
    points.forEach((p,i)=>{
      const q=points[(i+1)%points.length]
      area+=p.x*q.y-q.x*p.y
    })
    if (area<0) points.reverse()
    path.moveTo(points[0].x,points[0].y)
    for (const p of points) path.lineTo(p.x,p.y)
    path.closePath()
  }
  return { group, paths, place, cast }
}
type Vignette = ReturnType<typeof vignette>

// A single repeat of embroidered net, with chained scallops and a row of
// eyelets. Leave the ground open: the colour of the satin shows through.
function lace(compact:boolean) {
  const plate=document.createElement('canvas')
  const unit=compact?12:22
  plate.width=plate.height=32*unit
  const ink=plate.getContext('2d')!
  ink.scale(unit,unit)
  ink.lineCap=ink.lineJoin='round'
  function line(path:string,w:number,colour='#fffaed') {
    ink.lineWidth=w
    ink.strokeStyle=colour
    ink.stroke(new Path2D(path))
  }
  function bead(x:number,y:number,r:number) {
    ink.fillStyle='#fffbeb'
    ink.beginPath()
    ink.arc(x,y,r,0,tau)
    ink.fill()
  }
  for (const offset of [-16,16,48]) {
    ink.save()
    ink.translate(offset,16)
    for (const s of [-1,1]) {
      ink.save()
      ink.scale(1,s)
      const scallop='M-16 6 Q-11 6 -8 9 C-3 15 3 15 8 9 Q11 6 16 6'
      ink.save()
      ink.clip(new Path2D(scallop+' V-1 H-16 Z'))
      for (let i=-32;i<=32;i+=2) {
        line('M'+i+' -1 l15 15 M'+i+' -1 l-15 15',.145,'rgba(255,249,232,.78)')
      }
      ink.restore()
      line(scallop,1.35,'#ecdbc8')
      line(scallop,.84)
      for (let i=-8;i<8;i++) {
        const x=i*2
        const y=11.1+3.8*Math.cos(x*Math.PI/16)
        bead(x,y,.48)
        bead(x,.65,.26)
      }
      line('M-16 4.4 Q-10 4.1 -6.8 8 Q0 16 6.8 8 Q10 4.1 16 4.4',.42)
      line('M-16 2.8 Q-10 2.4 -7.2 5.8 M16 2.8 Q10 2.4 7.2 5.8',.74)
      for (const x of [-14,-11,11,14]) bead(x,1.9,.7)
      ink.restore()
    }
    for (let i=0;i<8;i++) {
      ink.save()
      ink.rotate(i*tau/8)
      ink.scale(1,i%4===0?1.21:1)
      line('M0 1.32 C-6 8.8 6 8.8 0 1.32Z',1.03)
      line('M0 1 V4.8',.49)
      bead(0,7.93,.72)
      ink.restore()
    }
    bead(0,0,1.52)
    ink.restore()
  }
  const texture=new CanvasTexture(plate)
  texture.wrapS=RepeatWrapping
  texture.anisotropy=4
  const trim=new PlaneGeometry(32*48,32,384,1)
  const pos=trim.getAttribute('position')
  for(let i=0;i<pos.count;i++) {
    const x=pos.getX(i)
    pos.setY(i,pos.getY(i)+3.9*Math.sin(x*.039)+2.7*Math.cos(x*.016))
  }
  const piece=new Mesh(trim,new ShaderMaterial({
    transparent:true,depthWrite:false,uniforms:{pattern:{value:texture}},
    vertexShader:`
      varying vec2 st,xy;
      void main(){
        st=vec2(uv.x*48.,uv.y);
        vec4 p=modelMatrix*vec4(position,1.);
        xy=p.xy;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform sampler2D pattern;
      varying vec2 st,xy;
      void main(){
        vec4 stitch=texture2D(pattern,st);
        float edge=texture2D(pattern,st+vec2(.005,.005)).a;
        float sun=.97-.16*smoothstep(100.,230.,length(xy));
        vec3 colour=vec3(1.,.932,.82)*sun*(1.-.16*edge);
        gl_FragColor=vec4(mix(vec3(.243,.084,.098),colour,stitch.a),stitch.a+.22*edge*(1.-stitch.a));
        #include <colorspace_fragment>
      }`,
  }))
  piece.position.z=.04
  return piece
}

// Two tiny reflections in each bead, and the pink bounce from the satin.
// Every pearl shares one draw call, and the tiny spacers share a second.
function pearls({group,paths}:Vignette, compact:boolean) {
  const curve=new CatmullRomCurve3([
    xyz(-97,43),xyz(-85,16),xyz(-45,-2),xyz(-14,-8),xyz(22,3),xyz(59,9),
    xyz(87,20),xyz(101,42),xyz(74,57),xyz(24,54),xyz(-12,68),xyz(-63,72),
  ],true)
  const count=Math.round(curve.getLength()/6.48)
  const step=curve.getLength()/count
  const stone=new SphereGeometry(1,compact?12:20,compact?9:15)
  function batch(spacer:boolean) {
    const material=new ShaderMaterial({
      defines:{ METAL:spacer?1:0 },
      vertexShader:`
        varying vec3 n,pos;
        void main(){
          pos=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz;
          n=mat3(modelMatrix)*normal;
          gl_Position=projectionMatrix*viewMatrix*vec4(pos,1.);
        }`,
      fragmentShader:`
        varying vec3 n,pos;
        void main(){
          vec3 N=normalize(n),V=normalize(cameraPosition-pos),R=reflect(-V,N);
          vec3 L=normalize(vec3(-.58,.53,.69));
          float sun=dot(N,L);
          float glint=pow(max(0.,dot(N,normalize(L+V))),68.);
          float rim=pow(1.-max(0.,dot(N,V)),2.);
          float pane=(1.-smoothstep(.30,.54,abs(R.x+.45)))*smoothstep(.08,.6,R.z)
            *(1.-smoothstep(.2,.5,abs(R.y-.33)));
          #if METAL
            vec3 pearl=mix(vec3(.18,.104,.138),vec3(.94,.79,.85),smoothstep(.08,.36,abs(R.z)));
            pearl*=.50+.50*smoothstep(-.43,.58,R.z);
            pearl+=vec3(.91,.85,.94)*(pane+2.*glint+.48*rim);
          #else
            vec3 pearl=mix(vec3(.58,.332,.32),vec3(.91,.83,.72),smoothstep(-.7,.49,sun));
            pearl=mix(pearl,vec3(.66,.71,.85),.27*rim);
            pearl*=.65+.33*N.z+.16*sun;
            pearl+=vec3(.28,.20,.223)*pow(max(0.,-sun),5.)+vec3(.9,.96,1.)*(.23*pane+.69*glint);
            pearl+=.14*rim;
          #endif
          gl_FragColor=vec4(pearl,1.);
          #include <colorspace_fragment>
        }`,
    })
    const batch=new InstancedMesh(stone,material,count)
    const matrix=new Matrix4()
    const r=step*(spacer ? .178 : .455)
    for(let i=0;i<count;i++) {
      const p=curve.getPointAt((i+(spacer ? .5 : 0))/count)
      batch.setMatrixAt(i,matrix.makeScale(r,r,r).setPosition(p.x,p.y,step*.46+.05))
      paths[0].moveTo(p.x+r,p.y)
      paths[0].arc(p.x,p.y,r,0,tau)
    }
    group.add(batch)
  }
  batch(false)
  batch(true)
}

// A carved porcelain cameo. Red is height, green is the porcelain mask,
// blue picks out the enamel details. The same relief lifts the mesh and
// gives the much finer feather cuts their changing highlights.
function swanRelief(compact:boolean) {
  const plate=document.createElement('canvas')
  const n=compact?448:768
  plate.width=plate.height=n
  const ink=plate.getContext('2d')!
  ink.fillStyle='#000'
  ink.fillRect(0,0,n,n)
  ink.translate(n*.5,n*.5)
  ink.scale(n/100,n/100)
  ink.lineJoin=ink.lineCap='round'
  const clay=(z:number,accent=0)=>`rgb(${z},255,${accent})`
  function cut(d:string,c:string|CanvasGradient,w=0) {
    const path=new Path2D(d)
    if (w) {
      ink.strokeStyle=c
      ink.lineWidth=w
      ink.stroke(path)
    } else {
      ink.fillStyle=c
      ink.fill(path)
    }
  }
  function pin(x:number,y:number,r:number,c:string) {
    ink.beginPath()
    ink.arc(x,y,r,0,tau)
    ink.fillStyle=c
    ink.fill()
  }
  function dome(x:number,y:number,r:number,high:number,low:number) {
    const g=ink.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,clay(high))
    g.addColorStop(.75,clay(Math.round(.55*high+.45*low)))
    g.addColorStop(1,clay(low))
    return g
  }

  // Raised breast, recurved neck and a downturned bill.
  cut('M-33 2 C-25 7 -10 2 4 6 Q17 10 15 3 C13 -3 19 -13 13 -17 C10 -19 9 -14 5 -15 C-.5 -16 1 -23 6 -24 C16 -27 23 -19 22 -10 C21 -1 32 6 23 15 C14 24 -17 23 -28 11 Q-31 8 -33 2Z',
    dome(5,8,25,165,78))
  cut('M4.1 -18.8 C10 -25 20 -22 18.8 -10 C17.8 -3 22 4 20 8',clay(119),3.5)
  cut('M4 -16 Q.4 -14 -.7 -10 Q-.6 -16 2.7 -19Z',clay(104,137))
  cut('M1.6 -16 Q1.6 -19 5.3 -19 L2.7 -17Z',clay(129,255))
  pin(5.2,-19,.94,clay(151,255))
  pin(5.45,-19.32,.29,clay(200))
  cut('M17 9 Q22 8 22.5 4 M14 14 Q19 14 22 11',clay(153),.55)

  // Swept pinions. Each feather overlaps the root of the previous one.
  const feathers=[
    'M7 13 C-8 21 -27 17 -34 4 Q-22 11 5 6Z',
    'M6 12 C-12 17 -30 10 -34 -2 Q-24 6 2 1Z',
    'M5 12 C-14 12 -30 3 -32 -10 C-22 1 -2 -9 5 12Z',
    'M5 10 C-11 8 -26 -2 -26 -16 C-17 -4 4 -7 5 10Z',
    'M7 10 C-6 8 -19 -7 -17 -19 C-12 -6 6 -11 10 8Z',
  ]
  for (const [i,d] of feathers.entries()) {
    cut(d,clay(73+i*12),1.18)
    cut(d,dome(-7,3,24,177+i*12,101+i*12))
  }
  const wing='M-16 -4 Q-14 4 -7 7 L-8 5 Q-5 10 1 11 L0 9 Q3 14 9 13 C17 12 14 1 3 -1 Q-7 0 -16 -4Z'
  cut(wing,clay(148),1.1)
  cut(wing,dome(3,4,19,253,169))
  cut('M-7 0 Q-4 4 0 4 M-1 1 Q2 5 6 5 M-1 5 Q2 9 6 9',clay(194),.55)

  // A few hairline ripples and the star from the hem of the dress.
  cut('M-27 18 Q-20 20 -14 20 M-17 23 Q0 26 18 23 M18 20 L28 18 M-6 28 H7',clay(71),.75)
  for(const [x,y,r] of [[-5,-23,4.2],[-31,-15,2.3],[30,-5,2.45],[7,-5,1.64]]) {
    ink.save()
    ink.translate(x,y)
    ink.scale(.82*r,r)
    cut('M0 -1 Q.08 -.09 1 0 Q.08 .1 0 1 Q-.08 .1 -1 0 Q-.08 -.09 0 -1',clay(112))
    ink.restore()
  }
  for(const [x,y] of [[-13,-26],[.5,-28],[-9,-17],[27,-13],[4,26],[-31,11]]) pin(x,y,.56,clay(114))
  const texture=new CanvasTexture(plate)
  texture.anisotropy=2
  return texture
}

// The mirror rests face down. Its fluted shell, grip and bow are solids
// and folded strips, so the profile still reads when the tin is turned.
function handMirror({group,cast}:Vignette,compact:boolean) {
  const silver:BufferGeometry[]=[], shell:BufferGeometry[]=[], pearls:BufferGeometry[]=[]
  const sides=compact?7:10, steps=compact?144:240, aspect=.86
  const {sin,cos}=Math
  const oval=(r:number,angle:number,z:number)=>xyz(aspect*r*cos(angle),r*sin(angle),z)
  function section(profile:number[][],n=steps) {
    return new LatheGeometry(profile.map(([r,h])=>new Vector2(r,h)),n)
  }
  function pearl(p:Vector3,r:number) {
    pearls.push(new SphereGeometry(r,compact?10:16,compact?7:11).translate(p.x,p.y,p.z))
  }
  // The edge undulates gently like the lip of a shell. Both fine bands
  // follow the moulding rather than drawing dark outlines around it.
  function lip(g:BufferGeometry) {
    const pos=g.getAttribute('position')
    for(let i=0;i<pos.count;i++){
      const x=pos.getX(i),y=pos.getY(i)
      const swell=1+.019*cos(16*Math.atan2(y,x))*Math.max(0,Math.min(1,(Math.hypot(x,y)-32)/4))
      pos.setXY(i,x*aspect*swell,y*swell)
    }
    g.computeVertexNormals()
    return g
  }
  const body=section([[0,.09],[32,.09],[34,.22],[35.8,.8],[36.97,1.85],[37.13,3.57],
    [36.85,4.3],[36.24,4.97],[35.63,5.23],[34.19,5.6],[33.44,5.54],[32.3,5.04],
    [31.74,5.23],[31.26,5.27],[30.6,4.83],[0,4.83]])
  shell.push(lip(body.rotateX(Math.PI/2)))
  for(const [r,w,z] of [[37,.49,2.02],[36.42,.37,4.84],[31.65,.47,5.29]]) {
    silver.push(lip(new TorusGeometry(r,w,sides,steps).translate(0,0,z)))
  }
  for(let i=0;i<16;i++) {
    const a=tau*i/16
    pearl(oval(34.54,a,5.86),1.34)
    for(const s of [-1,1]) pearl(oval(34.17,a+s*.073,5.61),.61)
  }
  for(const [r,z] of [[34.4,1],[37,5]]) {
    cast(Array.from({length:steps},(_,i)=>oval(r,tau*i/steps,z)),z)
  }

  // Carved mother-of-pearl grip. The narrow ferrules are the only metal
  // across it; the end is rounded and weighted, not a hanging loop.
  const handle=[[0,-90],[2.78,-89.4],[4.71,-87.98],[5.84,-86.25],
    [6.12,-83.6],[5.85,-81.04],[4.86,-77],[4.38,-74.8],[4.27,-73.96],
    [4.51,-72.62],[4.08,-70.02],[3.63,-62.3],[3.54,-56.5],[3.66,-51.7],
    [4.09,-48.26],[4.69,-45.7],[5.93,-41.9],[6.42,-39.7],[8.51,-36.18],[10.9,-33.01],[0,-31]]
  shell.push(section(handle,48).scale(1,1,.53).translate(0,0,3.36))
  for(const [y,r,w] of [[-74.44,4.36,.34],[-72.73,4.55,.21],[-46.12,4.72,.37],[-44.37,5.34,.26]]) {
    silver.push(new TorusGeometry(r,w,sides,36).rotateX(Math.PI/2).scale(1,1,.57).translate(0,y,3.35))
  }
  for(const side of [-1,1]){
    const path=new CatmullRomCurve3([xyz(4.06*side,-46.32,4.59),xyz(2.6*side,-51,4.83),
      xyz(2.02*side,-57,4.96),xyz(1.52*side,-65,5.28),xyz(0,-71.62,5.69)])
    silver.push(new TubeGeometry(path,32,.22,sides))
  }
  silver.push(new TorusGeometry(2.48,.31,sides,32).scale(1,1.31,1).translate(0,-83.6,6.29))
  pearl(xyz(0,-83.6,6.47),1.93)
  cast([...handle.map(([r,y])=>xyz(r,y)),...handle.map(([r,y])=>xyz(-r,y)).reverse()],2.8)

  // Tie a narrow satin ribbon at the neck. Each loop returns underneath
  // itself; folds taper away as the tails fall back onto the table.
  const ribbons:BufferGeometry[]=[]
  function ribbon(s:number,loop:boolean,rail:number[][]) {
    const path=new CatmullRomCurve3(rail.map(([x,y,z])=>xyz(s*x,y-39.3,z)))
    const n=compact?32:54, m=compact?12:20
    const patch=new PlaneGeometry(1,1,m,n)
    const pos=patch.getAttribute('position')
    const edge:Vector3[]=[]
    for(let i=0;i<=n;i++){
      const t=i/n
      const p=path.getPoint(t)
      const tangent=path.getTangent(t)
      const width=loop?2.38+4.21*sin(t*Math.PI)**1.4:2.47+1.31*t
      const across=loop?xyz(-.19*s,1,.22*cos(5*t+s)):xyz(-tangent.y,tangent.x,.36*sin(7*t+s)).normalize()
      for(let j=0;j<=m;j++){
        const v=2*j/m-1
        const q=p.clone().addScaledVector(across,width*v)
        if(loop) {
          q.x+=s*1.3*(1-v*v)*sin(Math.PI*t)
          q.z+=.71*cos(5*v+3*t+s)*(1-t)-.46*v*v
          // Lift the lower fold over the rim where it touches the case.
          const clearance=38.7-Math.hypot(q.x/aspect,q.y)
          q.z=Math.max(q.z,Math.min(6.84,4.9+clearance*1.16))
        } else {
          q.addScaledVector(tangent,2.35*(Math.abs(v)-.68)*t**14)
          q.z=Math.max(.25,q.z+.42*cos(5*v+2*t+s)*(1-t)-.19*v*v)
        }
        pos.setXYZ(i*(m+1)+j,q.x,q.y,q.z)
        if(j===0) edge.push(q)
        if(j===m) edge.unshift(q)
      }
    }
    patch.computeVertexNormals()
    ribbons.push(patch)
    if(!loop) cast(edge,3)
  }
  for(const s of [-1,1]) {
    ribbon(s,false,[[.1,0,7.43],[5.74,-4.57,6.21],[9.73,-9.71,3.12],
      [11.23,-16.77,1.86],[11.96,-21.36-2*s,2.18],[14.85-1.8*s,-26.42-2*s,.8]])
    ribbon(s,true,[[1,0,8.34],[7,1.68,10.48],[14.73,3.7+s,10.04],
      [17.64,4.46+s,7.12],[16.31,3.48+s,3.24],[10,1.06+s,2.61],[4,-.5,5.87],[.8,0,6.37]])
    cast([[1,-42],[17,-42],[18,-30],[2,-37]].map(([x,y])=>xyz(x*s,y)),7)
  }
  ribbons.push(new SphereGeometry(1,24,16).scale(3.08,4.17,2.58).translate(0,-39.3,8.62))
  pearl(xyz(0,-39.3,11.42),2.21)

  const field=section(Array.from({length:compact?51:81},(_,i)=>{
    const r=31.58*i/(compact?50:80)
    return [r,6.29-.00127*r*r]
  })).rotateX(Math.PI/2).scale(aspect,1,1)
  const inlay={value:0}
  const relief=swanRelief(compact)
  const parts=[mergeGeometries(silver),mergeGeometries(shell),field,mergeGeometries(ribbons),mergeGeometries(pearls)]
  for(const [finish,shape] of parts.entries()) {
    group.add(new Mesh(shape,new ShaderMaterial({
      side:DoubleSide,defines:{ FINISH:finish },
      uniforms:{ relief:{value:relief},angle:inlay },
      vertexShader:`
        varying vec3 point,world,N;
        varying vec2 weave;
        #if FINISH == 2
          uniform sampler2D relief;
          uniform float angle;
          varying vec2 st;
          varying vec3 horizontal,vertical;
        #endif
        void main(){
          point=position;
          weave=uv;
          #if FINISH == 2
            float c=cos(angle),s=sin(angle);
            st=.5+mat2(c,-s,s,c)*point.xy/63.;
            point.z+=textureLod(relief,st,2.65).r*1.24;
            horizontal=mat3(modelMatrix)*vec3(c,s,0.);
            vertical=mat3(modelMatrix)*vec3(-s,c,0.);
          #endif
          world=(modelMatrix*vec4(point,1.)).xyz;
          N=mat3(modelMatrix)*normal;
          gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
        }`,
      fragmentShader:`
        varying vec3 point,world,N;
        varying vec2 weave;
        #if FINISH == 2
          uniform sampler2D relief;
          varying vec2 st;
          varying vec3 horizontal,vertical;
        #endif
        void main(){
          vec3 key=normalize(vec3(-.64,.53,.61)),eye=normalize(cameraPosition-world);
          vec3 n=normalize(N)*(gl_FrontFacing?1.:-1.);
          #if FINISH == 2
            vec3 cameo=texture2D(relief,st).rgb;
            vec2 dx=vec2(.0047,0.);
            vec2 slope=vec2(texture2D(relief,st+dx,1.4).r-texture2D(relief,st-dx,1.4).r,
                            texture2D(relief,st+dx.yx,1.4).r-texture2D(relief,st-dx.yx,1.4).r);
            n=normalize(n-2.4*(slope.x*normalize(horizontal)+slope.y*normalize(vertical)));
          #endif
          vec3 r=reflect(-eye,n);
          float sun=max(dot(n,key),0.);
          float gloss=max(0.,dot(n,normalize(eye+key)));
          float rim=pow(1.-clamp(dot(n,eye),0.,1.),3.);
          float window=(1.-smoothstep(.21,.59,abs(r.x+.48)))*smoothstep(.07,.57,r.z)
                       *(1.-smoothstep(.19,.54,abs(r.y-.23)));
          float glint=pow(gloss,47.)+.22*pow(max(0.,r.x),12.);
          #if FINISH == 0
            // Brushed white silver. Pick up pink bounce, not a yellow sky.
            float cut=abs(r.z+.31*r.y);
            vec3 tint=mix(vec3(.29,.182,.201),vec3(.79,.755,.842),smoothstep(.01,.67,cut));
            tint*=.63+.37*smoothstep(-.52,.42,r.z);
            tint*=1.-.43*smoothstep(.19,.43,r.x+.41*r.y)*(1.-smoothstep(.46,.73,r.x+.41*r.y));
            vec3 col=tint*(.74+.35*sun)+.52*window+.75*glint+.08*rim;
          #elif FINISH == 1
            float shell=.5+.5*sin(.26*point.x+.34*point.y+2.15*sin(point.x*.48-.32*point.y)+3.*r.y);
            vec3 milk=mix(vec3(.96,.736,.733),vec3(.822,.865,.95),shell);
            vec3 col=milk*(.35+.52*sun+.142*n.z)+.175*window+.52*glint+.094*rim;
            col+=vec3(.161,.024,.043)*pow(max(0.,-dot(n,key)),2.);
            col*=.67+.33*smoothstep(.12,4.6,point.z);
            vec2 knot=point.xy+vec2(0.,39.);
            col*=1.-.55*exp(-.012*dot(knot,knot));
            vec2 p=point.xy/vec2(.86,1.);
            vec2 socket=vec2(length(p)-34.51,6.1*sin(8.*atan(p.y,p.x)));
            col*=1.-.35*exp(-.56*dot(socket,socket));
          #elif FINISH == 2
            // Rose-engine engraving below translucent pink vitreous enamel.
            vec2 p=point.xy/vec2(.86,1.);
            float rad=length(p);
            float a=atan(p.y,p.x);
            float ray=cos(92.*a+rad*.53+1.27*sin(12.*a));
            float mesh=cos(92.*a-rad*.53-1.27*sin(12.*a));
            float turning=(ray+mesh)*smoothstep(7.,27.,rad)*(1.-smoothstep(.5,2.,fwidth(ray)));
            vec3 pink=mix(vec3(1.,.491,.635),vec3(.84,.215,.37),smoothstep(9.,35.,rad));
            vec3 enamel=pink*(.882+.132*sun+.058*turning)+.152*window+.12*glint;
            enamel*=1.-.35*smoothstep(29.2,31.68,rad);
            vec2 shade=vec2(dot(key,normalize(horizontal)),dot(key,normalize(vertical)));
            float shadow=texture2D(relief,st+shade*.022,1.91).r;
            enamel*=1.-.56*shadow;
            vec3 white=mix(vec3(.94,.795,.862),vec3(1.,.986,.928),.53+.47*n.y);
            vec3 clay=white*(.446+.493*sun+.244*cameo.r)+.19*glint;
            clay*=1.-.52*max(0.,shadow-cameo.r);
            clay=mix(clay,vec3(.75,.145,.277),smoothstep(.1,.45,cameo.b));
            clay=mix(clay,vec3(.109,.032,.079),smoothstep(.61,.85,cameo.b));
            vec3 col=mix(enamel,clay,cameo.g);
          #elif FINISH == 3
            vec3 satin=mix(vec3(.39,.042,.077),vec3(1.,.322,.424),.14+.78*sun);
            float sheen=pow(gloss,12.)+.44*pow(max(0.,dot(n,normalize(vec3(.8,.4,.18)+eye))),16.);
            vec3 col=satin*(.78+.23*abs(n.z))+vec3(.49,.44,.49)*(.8*sheen+.18*rim);
            float selvedge=abs(weave.x-.5);
            float seam=1.-smoothstep(.007,.024+fwidth(selvedge),abs(selvedge-.444));
            col+=vec3(.162,.151,.134)*seam*smoothstep(2.,6.,abs(point.x));
            col*=.67+.33*smoothstep(.2,6.8,point.z);
            vec2 p=point.xy+vec2(0.,39.3);
            col*=1.-.51*exp(-.066*dot(p,p));
            col*=1.-.48*smoothstep(-42.,-36.,point.y)*(1.-smoothstep(3.,8.,point.z));
          #else
            vec3 col=mix(vec3(.45,.207,.228),vec3(.99,.907,.829),smoothstep(-.54,.77,dot(n,key)));
            col*=.58+.34*n.z+.15*sun;
            col+=vec3(.8,.88,1.)*(.32*window+.78*glint+.1*rim);
          #endif
          vec2 cell=floor(point.xy*25.);
          vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.1137,.0973));
          seed+=dot(seed,seed.yzx+33.33);
          col*=.972+.056*fract((seed.x+seed.y)*seed.z);
          gl_FragColor=vec4(col,1.);
          #include <colorspace_fragment>
        }`,
    })))
  }
  return inlay
}

export function winterTable(compact:boolean) {
  const mirror=vignette(), necklace=vignette(), trim=lace(compact)
  const cameo=handMirror(mirror,compact)
  pearls(necklace,compact)
  function arrange(wide:boolean,compactPortrait=false) {
    const shade=shadows()
    // Orient the cameo in its setting for a landscape or upright grip.
    if(wide) {
      mirror.place(shade,round ? -121.4 : -127.6,-46,-1.363,round ? .93 : .876)
      cameo.value=Math.PI/2
      necklace.place(shade,-129,82,.063)
      trim.position.set(-146,88,.04)
      trim.rotation.z=.338
    } else if(compactPortrait) {
      mirror.place(shade,-54,-118,-.095,.758)
      cameo.value=0
      necklace.place(shade,-64,125,.98)
      trim.position.set(0,125,.04)
      trim.rotation.z=-.40
    } else {
      mirror.place(shade,-40,-193,1.34,.91)
      cameo.value=-Math.PI/2
      necklace.place(shade,3,123,.12)
      trim.position.set(0,141,.04)
      trim.rotation.z=-.2
    }
    return shade
  }
  return {meshes:[trim,necklace.group,mirror.group],arrange}
}
