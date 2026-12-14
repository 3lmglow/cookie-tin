import {
  BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, Group, Mesh,
  PlaneGeometry, ShaderMaterial, Vector2,
} from 'three'
import { noise } from './noise.ts'
import { pack, round, cx as runX, cy as runY, radius } from './form.ts'
import { glazes, paleEnamel, panel } from './print.ts'

// Follows the steel cross section around the four straight runs and bends.
// Each station is [distance from biscuit board, elevation, finish].
type Station = [number, number, number]
export function sweep(profile: Station[], paper = false) {
  const points: number[] = [], normals: number[] = [], data: number[] = [], indices: number[] = []
  const loop: number[][] = []
  let distance = 0
  const add = (x: number, y: number, angle: number) => {
    const prev = loop.at(-1)
    if (prev) distance += Math.hypot(x - prev[0], y - prev[1])
    loop.push([x, y, Math.cos(angle), Math.sin(angle), distance])
  }
  // A round tin has a continuous curve with no repeated corner endpoints.
  if (round) {
    const count = paper ? 1400 : 520
    for (let i = 0; i <= count; i++) {
      const a = 2 * Math.PI * i / count
      add(radius * Math.cos(a), radius * Math.sin(a), a)
    }
  } else {
    for (let i = 0; i < 4; i++) {
      const cx = i === 0 || i === 3 ? runX : -runX, cy = i < 2 ? runY : -runY
      const start = Math.PI * i / 2
      for (let k = 0; k <= 40; k++) {
        const a = start + Math.PI * k / 80
        add(cx + radius * Math.cos(a), cy + radius * Math.sin(a), a)
      }
      const length = 2 * (i % 2 === 0 ? runX : runY)
      const angle = start + Math.PI / 2
      const count = paper ? length * 3 : 32
      for (let k = 1; k < count; k++) {
        add(cx + radius * Math.cos(angle) - length * k / count * Math.sin(angle),
          cy + radius * Math.sin(angle) + length * k / count * Math.cos(angle), angle)
      }
    }
    add(runX + radius, runY, 0)
  }
  const stride = loop.length
  for (let i = 0; i < profile.length; i++) {
    const [depth, z, finish] = profile[i]
    const [a, b] = profile[Math.max(0, i - 1)], [c, d] = profile[Math.min(i + 1, profile.length - 1)]
    const n = new Vector2(d - b, a - c).normalize()
    for (let j = 0; j < stride; j++) {
      const [x, y, nx, ny, s] = loop[j]
      const u = s / distance
      const pleat = paper ? Math.sin(u * 2 * Math.PI * 103) + .65 * Math.sin(u * 2 * Math.PI * 175) + .44 * noise(x, y) : 0
      const width = depth + pleat * .19 * z / 6
      points.push(x + width * nx, y + width * ny, z + (paper ? z * (.207 * noise(x * .14, y * .14) + .09 * pleat) : 0))
      normals.push(nx * n.x, ny * n.x, n.y)
      data.push(u, depth, finish, pleat)
      if (i > 0 && j > 0) {
        const p = i * stride + j
        indices.push(p - stride - 1, p - stride, p - 1, p - stride, p, p - 1)
      }
    }
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new Float32BufferAttribute(normals, 3))
  g.setAttribute('band', new Float32BufferAttribute(data, 4))
  g.setIndex(indices)
  return g
}

