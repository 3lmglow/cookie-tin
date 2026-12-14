import {
  BufferGeometry, CanvasTexture, Color, DataTexture, Float32BufferAttribute, Group, IcosahedronGeometry,
  LinearFilter, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, PlaneGeometry, RepeatWrapping,
  ShaderMaterial, Vector2, Vector3, type Object3D,
} from 'three'
import { noise, random, clamp } from './noise.ts'
import { pack, round, cx, cy, radius, christmas } from './form.ts'
import { doughs, type Dough } from './recipe.ts'
import { winterSurface, winterTable } from '#winter-scene'

// Keep the clipped end of the bough inside the shadow atlas even at low angles.
const span = christmas ? 520 : 420

type Crumb = { x: number; y: number; r: number; colour: Color }
function crumbs(palette: Dough[]) {
  const next = random(908)
  const bits: Crumb[] = []
  const primary = doughs[palette[0] ?? 'butter']
  const secondary = doughs[palette[1] ?? palette[0] ?? 'butter']
  const tint = (d: typeof primary) => new Color(
    d.centre[0] * .75 + d.toast[0] * .25,
    d.centre[1] * .75 + d.toast[1] * .25,
    d.centre[2] * .75 + d.toast[2] * .25,
  )
  const a = tint(primary), b = tint(secondary)
  function pinch(x: number, y: number, colour: Color, count: number) {
    for (let i = 0; i < count; ++i) {
      const ang = 2 * next() * Math.PI, d = i ? 0.65 + next() ** 2 * 4 : 0
      const r = i ? .075 + next() ** 3 * .22 : .23 + next() * .21
      bits.push({ x: x + Math.sin(ang) * d, y: y + Math.cos(ang) * d, r, colour })
    }
  }
  pinch(!round ? -93 : -87.2, -48, a, 6)
  pinch(-64.6, -95.2, a, 4)
  pinch(76.7, -89, b, 5)
  pinch(!round ? 94 : 88, 48.9, b, 4)
  return bits
}

function scatter(bits: Crumb[]) {
  const shape = new IcosahedronGeometry(1, 1)
  const points = shape.getAttribute('position')
  const next = random(2102)
  const positions: number[] = [], colors: number[] = []
  const sun = new Vector3(-.66, .515, .543)
  const p = new Vector3()
  for (const { x, y, r, colour } of bits) {
    const a = next() * Math.PI
    for (let i = 0; i < points.count; i++) {
      p.fromBufferAttribute(points, i)
      const bump = 1 + noise(p.x + x, p.y + y + p.z) * .29 + noise(p.x * 5 + x, p.z * 5 + y) * .17
      const rad = r * bump
      const u = p.x * 1.38 * rad, v = p.y * rad
      positions.push(x + Math.cos(a) * u - Math.sin(a) * v, y + Math.cos(a) * v + Math.sin(a) * u, r * .82 + rad * p.z)
      const light = (.48 + .79 * Math.max(0, p.dot(sun))) * (.73 + .27 * p.z) * bump ** 1.4
      colors.push(colour.r * light, colour.g * light, colour.b * light)
    }
  }
  shape.dispose()
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return new Mesh(geometry, new MeshBasicMaterial({ vertexColors: true }))
}

