import {
  Euler, Group, LinearMipmapLinearFilter, Mesh, PlaneGeometry, Quaternion, Raycaster,
  Scene, ShaderMaterial, Vector2, Vector3, WebGLRenderTarget,
  type BufferGeometry, type PerspectiveCamera, type WebGLRenderer,
} from 'three'
import { pack } from './form.ts'
import { underside } from './underside.ts'
import './tasting.css'

export type Baked = { mesh: Mesh<BufferGeometry, ShaderMaterial>; rim: Vector2[] }

// Photograph the table once per pickup, with the selected biscuit absent.
// Its mip levels give a soft focus pull without a second WebGL context or
// redrawing a million triangles at every frame of the turn.
function tableFocus() {
  const plate = new WebGLRenderTarget(1, 1, {
    generateMipmaps: true, minFilter: LinearMipmapLinearFilter,
  })
  const mat = new ShaderMaterial({
    depthTest: false, depthWrite: false,
    uniforms: { photo: { value: plate.texture }, amount: { value: 0 } },
    vertexShader: `
      varying vec2 st;
      void main() { st = uv; gl_Position = vec4(position.xy,0.,1.); }
    `,
    fragmentShader: `
      varying vec2 st;
      uniform sampler2D photo;
      uniform float amount;
      void main() {
        vec3 paper = textureLod(photo,st,amount*3.65).rgb;
        vec2 r = st - vec2(.52,.45);
        float vignette = smoothstep(.01,.48,dot(r,r));
        vec3 shade = paper*(.22-.17*vignette)+vec3(.013,.008,.005);
        gl_FragColor = vec4(mix(paper,shade,amount),1.);
        #include <colorspace_fragment>
      }`,
  })
  const background = new Mesh(new PlaneGeometry(2, 2), mat)
  background.renderOrder = -1
  background.frustumCulled = false
  const studio = new Scene()
  studio.add(background)
  return { plate, studio, amount: mat.uniforms.amount }
}

