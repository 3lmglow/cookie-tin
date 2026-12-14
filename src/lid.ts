import {
  Color, DoubleSide, Float32BufferAttribute, Group, MathUtils, Mesh, PlaneGeometry, ShaderMaterial,
} from 'three'
import { cx, cy, radius, pack } from './form.ts'
import type { Biscuit } from './recipe.ts'
import { lidArt } from './lid-art.ts'
import { glazes, paleEnamel } from './print.ts'
import { sweep } from './tin.ts'

const boundary = `
  float edge(vec2 pos){
    vec2 q=abs(pos)-vec2(${cx}.,${cy}.);
    return length(max(q,0.))+min(max(q.x,q.y),0.)-${radius}.;
  }
`

export function lid(pieces: Biscuit[], compact = false) {
  const art = lidArt(pieces[pack.hero], compact)
  const finish = pack.finish
  const light = paleEnamel(finish)
  const [enamel, accent, gold] = glazes[finish].map(c => new Color(c))
  const face = new ShaderMaterial({
    side: DoubleSide,
    uniforms: {
      art: { value: art }, enamel: { value: enamel }, accent: { value: accent }, gold: { value: gold },
    },
    vertexShader: `
      attribute vec4 band;
      varying vec3 point, world, N;
      varying float metal;
      void main() {
        point=position;
        world=(modelMatrix*vec4(position,1.)).xyz;
        N=mat3(modelMatrix)*normal;
        metal=band.z;
        gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
      }`,
    fragmentShader: `
      uniform sampler2D art;
      uniform vec3 enamel, accent, gold;
      varying vec3 point, world, N;
      varying float metal;
      ${boundary}
      void main() {
        float d=edge(point.xy);
        if (metal<-.5 && d>6.22) discard;
        vec2 uv=point.xy/192.+.5;
        vec3 pigment=texture2D(art,uv).rgb;
        vec2 cell=floor(point.xy*23.);
        vec3 seed=fract(vec3(cell.xyx)*vec3(.1031,.103,.0973));
        seed+=dot(seed,seed.yzx+33.33);
        float grain=fract((seed.x+seed.y)*seed.z)-.5;
        vec3 n=normalize(N);
        vec3 eye=normalize(cameraPosition-world);
        vec3 ray=reflect(-eye,n);
        float window=.5+.5*sin(2.5*ray.x+1.6*ray.y-.024*point.x+.011*point.y);
        float band=.62*ray.y+ray.x+.008*point.x-.005*point.y;
        float gleam=exp(-pow(abs(band-.10)*6.,2.))+.54*exp(-pow(abs(band+.74)*11.,2.));
        float foil=metal<-.5 ? pigment.r : smoothstep(.22,.8,metal);
        float relief=clamp((dFdx(foil)-dFdy(foil))*.46,-.4,.34);
        float sun=dot(n,vec3(-.58,.48,.66));
        float grazing=pow(1.-abs(dot(eye,n)),3.);
        vec3 leaf=${finish === 'rose' ? 'vec3(1.,.879,.745)' : 'mix(accent,enamel,.18)'};
        vec3 milk=${finish === 'rose' ? 'accent' : light ? 'vec3(.026,.064,.118)' : 'vec3(1.,.85,.57)'};
        vec3 base=metal<-.5?mix(mix(enamel,leaf,pigment.g),milk,pigment.b):enamel;
        vec3 berry=${finish === 'rose' ? 'vec3(.72,.135,.24)' : finish === 'violet' ? 'vec3(.62,.4,.76)' : 'vec3(.62,.081,.049)'};
        base=mix(base,berry,pigment.b*pigment.g);
        base*=.78+.31*sun+.15*window+.08*grain-.14*smoothstep(50.,85.,length(point.xy));
        base+=vec3(.84,.91,.98)*(.013+.037*gleam+.075*grazing);
        float bevel=.45+.49*max(sun,0.)+.27*cos(band*8.)+.67*gleam;
        float shine=(metal < -.5 ? .76+.46*window+.4*gleam : bevel)+grain*.19+relief;
        vec3 gild=gold*shine+vec3(1.,.83,.62)*(.23*gleam+.19*grazing);
        if (metal<-.5) gild*=${finish === 'rose' ? '.375' : light ? '.51' : '1.'};
        vec3 colour=mix(base,gild,foil)+relief*.082;
        gl_FragColor=vec4(colour,1.);
        #include <colorspace_fragment>
      }`,
  })
  // Rolled skirt fits over the 8.24 mm lip. Raised beads catch the light on
  // either side of the shallow recess holding the registered print.
  const rolled = sweep([
    [8.46, 4.43, 1], [8.8, 4.14, 1], [9.38, 4.19, 1], [9.68, 4.58, 1],
    [9.7, 4.86, 1], [9.48, 5.22, 1], [9.13, 5.38, 0], [9.10, 6.17, 0],
    [9.1, 6.29, 1], [9.1, 6.63, 1], [9.1, 6.76, 0], [9.10, 11.68, 0],
    [9.08, 11.82, 1], [9.08, 12.14, 1], [9.07, 12.25, 0], [9.02, 13.41, 0],
    [8.82, 14.12, 0], [8.5, 14.58, 1], [8.06, 14.92, 1], [7.54, 15.07, 1],
    [7.14, 15.02, 1], [6.86, 14.83, 1], [6.63, 14.41, 0], [6.27, 14.22, 0], [5.98, 14.2, 0],
  ])
  const top = new PlaneGeometry((cx + radius + 6.3) * 2, (cy + radius + 6.3) * 2)
  top.translate(0, 0, 14.2)
  top.setAttribute('band', new Float32BufferAttribute([0, 0, -1, 0, 0, 0, -1, 0, 0, 0, -1, 0, 0, 0, -1, 0], 4))
  const cap = new Group()
  cap.add(new Mesh(rolled, face), new Mesh(top, face))

  // A projected, broadening penumbra travels over the real cookies as the
  // cover clears them. Only this transient layer is blended.
  const shade = new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { lift: { value: 0 } },
    vertexShader: `
      varying vec2 xy;
      void main(){
        xy=position.xy;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec2 xy;
      uniform float lift;
      ${boundary}
      void main(){
        float shadow=1.-smoothstep(-6.-lift*24.,12.+lift*32.,edge(xy));
        gl_FragColor=vec4(.09,.038,.016,shadow*(.75-.68*lift));
        #include <colorspace_fragment>
      }`,
  })
  const shadow = new Mesh(new PlaneGeometry(275, 275), shade)
  const group = new Group()
  group.add(cap, shadow)
  const smooth = MathUtils.smoothstep
  function pose(t: number) {
    const rise = smooth(t, 0, .45), tilt = smooth(t, .15, .78), away = smooth(t, .27, .99)
    cap.position.set(208 * away, 269 * away, 27 * rise + 38 * tilt)
    cap.rotation.set(-.4 * tilt, .19 * tilt, -.32 * away + .038 * rise)
    shadow.position.set(cap.position.x + 26 * tilt, cap.position.y - 17 * tilt, 9.58)
    shadow.rotation.z = cap.rotation.z
    shade.uniforms.lift.value = .5 * rise + .5 * tilt
  }
  function dispose() {
    group.removeFromParent()
    for (const g of [top, rolled, shadow.geometry]) g.dispose()
    face.dispose()
    shade.dispose()
    art.dispose()
  }
  return { group, pose, dispose }
}