// Layer projected silhouettes at increasing penumbra widths. The bake is
// world-space: it stays put while the camera moves.
function shade(shapes: Vector2[][], bits: Crumb[], compact: boolean, sprays: Path2D[] = []) {
  const paper = document.createElement('canvas')
  const dim = compact ? 768 : 1024
  const px = dim / span
  paper.width = paper.height = dim
  const ctx = paper.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, dim, dim)
  ctx.fillStyle = 'black'
  // Cast just the shadows of the raised ribbon, berries and needles.
  ctx.save()
  ctx.setTransform(px, 0, 0, -px, -dim / 2, dim / 2)
  for (const [i, path] of sprays.entries()) {
    const z = [1.6, 5.8, 12][i]
    ctx.shadowColor = 'rgba(0,0,0,' + [.66, .59, .53][i] + ')'
    ctx.shadowOffsetX = dim + z * .61 * px
    ctx.shadowOffsetY = z * .5 * px
    ctx.shadowBlur = z * .96 * px
    ctx.fill(path)
  }
  ctx.restore()
  const paths = shapes.map(shape => {
    const path = new Path2D()
    for (const p of shape) path.lineTo((p.x + span / 2) * px, (span / 2 - p.y) * px)
    path.closePath()
    return path
  })
  function layer(offset: number, blur: number, opacity: number) {
    ctx.shadowColor = 'rgba(0,0,0,' + opacity + ')'
    ctx.shadowOffsetX = offset * px
    ctx.shadowOffsetY = offset * px * 0.82
    ctx.shadowBlur = px * blur
    for (const path of paths) ctx.fill(path)
  }
  layer(15, 23, 0.27)
  layer(12, 12, 0.54)
  layer(4, 6, 0.63)
  layer(0, 3, 0.79)
  layer(0, 0.9, 0.79)
  ctx.shadowColor = 'rgba(0,0,0,.55)'
  for (const { x, y, r } of bits) {
    ctx.beginPath()
    ctx.arc((x + span / 2) * px, (span / 2 - y) * px, r * px * .86, 0, Math.PI * 2)
    ctx.shadowOffsetX = r * px * .62
    ctx.shadowOffsetY = r * px * .65
    ctx.shadowBlur = r * px
    ctx.fill()
  }
  return new CanvasTexture(paper)
}

// The same two-channel tile encodes either spun thread or non-woven pulp
// (fine surface relief + broader colour variation). No extra GPU texture.
function weave(compact: boolean) {
  const n = compact ? 256 : 384
  const scale = 512 / n
  const bytes = new Uint8Array(n * n * 4)
  const next = random(811)
  const rag = pack.paper === 'cotton' || pack.paper === 'sage'
  for (let y = 0, i = 0; y < n; y++) {
    const sy = y * scale
    for (let x = 0; x < n; x++, i += 4) {
      const sx = x * scale
      if (rag) {
        const knots = noise(.22 * sx, .22 * sy)
        const lint = noise(sx * .05, sy * .36 + knots * .17)
        bytes[i] = 255 * clamp(.5 + (next() - .5) * .56 + knots * .17 + lint * .14)
      } else {
        const u = (sx + 0.75 * noise(sx * 0.038, sy * 0.005)) * Math.PI / 8
        const v = (sy + 0.75 * noise(sx * 0.004, sy * 0.039)) * Math.PI / 8
        const fibers = Math.sin(u * 2) + Math.sin(v * 2) + Math.sin(u) * Math.cos(v)
        const slub = noise(0.017 * sx, 0.38 * sy) + noise(0.37 * sx, 0.018 * sy)
        bytes[i] = 255 * clamp(.5 + (next() - 0.5) * .41 + fibers * .06 + slub * .091)
      }
      bytes[i + 1] = 255 * clamp(.5 + noise(sx / 34, sy / 34) * .19 + noise(sx / 9, sy / 9) * .14)
      bytes[i + 2] = 128
      bytes[i + 3] = 255
    }
  }
  const fabric = new DataTexture(bytes, n, n)
  fabric.wrapS = fabric.wrapT = RepeatWrapping
  fabric.magFilter = LinearFilter
  fabric.minFilter = LinearMipmapLinearFilter
  fabric.generateMipmaps = true
  fabric.needsUpdate = true
  return fabric
}

