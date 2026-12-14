import {
  AdditiveBlending, BufferGeometry, CatmullRomCurve3, DoubleSide, Float32BufferAttribute, Group,
  LatheGeometry, Mesh, PlaneGeometry, ShaderMaterial, SphereGeometry, TorusGeometry, TubeGeometry,
  Vector2, Vector3,
} from 'three'
import { noise, smooth } from './noise.ts'
import { hallmark } from './signet.ts'

// Cut across the growth rings at a shallow angle. The stretched noise tile
// follows their bends, leaving occasional long pores in the polished wood.
export const winterSurface = `
  vec2 q = mat2(.975,-.222,.222,.975)*xy;
  float bend = 2.6*sin(q.x*.019+q.y*.039)+1.3*sin(.035*q.x-.084*q.y);
  vec2 knot = (q-vec2(-135.,-48.))/vec2(54.,19.);
  bend -= 21.*knot.y*exp(-dot(knot,knot));
  float wave = texture2D(fabric,q/vec2(956.,156.)).g-.5;
  float cut = q.y+bend+2.3*wave;
  float grain = texture2D(fabric,vec2(q.x,cut)/vec2(233.,18.)).g-.5;
  float rings = .5+.5*sin(1.16*cut+1.29*grain+sin(cut*.68));
  float pores = texture2D(fabric,vec2(q.x,cut)/vec2(53.,7.)).g-.5;
  float shadeWood = .89+1.06*wave+.69*grain-.227*rings*rings+.8*pores+.47*speckle;
  float rim = abs(fract((q.y+28.)/104.)-.5)*104.;
  shadeWood *= 1.-.48*(1.-smoothstep(.04,.52,rim))+.12*exp(-5.*abs(rim-.78));
  vec2 fire = (xy-vec2(-128.,123.))/vec2(132.,107.);
  vec2 pool = (xy-vec2(-45.,-129.))/vec2(214.,100.);
  vec3 amber = vec3(.213,.066,.016)*exp(-dot(fire,fire))
             + vec3(.063,.018,.004)*exp(-dot(pool,pool));
  vec3 base = (vec3(.119,.04,.026)*(.08+.92*window)+amber)*shadeWood;
`

const tau = 2*Math.PI
const { cos, sin } = Math
const pt = (x:number,y:number,z=0) => new Vector3(x,y,z)

// Each still life moves as a unit. Transform its three penumbrae by exactly
// the same translation, rotation and scale as the solid objects.
function vignette() {
  const group = new Group()
  const shade = [new Path2D(), new Path2D(), new Path2D()]
  function place(paths: Path2D[], x:number, y:number, turn=0, scale=1, mirror=false) {
    group.position.set(x,y,0)
    group.rotation.z = turn
    group.scale.set(mirror?-scale:scale,scale,scale)
    group.updateMatrix()
    const matrix = new DOMMatrix(group.matrix.elements)
    paths.forEach((p,i)=>p.addPath(shade[i],matrix))
  }
  return { group, shade, place }
}
type Still = ReturnType<typeof vignette>

function surface(body:string) {
  return new ShaderMaterial({
    side: DoubleSide,
    vertexShader: `
      varying vec3 n0, local, world;
      varying vec2 st;
      void main(){
        local=position;
        world=(modelMatrix*vec4(position,1.)).xyz;
        n0=mat3(modelMatrix)*normal;
        st=uv;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      varying vec3 n0, local, world;
      varying vec2 st;
      uniform sampler2D mark;
      float hash(vec2 p){
        vec3 t=fract(p.xyx*vec3(.1031,.103,.0973));
        t+=dot(t,t.yzx+33.33);
        return fract((t.x+t.y)*t.z);
      }
      float field(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),
                   mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
      }
      void main(){
        vec3 v=normalize(cameraPosition-world);
        vec3 n=normalize(n0)*(gl_FrontFacing?1.:-1.);
        vec3 key=normalize(vec3(-.68,.53,.57));
        float sun=max(dot(key,n),0.);
        float gloss=max(dot(normalize(v+key),n),0.);
        float fleck=hash(floor(local.xy*7.+local.z*3.))-.5;
        ${body}
        gl_FragColor=vec4(col,1.);
        #include <colorspace_fragment>
      }`,
  })
}

