import { MathUtils, PerspectiveCamera, Scene, Vector3 } from 'three'
import type { delivery } from './delivery.ts'
import type { Biscuit } from './recipe.ts'
import { pack, round } from './form.ts'
import { lid } from './lid.ts'

export const nextFrame = () => new Promise<number>(resolve => requestAnimationFrame(resolve))

// The presentation owns input only until the lid clears. The ordinary camera
// stays at the final composition so the handoff has no jump or pose to reset.
export function wrap(scene: Scene, pieces: Biscuit[], camera: PerspectiveCamera,
  canvas: HTMLCanvasElement, compact = false) {
  const cover = lid(pieces, compact)
  scene.add(cover.group)
  const preview = camera.clone()
  const button = document.querySelector<HTMLButtonElement>('#unwrap')!
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  canvas.inert = true
  let time = 0, baked = false, keyboard = false
  let request: () => void
  const tap = new Promise<void>(resolve => { request = resolve })
  const input = new AbortController()
  function accept() {
    input.abort()
    if (!baked) {
      button.setAttribute('aria-busy', 'true')
      button.querySelector('span')!.textContent = '正在装盒'
    }
    request()
  }
  button.addEventListener('click', accept, { signal: input.signal })
  window.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      keyboard = true
      accept()
    }
  }, { signal: input.signal })
  window.addEventListener('hashchange', accept, { signal: input.signal })

  function frame(card?: ReturnType<typeof delivery>) {
    const t = MathUtils.smootherstep(time, .06, 1)
    // Frame the larger hand mirror before there is a letter to guide
    // the camera. Leave the original centred shot for the other tables.
    const dressing = pack.scene === 'sugarplum'
    const wide = camera.aspect >= 1.1
    const height = Math.max(dressing && !wide ? 299 : 237,
      (dressing && wide ? 322 : round ? 206 : 223) / camera.aspect)
    const tilt = .39, yaw = -.084
    const target = new Vector3(0, -height * .068, 0)
    if (dressing && wide) target.x = Math.min(0, height * camera.aspect / 2 - 211)
    if (dressing && !wide) target.y = Math.min(target.y, height / 2 - 203)
    preview.copy(camera)
    preview.position.set(Math.sin(yaw) * Math.sin(tilt), -Math.cos(yaw) * Math.sin(tilt), Math.cos(tilt))
    preview.position.multiplyScalar(height / (2 * Math.tan(camera.fov * Math.PI / 360))).add(target)
    preview.up.set(-Math.sin(yaw), Math.cos(yaw), 0)
    preview.lookAt(target)
    preview.position.lerp(camera.position, t)
    preview.quaternion.slerp(camera.quaternion, t)
    cover.pose(time)
    if (card?.group) {
      card.group.visible = time > .24
      if (card.group.visible) {
        card.arrange()
        card.group.position.multiplyScalar(MathUtils.smootherstep(time, .24, .95))
      }
    }
    return preview
  }
  function present() {
    button.hidden = false
    canvas.dataset.lid = 'closed'
  }
  async function reveal(paint: () => void, card: ReturnType<typeof delivery>) {
    baked = true
    await tap
    button.removeAttribute('aria-busy')
    canvas.dataset.lid = 'lifting'
    if (!reduce.matches && !location.hash) {
      const start = await nextFrame()
      do {
        time = Math.min(1, ((await nextFrame()) - start) / 1460)
        paint()
      } while (time < 1)
    }
    cover.dispose()
    card.arrange()
    card.group.visible = true
    button.remove()
    canvas.inert = false
    if (keyboard) canvas.focus({ preventScroll: true })
  }
  return { frame, present, reveal, group: cover.group }
}