// Compile just the chosen surface. The inked stripes follow the warp of
// the linen; paper has a soft raking light and no cloth folds.
function backdrop() {
  switch (pack.paper) {
    case 'christmas': return christmas ? winterSurface : ''
    case 'linen': return `
      vec2 flax = texture2D(fabric, p / 32.).rg - .5;
      float weave = .39*flax.x + .11*flax.y + .38*speckle;
      vec3 base = vec3(.782,.635,.469)*(window + fold + weave);`
    case 'stripe': return `
      float warp = p.x + .78*sin(p.y*.057) + thread.y*.18;
      float dist = abs(fract(warp/26.)-.5)*26.;
      float aa = max(.04, fwidth(warp)*.56);
      float central = 1. - smoothstep(2.5-aa,2.5+aa,dist);
      float hem = 1. - smoothstep(.31-aa,.31+aa,abs(dist-4.2));
      vec3 cotton = mix(vec3(.724,.814,.861),vec3(.181,.38,.58),.185*central+.32*hem);
      vec3 base = cotton*(window + fold + speckle);`
    case 'cotton':
    case 'sage': return `
      vec2 flocks = texture2D(fabric, p.yx/58.).rg - .5;
      float pulp = .45*speckle + .18*flocks.x + .06*flocks.y;
      float gleam = .042*sin(.044*p.x+.023*p.y+.21*sin(.072*p.y));
      vec3 base = ${pack.paper === 'sage' ? 'vec3(.444,.557,.434)' : 'vec3(.935,.849,.747)'}
                   * (.92*window + .08 + gleam + pulp);`
  }
}

// A tablet has room to the side of the letter instead of above the box.
type WinterTable = {
  meshes: Object3D[]
  arrange(wide: boolean, compactPortrait: boolean): Path2D[]
}
function tabletopLayout() {
  if (innerWidth >= innerHeight * 1.1) return 'wide'
  // The hand mirror needs enough room below the letter to clear the hint.
  const tall = pack.scene === 'sugarplum' ? .49 : .53
  return innerWidth > innerHeight * tall ? 'tablet' : 'tall'
}

export function studio(palette: Dough[], compact = false) {
  const outline = Array.from({ length: 192 }, (_, i) => {
    const a = i * Math.PI / 96, c = Math.cos(a), s = Math.sin(a)
    return new Vector2(Math.sign(c) * cx + (radius + 8) * c, Math.sign(s) * cy + (radius + 8) * s)
  })
  const bits = crumbs(palette)
  // A build-time switch keeps the seasonal meshes out of ordinary gifts.
  const decor: WinterTable | undefined = christmas ? winterTable(compact) : undefined
  let layout = tabletopLayout()
  const shadowMap = () => shade([outline], bits, compact, decor?.arrange(layout === 'wide', layout === 'tablet'))
  const shadows = { value: shadowMap() }
  function arrange() {
    const next = tabletopLayout()
    if (!decor || next === layout) return
    layout = next
    shadows.value.dispose()
    shadows.value = shadowMap()
  }
  const surface = new ShaderMaterial({
    uniforms: {
      shade: shadows,
      fabric: { value: weave(compact) },
      span: { value: span },
    },
    vertexShader: `
      varying vec2 xy;
      void main(){
        xy = position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 xy;
      uniform sampler2D shade, fabric;
      uniform float span;
      void main(){
        vec2 p = mat2(.97,.24,-.24,.97)*xy;
        float occlusion = texture2D(shade, xy / span + .5).r;
        occlusion=mix(occlusion,1.,smoothstep(.46,.5,max(abs(xy.x),abs(xy.y))/span));
        vec2 thread = texture2D(fabric,p/19.).rg - .5;
        float speckle = thread.x*.278 + thread.y*.105;
        float shift = p.x*.48 + p.y + 5.*sin(.037*p.x);
        float fold = sin(shift*.105)*.023 + sin(shift*.21)*.011;
        float window = 1. - .24 * smoothstep(78.,193.,length(xy + vec2(14.,-16.)))
                        - .19 * smoothstep(88.,164.,-p.x+p.y)
                        - .17 * smoothstep(83.,176.,p.x-p.y*.53)
                        - .10 * smoothstep(80.,127.,p.y+p.x*.33);
        ${backdrop()}
        vec3 light = mix(vec3(.068,.032,.015),vec3(1.),pow(occlusion,1.17));
        gl_FragColor = vec4(light * base, 1.);
        #include <colorspace_fragment>
      }`,
  })
  const group = new Group()
  group.add(new Mesh(new PlaneGeometry(4000, 4000), surface), scatter(bits))
  if (decor) group.add(...decor.meshes)
  group.position.z = -19.12
  return { table: group, arrange }
}