// Both cut faces turn around the pith and join along the pebbled rind.
// A smaller blood orange props up the near slice at its curled edge.
function citrus(still: Still, compact:boolean) {
  const pulp = surface(`
    float dark=step(1.5,st.y);
    float angle=atan(local.y,local.x);
    float d=st.x;
    float crumb=field(local.xy*2.);
    float wrinkle=field(local.xy*.55)-.5;
    float edge=d+.016*(crumb-.5)+.047*wrinkle;
    float t=angle+.063*sin(3.*angle+dark)+.026*cos(6.*angle+1.8*dark)+.015*sin(angle*2.+d*4.);
    float u=t*(10.+dark)/6.2831853+.024*wrinkle+.2*dark;
    float rib=abs(fract(u+.5)-.5)*d;
    float wedge=hash(vec2(mod(floor(u),10.+dark),dark));
    float aa=min(.018,.36*fwidth(rib));
    float membrane=1.-smoothstep(.015-aa,.027+aa,rib);
    float corner=(1.-smoothstep(.015,.12,rib));
    float tip=max(1.-smoothstep(.126,.165,edge),smoothstep(.82,.857,edge+.077*corner));
    float skin=max(tip,membrane);
    // Thin sacks of juice catch the light along their boundaries; the
    // drying centres recede to a deeper red than the translucent edges.
    vec2 cells=vec2(8.*u+.26*sin(d*15.+t*8.)+.49*wrinkle,d*9.);
    float juice=field(cells);
    float fibre=field(cells*vec2(1.87,1.2));
    float sacs=field(vec2(24.*u+.58*sin(9.*d+t*7.)+.79*wrinkle+d*2.,d*11.));
    float veins=smoothstep(.61,.87,juice)+.73*smoothstep(.64,.86,fibre);
    float light=.083+.34*juice+.19*wedge+.17*crumb+.21*wrinkle+.15*veins+.18*sacs;
    light+=.06*smoothstep(.57,.83,d)+.08*sin(d*17.+angle);
    vec3 flesh=mix(vec3(.47,.051,.002),vec3(1.15,.41,.016),light*light);
    flesh+=vec3(.17,.126,.044)*veins*light;
    flesh+=vec3(.33,.174,.038)*smoothstep(.64,.92,sacs);
    flesh*=1.-.21*(1.-smoothstep(.018,.041,rib));
    flesh*=mix(vec3(1.),vec3(.77,.39,.54),dark);
    vec3 pith=mix(vec3(.62,.284,.06),vec3(1.19,.85,.42),.46+.46*crumb+wrinkle);
    vec3 peel=mix(vec3(.48,.055,.003),vec3(1.,.29,.008),crumb+.41*wrinkle);
    vec3 col=mix(flesh,pith,skin*.95);
    col=mix(col,peel,smoothstep(.924,.948,edge));
    col*=.48+.69*sun+.135*fleck+.16*pow(gloss,10.);
    col+=vec3(1.,.7,.33)*.19*pow(gloss,34.)*crumb;
    float overlap=length(local.xy-vec2(44.,-16.)-vec2(1.5,-1.));
    col*=1.-.8*dark*(1.-smoothstep(29.,35.,overlap));
    col*=.67+.33*smoothstep(.02,1.,fract(st.y)*2.);
  `)
  function slice(radius:number, back:boolean) {
    const positions:number[]=[], uv:number[]=[], indices:number[]=[]
    const steps=compact?96:144
    const profile=[
      [.043,0],[.056,.61],[.11,.71],[.16,.57],[.26,.59],[.41,.64],[.57,.61],
      [.72,.6],[.83,.7],[.89,1.17],[.95,1.24],[.992,1.04],[1,.36],
    ]
    const rings=[...profile,...profile.slice(1).reverse().map(([d,z])=>[d,-z])]
    for(let i=0;i<steps;i++){
      const a=tau*i/steps, c=cos(a), s=sin(a)
      const outside=radius*(1+.026*sin(4*a)+.013*cos(9*a)+.011*noise(15*c,15*s))
      if(i===0) still.shade[0].moveTo(outside+(back?-44:0),back?16:0)
      else still.shade[0].lineTo(outside*c+(back?-44:0),outside*s+(back?16:0))
      for(let j=0;j<rings.length;j++){
        const [d,z]=rings[j]
        const radius=outside*d+.28*(1-d)*sin(7*a+.59*sin(13*a))
        const x=radius*c, y=radius*s
        const curl=.49*sin(5*a)*d*d+.28*cos(9*a+1)*d*d+.12*noise(x,y)
        const height=back?2.05:4.53-.083*x+.029*y
        positions.push(x,y,Math.max(.055,height+curl+z*(1+.17*noise(.44*x,.44*y))))
        uv.push(d,(back?2:0)+.49+.31*z)
        const next=(i+1)%steps,k=(j+1)%rings.length
        const l=i*rings.length, r=next*rings.length
        indices.push(l+j,l+k,r+j, l+k,r+k,r+j)
      }
    }
    still.shade[0].closePath()
    const geometry=new BufferGeometry()
    geometry.setAttribute('position',new Float32BufferAttribute(positions,3))
    geometry.setAttribute('uv',new Float32BufferAttribute(uv,2))
    geometry.setIndex(indices)
    geometry.computeVertexNormals()
    const mesh=new Mesh(geometry,pulp)
    if(back) mesh.position.set(-44,16,0)
    still.group.add(mesh)
  }
  slice(26,true)
  slice(30,false)
  still.shade[1].moveTo(29,0)
  still.shade[1].arc(0,0,29,0,tau)
}

