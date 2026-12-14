import { OrthographicCamera, RedFormat, ShaderMaterial, Vector3, WebGLRenderTarget, type Scene, type WebGLRenderer } from 'three'
import { crumb } from './grain.ts'
import { doughs, type Dough } from './recipe.ts'

// Height seen from above, used for soft self-shadow and inter-cookie occlusion.
// A single pass for the tin, not a light-space render per animation frame.
const halfWidth = 88
let relief: WebGLRenderTarget | undefined
function getRelief(compact: boolean) {
  if (!relief) {
    const dim = compact ? 1024 : 1536
    relief = new WebGLRenderTarget(dim, dim, { format: RedFormat })
  }
  return relief
}
const overhead = new OrthographicCamera(-halfWidth, halfWidth, 88, -88, 1, 30)
overhead.position.z = 20
const recordHeight = new ShaderMaterial({
  vertexShader: `
    varying float height;
    void main() {
      vec4 p = modelMatrix*vec4(position,1.);
      height = p.z/12.;
      gl_Position = projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader: 'varying float height; void main(){gl_FragColor = vec4(height,0.,0.,1.);}',
})

export function measureRelief(renderer: WebGLRenderer, scene: Scene, compact = false) {
  scene.overrideMaterial = recordHeight
  renderer.setRenderTarget(getRelief(compact))
  renderer.render(scene, overhead)
  renderer.setRenderTarget(null)
  scene.overrideMaterial = null
}

export function shortbread(kind: Dough, compact = false) {
  const recipe = doughs[kind]
  return new ShaderMaterial({
    uniforms: {
      biscuit: { value: new Vector3(...recipe.centre) },
      caramel: { value: new Vector3(...recipe.toast) },
      rough: { value: recipe.grain },
      leaf: { value: recipe.leaf },
      sesame: { value: kind === 'sesame' ? 1 : 0 },
      crumb: { value: crumb(kind, compact) },
      reliefMap: { value: getRelief(compact).texture },
      lift: { value: 0 },
      underside: { value: null },
      underFit: { value: new Vector3() },
    },
    vertexShader: `
      attribute vec4 baking;
      varying vec3 local, world, n;
      varying vec4 baked;
      void main() {
        local = position;
        world = (modelMatrix * vec4(position,1.)).xyz;
        n = normal;
        baked = baking;
        gl_Position = projectionMatrix * viewMatrix * vec4(world,1.);
      }
    `,
    fragmentShader: `
      varying vec3 local, world, n;
      varying vec4 baked;
      uniform mat4 modelMatrix;
      uniform vec3 biscuit, caramel;
      uniform float rough, leaf, sesame;
      uniform sampler2D crumb, reliefMap, underside;
      uniform vec3 underFit;
      uniform float lift;
      const vec3 key = vec3(-.663,.515,.543);
      const vec3 softbox = vec3(.57,.792,.22);
      float slope(vec2 offset, float r) {
        if (lift > .001) return 0.;
        vec2 uv = .5 + (world.xy + r*offset)/vec2(${halfWidth * 2}.,176.);
        return (texture2D(reliefMap,uv).r * 12. - world.z - .065) / r;
      }
      float horizon(float r) {
        vec2 axis = vec2(.79,-.613);
        vec2 tangent = vec2(.613,.79);
        vec4 h = vec4(slope(axis,r), slope(-axis,r), slope(tangent,r), slope(-tangent,r));
        return dot(smoothstep(.08,1.48,h),vec4(.25));
      }
      float blocker(float r) { return slope(vec2(-.79,.613),r); }
      void main(){
        vec3 N = normalize(n);
        vec3 w = pow(abs(N),vec3(4.));
        w /= max(.01, w.x + w.y + w.z);
        float back = (1.-smoothstep(.01,.42,local.z))*lift;
        float wall = baked.w*(1.-.88*back);
        float stamp = clamp(baked.y,0.,1.);
        float heat = baked.z;
        vec3 p = local / 24.;
        p.xy += .053 * sin(p.yx * 3.7 + p.xy * 1.8);
        // Z projection on the top; two vertical cuts only on the sides.
        vec4 a = texture2D(crumb,p.xy);
        vec4 b = texture2D(crumb,p.yz * vec2(.86,1.16));
        vec4 c = texture2D(crumb,p.xz * vec2(.86,1.16));
        vec2 detail = a.ba * w.z + b.ba * w.x + c.ba * w.y - .5;
        vec3 d = vec3(a.rg - .5,0.) * w.z + vec3(0., b.rg - .5) * w.x + vec3(c.r - .5,0.,c.g - .5) * w.y;
        // Fine flour in pores and rough torn sides, compressed punch floors.
        float micro = rough * (1. + wall*.95) * (1. - .54*stamp);
        vec4 flake = texture2D(crumb,vec2((p.x + p.y)*.39,p.z*2.3+heat*.033));
        d.z += wall * (flake.g-.5) * .65;
        detail.x += wall * (flake.b-.5) * 1.46;
        N = normalize(N + (d - N*dot(d,N)) * 2.7 * micro);
        N = normalize(mat3(modelMatrix)*N);
        vec3 V = normalize(cameraPosition - world);
        float crust = baked.x*(.68 + heat*.52 + .17*wall)
                    + .10 - heat*.29 + stamp*.51;
        float foot = 1. - smoothstep(.25,1.6,local.z);
        float brown = mix(crust + foot*.33, .52 + .34*heat + .25*(1.-abs(n.z)), back);
        vec3 albedo = mix(biscuit, caramel, clamp(brown,0.,1.));
        albedo += vec3(.94,.95,1.) * max(detail.y,0.) * .33;
        albedo += vec3(.14,.17,.08) * min(detail.y,0.) * (1.+leaf*2.);
        albedo *= 1. - sesame*.64*smoothstep(.1,.49,-detail.y);
        albedo *= 1. + max(-.32,detail.x) * (.78 + wall*.54 - stamp*.21);
        albedo = pow(max(albedo,vec3(.01)),vec3(2.2));

        // Broad, raking window light, warm bounce from the ground, cool rim.
        float L = dot(N,key);
        float obstruction = max(max(blocker(.38),blocker(.74)),max(blocker(1.2),blocker(2.3)));
        obstruction = max(obstruction,max(blocker(4.5),blocker(7.2)));
        float sunlight = 1. - .95 * smoothstep(.09,1.27,obstruction);
        float ao = horizon(.68)*.56 + horizon(1.55)*.26 + horizon(3.5)*.18;
        float window = max(0., (L+.21)/1.21);
        vec3 lighting = vec3(.334,.30,.282) + vec3(.072,.095,.136)*N.z;
        lighting += vec3(.94,.921,.883) * window * sunlight;
        lighting += vec3(.167,.183,.2) * max(0.,dot(N,softbox));
        lighting += vec3(.17,.13,.079) * wall;
        float sheen = pow(max(0.,dot(N,normalize(V + key))), 11.) * .014 * sunlight;
        sheen += pow(max(0.,dot(N,normalize(V + softbox))), 17.) * .013;
        float glint = max(detail.y,0.) * .041;
        vec3 outLight = albedo * lighting + (sheen+glint) * (.78+detail.x);
        // Occlusion remains in the valleys as the view or light changes.
        outLight *= 1. - smoothstep(.0,.74,stamp)*.362;
        outLight *= 1. - ao * .62;
        outLight *= mix(.50 + .50 * smoothstep(-.25,2.3,local.z), 1., lift);
        outLight *= 1. + min(0., detail.x) * .43;
        float shade = (.976 + .073 * sin((world.y-world.x)*.039)) *
                      (1. - .135*smoothstep(19.,50.,world.x*.46 - world.y));
        outLight *= mix(shade, 1., lift);
        if (back > .001) {
          vec2 uv = .5 + (local.xy - underFit.xy) * vec2(-1.,1.) * underFit.z;
          float ink = texture2D(underside,uv).a;
          // A toasted impression with a narrow lip towards the window.
          vec2 edge = vec2(-.0013,.0015);
          float bevel = texture2D(underside,uv+edge).a - texture2D(underside,uv-edge).a;
          outLight *= 1. - back*ink*.87;
          outLight += vec3(.22,.15,.084) * back * max(bevel,0.);
          outLight *= 1. + min(bevel,0.) * .37 * back;
        }
        gl_FragColor = vec4(max(vec3(0.),outLight),1.);
        #include <colorspace_fragment>
      }
    `,
  })
}