export function tasting(renderer: WebGLRenderer, table: Scene, camera: PerspectiveCamera,
  tin: Group, batch: Baked[], available: () => boolean) {
  const canvas = renderer.domElement
  const dialog = document.querySelector<HTMLDialogElement>('#tasting')!
  const caption = dialog.querySelector<HTMLOutputElement>('output')!
  const flip = dialog.querySelector<HTMLButtonElement>('#flip')!
  const replace = dialog.querySelector<HTMLButtonElement>('#replace')!
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const ray = new Raycaster()
  const { plate, studio, amount } = tableFocus()
  const pivot = new Group()
  studio.add(pivot)
  const meshes = batch.map(b => b.mesh)
  let current = -1, lift = 0, yaw = 0, pitch = 0, frame = 0
  let keyboard = false
  let held: ReturnType<typeof prepare> | undefined
  let drag: { id: number; x: number; y: number; angle: number; moved: boolean } | undefined

  function aim(x: number, y: number) {
    ray.setFromCamera(new Vector2(2*x/innerWidth - 1, 1 - 2*y/innerHeight), camera)
  }

  function prepare(index: number) {
    const { mesh, rim } = batch[index]
    const geometry = mesh.geometry
    if (!geometry.boundingBox) geometry.computeBoundingBox()
    const centre = geometry.boundingBox!.getCenter(new Vector3())
    const size = geometry.boundingBox!.getSize(new Vector3())
    const span = Math.max(size.x, size.y)
    const secret = pack.secrets[index]
    const { texture, letterSize } = underside(rim, new Vector2(centre.x, centre.y), span, secret)
    const copy = new Mesh(geometry, mesh.material)
    copy.position.copy(centre).negate()
    pivot.add(copy)
    const origin = mesh.localToWorld(centre)
    mesh.visible = false
    return { mesh, copy, size, origin, secret, texture, letterSize, span }
  }

  function draw() {
    if (!held) return
    const { size, copy, mesh, span, origin, letterSize, texture } = held
    const slope = 2 * Math.tan(camera.fov * Math.PI / 360)
    const screenHeight = Math.max(size.y/.60, Math.hypot(size.x,size.z)/(.79*camera.aspect), span*.92)
    const depth = screenHeight / slope + size.z/2
    const target = camera.localToWorld(new Vector3(0,screenHeight*.048,-depth))
    pivot.position.lerpVectors(origin,target,lift)
    const turn = new Quaternion().setFromEuler(new Euler(pitch,yaw,0))
    pivot.quaternion.copy(mesh.quaternion).slerp(camera.quaternion.clone().multiply(turn),lift)
    amount.value = lift
    caption.classList.toggle('small-type',letterSize*span*innerHeight/screenHeight < 16)
    // The close-up borrows its original geometry and dough. Never leave
    // back-print uniforms on the other cookies of that flavour.
    const u = copy.material.uniforms
    u.underFit.value.set(-copy.position.x,-copy.position.y,1/span)
    u.underside.value = texture
    u.lift.value = lift
    renderer.render(studio,camera)
    u.lift.value = 0
    u.underside.value = null
  }

  function photograph() {
    const pixels = renderer.getDrawingBufferSize(new Vector2())
    const scale = Math.min(1, 1920 / Math.max(pixels.x,pixels.y))
    plate.setSize(Math.round(pixels.x*scale), Math.round(pixels.y*scale))
    renderer.setRenderTarget(plate)
    renderer.render(table,camera)
    renderer.setRenderTarget(null)
    draw()
  }
  function finish() {
    if (!held) return
    held.mesh.visible = true
    held.texture.dispose()
    held = undefined
    pivot.clear()
    plate.dispose()
    renderer.render(table,camera)
    canvas.inert = false
    dialog.close()
    if (keyboard) canvas.focus({ preventScroll: true })
    else canvas.blur()
    delete dialog.dataset.face
    delete dialog.dataset.piece
  }

  function animate(toLift: number, toYaw: number) {
    cancelAnimationFrame(frame)
    drag = undefined
    caption.textContent = ''
    dialog.dataset.face = toLift ? 'moving' : 'returning'
    const a = lift, b = yaw, c = pitch
    const start = performance.now()
    const ms = reduced.matches ? 0 : (a !== toLift ? 435 : Math.abs(b-toYaw) > 1 ? 395 : 195)
    function tick(time: number) {
      if (!held) return
      const t = ms ? Math.min(1,Math.max(0,(time-start)/ms)) : 1
      const f = t*t*(3-2*t)
      lift = a + (toLift-a)*f
      yaw = b + (toYaw-b)*f
      pitch = c * (1-f)
      draw()
      if (t < 1) { frame = requestAnimationFrame(tick); return }
      frame = 0
      if (!toLift) { finish(); return }
      const back = Math.cos(yaw) < 0
      dialog.dataset.face = back ? 'back' : 'front'
      caption.textContent = back ? held.secret ?? '' : ''
    }
    if (ms) frame = requestAnimationFrame(tick)
    else tick(start)
  }

  function pick(index: number, byKey = false) {
    if (held || !available() || canvas.inert || !canvas.dataset.view) return
    keyboard = byKey
    held = prepare(index)
    current = index
    canvas.inert = true
    dialog.dataset.piece = String(index+1)
    dialog.showModal()
    lift = yaw = pitch = 0
    photograph()
    animate(1,0)
  }
  function tap(x: number, y: number) {
    if (held || !available()) return
    aim(x,y)
    const hit = ray.intersectObjects(meshes,false)[0]
    if (!hit || ray.intersectObject(tin)[0]?.distance < hit.distance) return
    pick(meshes.indexOf(hit.object as typeof meshes[number]))
  }
  function putBack() {
    if (held && dialog.dataset.face !== 'returning') animate(0,0)
  }
  function turn() {
    if (held && !frame) animate(1,Math.cos(yaw) < 0 ? 0 : Math.PI)
  }

  flip.addEventListener('click',turn)
  replace.addEventListener('click',putBack)
  dialog.addEventListener('cancel',e => { e.preventDefault(); putBack() })
  dialog.addEventListener('pointerdown',e => {
    if (!held || e.target !== dialog || e.button || !e.isPrimary || frame) return
    dialog.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, angle: yaw, moved: false }
  })
  dialog.addEventListener('pointermove',e => {
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y
    if (Math.hypot(dx,dy) < 5 && !drag.moved) return
    drag.moved = true
    caption.textContent = ''
    dialog.dataset.face = 'turning'
    const unit = Math.min(innerWidth,innerHeight)
    yaw = drag.angle + dx * 5.6/unit
    pitch = Math.max(-.93,Math.min(.93,dy * 4/unit))
    draw()
  })
  function release(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId || !held) return
    const { moved } = drag
    drag = undefined
    if (moved) { animate(1,Math.round(yaw/Math.PI)*Math.PI); return }
    if (e.type !== 'pointerup') return
    aim(e.clientX,e.clientY)
    if (ray.intersectObject(held.copy).length) turn()
    else putBack()
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture'] as const)
    dialog.addEventListener(type,release)
  canvas.addEventListener('keydown',e => {
    if (e.repeat || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return
    e.preventDefault()
    const step = e.key === 'ArrowRight' ? 1 : -1
    const from = current < 0 && step < 0 ? 0 : current
    pick((from + step + batch.length) % batch.length, true)
  })
  return { tap, photograph, active: () => !!held }
}