// The two strings have different plies: baker's twine on the bark,
// burgundy silk with one fine gold strand on the bell.
function string(still: Still, compact:boolean, silk:boolean) {
  const mat=surface(`
    float spiral=fract(st.y+st.x*${silk?'.17':'.21'});
    float thread=.88+.12*sin(spiral*6.283*3.)+.16*fleck;
    float stripe=1.-smoothstep(.1,.17,abs(spiral-.5));
    vec3 red=vec3(.42,.01,.029);
    vec3 dye=${silk?'mix(red,vec3(.98,.55,.18),stripe)':'mix(vec3(.99,.69,.37),red,stripe)'};
    vec3 col=dye*(.32+.91*sun+.42*pow(gloss,8.))*thread;
    col+=vec3(1.,.62,.27)*.22*pow(gloss,19.);
  `)
  return (points:Vector3[], radius:number, closed=false) => {
    const curve=new CatmullRomCurve3(points,closed)
    const length=curve.getLength(), count=Math.ceil(length*(compact?.92:1.43))
    const shape=new TubeGeometry(curve,count,radius,compact?7:10,closed)
    const uv=shape.getAttribute('uv')
    for(let i=0;i<uv.count;i++) uv.setX(i,uv.getX(i)*length)
    still.group.add(new Mesh(shape,mat))
    for(const p of curve.getSpacedPoints(count)) {
      const path=still.shade[p.z<4?0:p.z<10?1:2]
      path.moveTo(p.x+radius,p.y)
      path.arc(p.x,p.y,radius,0,tau)
    }
  }
}

