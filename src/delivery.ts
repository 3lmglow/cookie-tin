import { Plane, Raycaster, Vector2, Vector3, type Group, type PerspectiveCamera } from 'three'
import { stationery } from './card.ts'
import { pack } from './form.ts'

// The card is a real object on the same table. The small reading view
// starts at the projected corners, including after a drag or pinch.
export function delivery(table: Group, tin: Group, camera: PerspectiveCamera, canvas: HTMLCanvasElement, redraw: () => void) {
  const mail = stationery(pack.card, pack.finish)
  const group = mail.group
  table.add(group)
  const w = 47, h = 32
  function arrange() {
    const side = innerWidth >= 1.1 * innerHeight
    // Leave the mirror room to the left of the letter on a dressing table.
    const portraitX = pack.scene === 'sugarplum' ? 27 : 5
    group.position.set(side ? -148 : portraitX, side ? 23 : -136, 0)
    group.rotation.z = side ? .17 : -.13
  }
  const ray = new Raycaster()
  const plane = new Plane(new Vector3(0, 0, 1))
  function hit(e: PointerEvent) {
    ray.setFromCamera(new Vector2(2 * e.clientX / innerWidth - 1, 1 - 2 * e.clientY / innerHeight), camera)
    plane.constant = -group.getWorldPosition(new Vector3()).z - 1.2
    const point = ray.ray.intersectPlane(plane, new Vector3())
    if (!point) return false
    const local = group.worldToLocal(point)
    return Math.abs(local.x) <= w && Math.abs(local.y) <= h && !ray.intersectObject(tin).length
  }
  function open() {
    const corners = [-w, w].flatMap(x => [-h, h].map(y =>
      group.localToWorld(new Vector3(x, y, 1)).project(camera)))
    const xs = corners.map(p => (1 + p.x) * innerWidth / 2), ys = corners.map(p => (1 - p.y) * innerHeight / 2)
    const reader = mail.open(new DOMRect(Math.min(...xs), Math.min(...ys),
      Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)))
    // The moving cover replaces the tabletop card, including its shadow.
    if (reader) {
      group.visible = false
      redraw()
      reader.addEventListener('close', () => {
        group.visible = !reader.open
        redraw()
      }, { once: true })
    }
  }
  canvas.setAttribute('aria-keyshortcuts', 'Enter Space')
  canvas.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); open() }
  })
  let start: PointerEvent | undefined, tapped = false
  canvas.addEventListener('pointerdown', e => {
    tapped = false
    start = e.isPrimary && e.button === 0 && hit(e) ? e : undefined
  })
  canvas.addEventListener('pointermove', e => {
    if (start && Math.hypot(start.clientX - e.clientX, start.clientY - e.clientY) > 6) start = undefined
    if (e.pointerType === 'mouse' && !e.buttons) canvas.style.cursor = hit(e) ? 'pointer' : ''
  })
  canvas.addEventListener('pointercancel', () => { start = undefined })
  canvas.addEventListener('pointerup', e => {
    tapped = start?.pointerId === e.pointerId && hit(e)
    start = undefined
  })
  // A touchscreen synthesizes a click after pointerup. If the modal opened
  // on pointerup, the same tap could immediately close it via its backdrop.
  canvas.addEventListener('click', () => {
    if (tapped) open()
    tapped = false
  })
  return { group, arrange, isOpen: mail.isOpen }
}