const vertex = `
  attribute vec4 band;
  varying vec3 pos, N;
  varying vec4 section;
  void main() {
    pos = position;
    N = normal;
    section = band;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  }
`
const grain = `
  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx)*vec3(.1031,.103,.0973));
    q += dot(q,q.yzx+33.33);
    return fract((q.x+q.y)*q.z);
  }
`
function metal() {
  // Printed lacquer (0), rolled champagne brass (1), food-contact satin steel (2).
  const profile: Station[] = [
    [2, -19.1, 1], [6.9, -19.1, 1], [7.7, -18.96, 1], [8.19, -18.5, 1], [8.38, -17.8, 1],
    [8.3, -17.35, 1], [7.84, -16.98, 1], [7.77, -16.89, 0], [7.79, -16.42, 0],
    [7.96, -16.03, 0], [8, 3.82, 0], [8.12, 4.05, 1], [8.24, 4.45, 1],
    [8.11, 4.8, 1], [7.83, 4.98, 0], [7.7, 5.36, 0], [7.7, 7.5, 0],
    [7.62, 7.94, 0], [7.41, 8.28, 0], [7.03, 8.44, 0], [6.9, 8.48, 1],
    [6.5, 8.49, 1], [6.44, 8.48, 0], [4.35, 8.4, 0], [4.28, 8.46, 1],
    [4.21, 8.84, 1], [4.04, 9.18, 1], [3.76, 9.42, 1], [3.39, 9.49, 1],
    [3.02, 9.4, 1], [2.75, 9.17, 1], [2.59, 8.82, 1], [2.63, 8.38, 1],
    [2.85, 8.05, 1], [3.21, 7.91, 1], [3.22, 7.84, 2], [3.22, -1, 2], [2.4, -2, 2],
  ]
  // On a square, the geometry starts where a corner meets a straight run.
  // Offset by half a bend so the signature centres on every face.
  const bend = Math.PI * radius / 2
  const offset = !round ? bend / (2 * (2 * runX + bend)) : 0
  const repeat = round ? 6 : 4
  const [lacquer, accent, foil] = glazes[pack.finish].map(rgb => new Color(rgb))
  const material = new ShaderMaterial({
    uniforms: {
      motif: { value: panel(pack) },
      lacquer: { value: lacquer }, accent: { value: accent }, foil: { value: foil },
    },
    vertexShader: vertex,
    fragmentShader: `
      varying vec3 pos, N;
      varying vec4 section;
      uniform sampler2D motif;
      uniform vec3 lacquer, accent, foil;
      ${grain}
      void main() {
        vec3 n=normalize(N), v=normalize(cameraPosition-pos);
        vec3 r=reflect(-v,n);
        float h=pos.z;
        float phase=section.x*6.2831853;
        float grain=(hash(floor(vec2(section.x*9100.,(h+section.y)*34.)))-.5);
        float glint=pow(max(0.,1.-abs(dot(v,n))),3.);
        float t=r.z*.78+r.x*.41+.08*sin(phase*5.);
        float sweep=.5+.5*cos(phase*8. + t*4.);
        float strip=exp(-pow(abs(t-.56)*7.,2.))+.75*exp(-pow(abs(t+.47)*11.,2.));
        float reflection=.7*r.x+.36*r.y+.003*pos.x+.12*sin(phase*6.);
        float panel=exp(-pow(abs(reflection+.43)*6.,2.))+.54*exp(-pow(abs(reflection-.71)*11.,2.));
        float light=.15+.35*sweep+.14*n.z+.19*dot(n,vec3(-.77,.49,.35))+.72*strip+.32*panel;
        vec3 gold=foil*light+vec3(.97,.88,.67)*(.17*glint+.21*strip);
        vec3 steel=vec3(.81,.765,.668)*light;
        vec3 pine=lacquer*(.94+.38*n.z+.58*sweep+.2*grain)*${paleEnamel(pack.finish) ? '.68' : '1.'}
                     +vec3(.11,.142,.127)*(.18*strip+.47*glint+.43*panel);
        float s=section.x*${repeat}.;
        vec2 ink=texture2D(motif,vec2(s-${offset.toFixed(6)},(h+16.6)/21.)).rg;
        if(h>3.6||h< -16.5) ink=vec2(0.);
        float stripe=1.-smoothstep(.08,.24+fwidth(h)*.45,min(abs(h+14.64),abs(h-2.09)));
        float gilded=max(stripe,ink.g);
        float trim=length(vec2((fract(s*${round ? 14 : 24}.)-.5)*6.,section.y-5.37));
        if(h>8.24) gilded=1.-smoothstep(.20,.33,trim);
        pine=mix(pine,accent,ink.r-ink.g);
        pine=mix(pine,gold*.91+.048,gilded);
        vec3 finish=section.z>1.55 ? steel : section.z>.48 ? gold : pine;
        float ao=smoothstep(-19.5,-12.,h)*.46+.54;
        if(section.z>1.55) ao*=.14+.86*smoothstep(2.,8.2,h);
        gl_FragColor=vec4(finish*ao*(1.+grain*.09),1.);
        #include <colorspace_fragment>
      }`,
  })
  return new Mesh(sweep(profile), material)
}

export function parchment(shapes: Vector2[][], compact = false) {
  // The joint contact shade belongs to the paper only. All biscuits remain meshes.
  const dim = compact ? 1024 : 1440
  const k = dim / 180
  const half = dim / 2
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = dim
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, dim, dim)
  ctx.fillStyle = 'black'
  const stamp = new Path2D()
  for (const shape of shapes) {
    stamp.moveTo(half + shape[0].x * k, half - shape[0].y * k)
    for (const p of shape) stamp.lineTo(half + p.x * k, half - p.y * k)
    stamp.closePath()
  }
  const s = dim / 1440
  for (const [blur, dx, alpha] of [[38, 16, .63], [14, 2, .76], [5, 1, .87]]) {
    ctx.shadowOffsetX = dx * s
    ctx.shadowOffsetY = dx * .73 * s
    ctx.shadowBlur = blur * s
    ctx.shadowColor = 'rgba(0,0,0,' + alpha + ')'
    ctx.fill(stamp)
  }
  const mat = new ShaderMaterial({
    uniforms: { shade: { value: new CanvasTexture(canvas) } },
    vertexShader: vertex,
    side: DoubleSide,
    fragmentShader: `
      varying vec3 pos,N;
      varying vec4 section;
      uniform sampler2D shade;
      ${grain}
      void main(){
        float light=texture2D(shade,pos.xy/180.+.5).r;
        vec2 q=abs(pos.xy)-vec2(${runX}.,${runY}.);
        float rim=length(max(q,0.))-${radius}.;
        if(rim>3.18) discard;
        float wrinkle=sin(3.*pos.x+pos.y*2.15+sin(pos.y*1.24))*.05+hash(floor(pos.xy*20.))*.1;
        light*=.68-.38*smoothstep(0.,3.,rim);
        if(pos.z>.01) light=(.37+.53*smoothstep(0.,6.,pos.z))*(.87+.19*section.w);
        vec3 paper=mix(vec3(.036,.014,.003),vec3(.983,.832,.59),light*light);
        gl_FragColor=vec4(paper*(.97+wrinkle),1.);
        #include <colorspace_fragment>
      }`,
  })
  const base = new PlaneGeometry(2 * (runX + radius + 4), 2 * (runY + radius + 4))
  base.setAttribute('band', new Float32BufferAttribute(new Float32Array(16), 4))
  const fold = sweep([[1.6, -.18, 0], [2.04, .38, 0], [2.31, 2, 0], [2.24, 5.4, 0]], true)
  const edge = new Mesh(fold, mat)
  const floor = new Mesh(base, mat)
  floor.position.z = -.025
  return [edge, floor]
}

export function tin() {
  const group = new Group()
  group.name = 'Enamel tin'
  group.add(metal())
  return group
}