// A thin strip of bark winds inwards two full turns. Sweep the *whole*
// section, including its lighter torn edge, so a low orbit sees the scroll.
function cinnamon(still: Still, compact:boolean) {
  const bark=surface(`
    vec2 cut=vec2(local.x*.12,st.x*37.);
    float grooves=field(cut)+.55*field(cut*2.9)+.27*field(cut*vec2(5.,7.5))-.91;
    float grain=field(vec2(local.x*1.17,st.x*219.));
    float worn=smoothstep(.08,.58,grooves);
    vec3 brown=mix(vec3(.38,.085,.024),vec3(.64,.241,.093),worn);
    float cavity=.33+.67*smoothstep(.48,.98,st.x);
    float gap=.28+.72*smoothstep(.55,6.4,abs(local.y));
    float cord=1.-.61*(1.-smoothstep(1.5,3.7,abs(local.x)));
    vec3 col=brown*(.44+.88*sun+.23*pow(gloss,13.)+.21*fleck)*cavity;
    col*=.86+.52*grooves+.25*grain;
    col*=gap*cord*(.47+.53*st.y);
    float broken=smoothstep(.97,.998,st.x)*.25+smoothstep(.96,1.,st.y-1.);
    col+=vec3(.64,.29,.102)*broken*(.48+.59*sun+.18*fleck);
  `)
  const positions:number[]=[], uv:number[]=[], indices:number[]=[]
  const turns=compact?61:89, along=compact?15:25
  for(const sign of [-1,1]){
    const start=positions.length/3, row=2*(along+1)
    const left=sign<0?-42:-39, right=sign<0?38:43
    for(let i=0;i<=turns;i++){
      const u=i/turns, a=(u-1)*tau*2.09+1.66+sign*.6
      const r=1.45+4.22*u
      for(let j=0;j<row;j++){
        const inner=j>along, k=inner?row-j-1:j
        const t=k/along
        const end=k===along||k===0
        const x=left+(right-left)*t+(end?cos(a)*1.48+.48*noise(i*.83,sign+t):0)
        const arc=a+.06*sin(x*.1)+.02*noise(x*.23,u*17)
        const radius=r+(inner?-.58:.56)+.14*noise(x*.058,11*u)+.1*sin(6*arc)
        const y=sign*6.5+radius*cos(arc)+.26*sin(x*.08+sign)*smooth(Math.abs(x)/31)
        const z=7.04+radius*sin(arc)+.24*cos(x*.09+sign)
        positions.push(x,y,z)
        uv.push(u,end?2:inner?.28:1)
        const p=start+i*row+j,q=start+i*row+(j+1)%row
        if(i) indices.push(p-row,p,q,q,q-row,p-row)
        if((i===turns||i===0)&&j<along) {
          const back=start+i*row+row-j-1
          indices.push(p,q,back,q,back-1,back)
        }
      }
    }
    still.shade[0].rect(left,sign*6.5-4,right-left,8)
    still.shade[1].rect(left,sign*6.5-6,right-left,12)
  }
  const shape=new BufferGeometry()
  shape.setAttribute('position',new Float32BufferAttribute(positions,3))
  shape.setAttribute('uv',new Float32BufferAttribute(uv,2))
  shape.setIndex(indices)
  shape.computeVertexNormals()
  still.group.add(new Mesh(shape,bark))

  const tie=string(still,compact,false)
  for(const sign of [-1,1]){
    const loop:Vector3[]=[]
    for(const side of [1,-1]) for(let k=0;k<=14;k++){
      const a=(k/14-.5)*Math.PI
      loop.push(pt(.89*sign+.06*side*cos(a),side*(6.5+6.64*cos(a)),7.35+side*6.61*sin(a)))
    }
    tie(loop,.76,true)
  }
  tie([pt(-2,0,14),pt(-9,6,15),pt(-14,6,16),pt(-15,2,16),pt(-11,-.5,15),
    pt(0,-.1,14.7),pt(12,-5,14),pt(16,-4,15),pt(15,0,16),pt(10,2,16.5),pt(1,1,15.4)],.87,true)
  tie([pt(-16,-14,4),pt(-15,-12,10),pt(-12,-10,13),pt(-6,-7,14.5),pt(1,1,15.8),
    pt(0,2,14.4),pt(-1,1,14.6),pt(.2,-1,16),pt(1,0,16.3),pt(5,6,14.6),pt(11,9,13.4)],.91)
}

