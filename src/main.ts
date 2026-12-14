import { Mesh, PerspectiveCamera, Scene, Vector2, WebGLRenderer } from 'three'
import { bake, type BakeQuality } from './bake.ts'
import type { Biscuit, Dough } from './recipe.ts'
import { measureRelief, shortbread } from './shortbread.ts'
import { studio } from './studio.ts'
import { lens } from './camera.ts'
import { tin, parchment } from './tin.ts'
import { delivery } from './delivery.ts'
import { nextFrame, wrap } from './unbox.ts'
import { tasting, type Baked } from './tasting.ts'

declare const __BISCUITS__: Biscuit[]

const canvas = document.querySelector('canvas')!
async function display() {
  const compact = matchMedia('(pointer: coarse)').matches ||
    Math.min(innerWidth, innerHeight) < 520 ||
    (navigator.hardwareConcurrency || 8) <= 4
  const quality: BakeQuality = compact ? { step: 0.225, rings: 7 } : { step: 0.175, rings: 9 }
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false })
  const scene = new Scene()
  // Keep enough depth precision for the silk tucked between the shadow
  // and the paper, even when fitting the whole scene on a narrow phone.
  const camera = new PerspectiveCamera(19, 1, 16, 4000)
  const doughs = new Map<Dough, ReturnType<typeof shortbread>>()
  const shapes: Vector2[][] = []
  const batch: Baked[] = []
  const pieces = __BISCUITS__
  const palette = [...new Set(pieces.map(p => p.dough))]
  const type = Promise.all([...document.fonts].map(face => face.load()))
  const { table, arrange } = studio(palette, compact)
  await type
  const box = tin()
  scene.add(box, table)
  // A camera bookmark is an explicit request to look inside.
  let opening = location.hash ? undefined : wrap(scene, pieces, camera, canvas, compact)
  let card: ReturnType<typeof delivery> | undefined
  let update: ReturnType<typeof lens> | undefined
  function resize() {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.setSize(innerWidth, innerHeight, false)
    camera.aspect = innerWidth / innerHeight
    camera.updateProjectionMatrix()
    arrange()
    card?.arrange()
    if (update) update()
    else if (opening) renderer.render(scene, opening.frame())
  }
  window.addEventListener('resize', resize)
  if (opening) {
    resize()
    opening.present()
    await nextFrame()
  }
  for (const recipe of pieces) {
    // Yield between biscuits so a tap on a still-baking tin isn't lost.
    await nextFrame()
    const { geometry, rim } = bake(recipe, quality)
    if (!doughs.has(recipe.dough)) {
      await nextFrame()
      doughs.set(recipe.dough, shortbread(recipe.dough, compact))
    }
    const mesh = new Mesh(geometry, doughs.get(recipe.dough)!)
    mesh.name = recipe.name
    const [x, y] = recipe.at
    mesh.position.set(x, -y, 0.015)
    mesh.rotation.z = recipe.turn
    scene.add(mesh)
    batch.push({ mesh, rim })
    const origin = new Vector2()
    const offset = new Vector2(x, -y)
    shapes.push(rim.map(p => p.clone().rotateAround(origin, recipe.turn).add(offset)))
  }
  box.add(...parchment(shapes, compact))
  function relief() {
    // Do not bake the temporary cover into the biscuits' occlusion map.
    table.visible = false
    if (opening) opening.group.visible = false
    measureRelief(renderer, scene, compact)
    if (opening) opening.group.visible = true
    table.visible = true
  }
  relief()
  await nextFrame()
  card = delivery(table, box, camera, canvas, paint)
  const tastingView = tasting(renderer, scene, camera, box, batch, () => !opening && !card?.isOpen())
  let pending = false
  function paint() {
    if (tastingView.active()) return tastingView.photograph()
    renderer.render(scene, opening?.frame(card) ?? camera)
    if (!opening) {
      canvas.dataset.view = location.hash.slice(1) || 'default'
      delete canvas.dataset.lid
    }
  }
  update = lens(camera, canvas, () => {
    if (pending) return
    pending = true
    requestAnimationFrame(() => {
      pending = false
      paint()
    })
  }, card, tastingView.tap)
  canvas.addEventListener('webglcontextrestored', () => { relief(); resize() })
  if (opening) {
    // Prepare the full scene while the lid still hides it. Do not resize
    // the drawing buffer between the last animated frame and the first still.
    card.arrange()
    update()
    await nextFrame()
    await opening.reveal(paint, card)
    opening = undefined
    paint()
  } else resize()
}
display().catch(error => {
  document.getElementById('unwrap')?.remove()
  const message = document.createElement('p')
  message.textContent = '曲奇没能出炉。请用支持 WebGL 2 的浏览器打开，并检查图形加速是否可用。'
  canvas.replaceWith(message)
  console.error(error)
})