function chime(still: Still, compact:boolean) {
  // A turned, hollow brass bell with a wine enamel band. The reflected
  // room, hearth, narrow window and dark tabletop move over the brass.
  const gold=surface(`
    vec3 ray=reflect(-v,n);
    float patina=field(local.xy*1.5+local.z)-.5;
    float crest=ray.z+.024*patina;
    float ceiling=smoothstep(-.06,.46,crest);
    float ledge=1.-smoothstep(.03,.16,abs(crest+.18));
    float blaze=max(0.,dot(ray,key));
    float wall=max(0.,dot(ray,normalize(vec3(.83,.51,.11))));
    vec3 col=mix(vec3(.18,.052,.012),vec3(.92,.47,.093),ceiling);
    col+=vec3(.41,.197,.051)*(.56*sun+ledge*.73+pow(wall,6.)+.14*patina+.12*fleck);
    col+=vec3(.92,.63,.23)*(pow(blaze,6.)+1.25*pow(wall,21.));
    col*=.8+.2*smoothstep(-.62,.16,ray.x);
    float height=abs(local.y+5.1);
    float r=length(local.xz);
    float phase=atan(local.z,local.x)*(11./6.2831853);
    float spark=sqrt(2.*abs(fract(phase)-.5))+sqrt(height*.49);
    float enamel=(1.-smoothstep(2.15,2.34,height))*smoothstep(.89,1.04,spark);
    if (abs(local.x)<3.8 && local.z>0.) {
      vec2 uv = vec2(local.x,local.y+5.1)/4.1 + .5;
      enamel=(1.-smoothstep(2.15,2.34,height))*(1.-texture2D(mark,uv).a);
    }
    enamel*=1.-smoothstep(1.,1.3,st.y);
    enamel*=smoothstep(10.68,10.81,r);
    col=mix(col,vec3(.39,.012,.026)*(.38+sun)+col*.076,enamel*.97);
    col+=vec3(1.,.9,.54)*(.85*pow(blaze,50.)+.54*pow(wall,80.));
    float lip=(1.-smoothstep(-13.,-12.5,local.y))*smoothstep(13.,17.,r);
    float inside=smoothstep(1.,1.8,st.y)*(1.-lip);
    col*=mix(1.,.14+.51*smoothstep(8.,14.,-local.y),inside);
  `)
  gold.uniforms.mark={value:hallmark()}
  const bell=new Group()
  const profile=[
    [16.8,-13.2],[17.3,-14.2],[18.1,-14.42],[18.55,-14.3],[18.94,-13.8],[19,-13.1],
    [18.64,-12.49],[16.5,-11.8],[15.3,-11],[14.31,-10],[13.95,-9.58],[14.11,-9.2],
    [14,-8.89],[13.3,-8.79],[12.74,-8.2],[12.31,-7.53],[11.36,-5.18],[10.79,-2.69],
    [10.97,-2.46],[11.05,-2.14],[10.91,-1.92],[10.5,-1.83],[10.17,.7],[9.85,4.8],
    [9.56,6.95],[8.92,8.86],[7.61,10.64],[5.91,11.79],[4.08,12.42],[3.2,12.7],
    [3.35,13.2],[3.32,13.65],[2.97,14.2],[.01,14.22],[.01,11.5],[3.6,11.3],
    [6,10.23],[7.5,8.7],[8.57,6.2],[9,1.2],[9.43,-2.3],[10.3,-5.77],[11.8,-8.99],
    [13.47,-11.16],[16.8,-13.2],
  ]
  const shell=new LatheGeometry(profile.map(([r,y])=>new Vector2(r,y)),compact?52:80)
  // Select the interior by profile index, not by the view angle.
  const uv=shell.getAttribute('uv')
  for(let i=0;i<uv.count;i++) uv.setY(i,i%profile.length>=34?2:0)
  const eye=new Mesh(new TorusGeometry(4.32,.95,10,40),gold)
  eye.position.y=18
  const ball=new Mesh(new SphereGeometry(4.44,28,17),gold)
  ball.position.set(.5,-14.49,-4.5)
  const stem=new Mesh(new TubeGeometry(new CatmullRomCurve3([pt(0,12),pt(.29,1,-2),ball.position]),9,.77,8),gold)
  bell.add(new Mesh(shell,gold),ball,stem,eye)
  bell.rotation.order='ZXY'
  bell.rotation.set(-.421,0,-.74)
  bell.position.z=Math.max(...profile.map(([r,y])=>r*cos(.421)+y*sin(.421)))
  still.group.add(bell)
  const point=(x:number,y:number,z=0)=>bell.localToWorld(pt(x,y,z))
  // Project the skirt and shoulder, plus two narrow lines where they rest.
  for(const [i,r,y,z] of [[2,18.7,-12,0],[2,10.2,4,0],[1,14,-10,-7],
    [1,9,4,-4],[0,6,-13.7,-16],[0,4,8,-8]]){
    const path=still.shade[i]
    for(let k=0;k<36;k++){
      const a=tau*k/36
      const p=point(r*cos(a),y+(i?i===2?9:6:2)*sin(a),z)
      if(k) path.lineTo(p.x,p.y)
      else path.moveTo(p.x,p.y)
    }
    path.closePath()
  }
  const cord=string(still,compact,true)
  cord([point(0,18.7,2),point(0,19,-1),point(0,22,-1.99),point(0,26,.02),
    pt(36,22,1.56),pt(61,23,1.22),pt(68,16,1.61),pt(58,5,4.5),pt(44,-7,1.36),
    pt(25,-15,1.3),pt(20,-9,1.58),pt(29,-1,2.6),pt(41,-3,5),pt(64,-19,1.21),
    pt(72,-18,1.41),pt(73,-11,1.53),pt(65,1,1.37),pt(39,12,1.52),
    point(1,26,2.62),point(0,23,2.6)],1.14,true)
  cord([point(-2,24.51,1.2),point(0,25.1,3.24),point(2.38,25.4,2.8),point(3.1,26,.17),
    point(1,25.9,-.48),point(-1,25.5,-.43)],.89,true)
}

// A little fluted votive. The rim, melted beeswax and its sunken pool share
// a continuous profile. The wire wick and the teardrop are solids, too.
function votive(still: Still, compact:boolean) {
  const profile=[
    [.01,0],[14,0],[15.5,.42],[16.11,1.57],[16.4,3],[16.7,10],[16.8,11.7],
    [17.03,12.16],[16.79,12.54],[16.3,12.64],[15.94,12.28],[15.8,11.3],
    [15.68,10.57],[15.19,10.28],[13.57,10.32],[11.37,10.24],[9.72,9.97],
    [8.72,9.58],[7.69,8.75],[7.31,8.41],[6.6,8.29],[5,8.26],[.01,8.24],
  ]
  const cup=new LatheGeometry(profile.map(([r,z])=>new Vector2(r,z)),compact?90:150)
  const pos=cup.getAttribute('position')
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i), z=pos.getZ(i), j=i%profile.length
    const wave=cos(30*Math.atan2(x,z))
    if(j>=3&&j<=6){
      const flute=1+.02*wave
      pos.setXYZ(i,x*flute,pos.getY(i),z*flute)
    }else if(j>=12&&j<=19){
      pos.setY(i,pos.getY(i)+.19*noise(x*.24,z*.24))
    }
  }
  cup.computeVertexNormals()
  const wax=new Mesh(cup,surface(`
    float d=length(local.xz);
    float rolled=1.-smoothstep(.11,.29,abs(local.y-12.33));
    vec3 ray=reflect(-v,n);
    float gleam=pow(max(0.,dot(ray,key)),5.);
    vec3 col=vec3(.48,.168,.036)*(.39+sun+fleck*.14)
      +vec3(1.,.61,.13)*(.76*smoothstep(.09,.37,ray.z)+.6*gleam+.73*rolled);
    col+=vec3(1.,.83,.38)*pow(gloss,64.);
    if(st.y>.54){
      float hot=exp(-.016*d*d);
      float pool=1.-smoothstep(7.01,7.74,d);
      float vignet=smoothstep(12.9,16.,d);
      col=vec3(.82,.418,.143)+hot*vec3(.18,.19,.086)-vec3(.064,.212,.107)*pool;
      col*=1.-.47*vignet+.1*fleck+.31*pow(gloss,63.);
      col+=vec3(.2,.09,.024)*cos(3.*local.y)*smoothstep(8.,9.8,d);
    }
  `))
  wax.rotation.x=Math.PI/2
  const wick=new Mesh(new TubeGeometry(new CatmullRomCurve3([pt(0,0,8),pt(-.2,.08,10),pt(-.85,.44,13)]),
    8,.56,9),surface('vec3 col=vec3(.049,.014,.003)+vec3(.52,.064,.003)*st.x;'))
  const tear=new LatheGeometry([[.01,10.3],[1,10.8],[2,12.3],[2.22,14.7],[2,16.5],
    [1.27,19.5],[.8,21.3],[.32,23.19],[.01,24.6]].map(([r,z])=>new Vector2(r,z)),22)
  const flame=tear.getAttribute('position')
  for(let i=0;i<flame.count;i++){
    const z=flame.getY(i)
    flame.setX(i,flame.getX(i)-.19+.37*(z-14)+.61*sin(z*.59))
  }
  tear.computeVertexNormals()
  const fire=new Mesh(tear,surface(`
    float body=smoothstep(10.,17.,local.y);
    float hot=body*.39+.46*max(dot(n,v),0.);
    vec3 col=mix(vec3(1.,.39,.021),vec3(1.,1.,.94),smoothstep(.06,.76,hot));
  `))
  fire.rotation.x=Math.PI/2
  // Local spill on the table and a faint camera-facing halo at the wick.
  function glow(haze:boolean){
    const plane=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
      transparent:true,depthWrite:false,blending:AdditiveBlending,
      vertexShader:`
        varying vec2 offset;
        void main(){
          offset=position.xy;
          vec4 p=modelViewMatrix*vec4(0.,0.,${haze?'16.':'.04'},1.);
          ${haze?'p.xy+=offset*24.;':'p+=modelViewMatrix*vec4(offset*87.,0.,0.);'}
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec2 offset;
        void main(){
          float d=length(offset);
          float strength=${haze?'.83*exp(-5.5*d)':'smoothstep(.18,.34,d)*.28*exp(-4.8*d*d)'};
          gl_FragColor=vec4(1.,.31,.028,strength*(1.-smoothstep(.68,1.,d)));
          #include <colorspace_fragment>
        }`,
    }))
    plane.frustumCulled=false
    return plane
  }
  still.group.add(wax,wick,fire,glow(false),glow(true))
  still.shade[0].arc(0,0,15.8,0,tau)
  still.shade[1].arc(0,0,16.5,0,tau)
}

export function winterTable(compact:boolean) {
  const fruit=vignette(), spice=vignette(), brass=vignette(), candle=vignette()
  citrus(fruit,compact)
  cinnamon(spice,compact)
  chime(brass,compact)
  votive(candle,compact)
  function arrange(wide:boolean) {
    const paths=[new Path2D(),new Path2D(),new Path2D()]
    if(wide) {
      fruit.place(paths,-149,98,.04)
      spice.place(paths,-71,119,-.23,.94)
      brass.place(paths,-126,-57,.10,1,true)
      candle.place(paths,112,96,0,.88)
    } else {
      fruit.place(paths,-41,135,.14)
      spice.place(paths,39,129,-.32,.93)
      brass.place(paths,-70,-169,1.39,.78)
      candle.place(paths,70,-193,0,.92)
    }
    return paths
  }
  return {meshes:[fruit.group,spice.group,brass.group,candle.group],arrange}
}
