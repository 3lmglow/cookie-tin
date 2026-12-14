import { MathUtils, PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three'
import { cx, cy, radius, round } from './form.ts'
import type { delivery } from './delivery.ts'

const defaultView = { x: 0, y: 0, tilt: 25, yaw: -5, zoom: 1 }
const portraitView = { x: 0, y: 0, tilt: 17, yaw: 3, zoom: 1 }
const views: Record<string, typeof defaultView> = {
  front: { x: 0, y: 0, tilt: 0, yaw: 0, zoom: 1 },
  side: { x: 0, y: 0, tilt: 52, yaw: 14, zoom: 1 },
  macro: { x: 0, y: 0, tilt: 25, yaw: round ? 5 : -8, zoom: 2.2 },
}

export function lens(camera: PerspectiveCamera, canvas: HTMLCanvasElement, draw: () => void,
  card: ReturnType<typeof delivery>, tap: (x: number, y: number) => void) {
  const wide = () => innerWidth >= innerHeight * 1.1
  const start = () => {
    const name = location.hash.slice(1)
    if (Object.hasOwn(views, name)) return { ...views[name] }
    return { ...(wide() ? defaultView : portraitView) }
  }
  let pose = start()
  const { degToRad, clamp } = MathUtils
  // Project a rounded box (four corner centres plus the bend radius).
  // Keep the whole tin in the frame even when dragged onto a diagonal.
  function fitHeight(a: number, b: number, slope: number) {
    const c = Math.cos(b), s = Math.sin(b)
    const across = cx * Math.abs(c) + cy * Math.abs(s) + radius + 8.4
    const along = cx * Math.abs(s) + cy * Math.abs(c) + radius + 8.4
    const height = (along * Math.cos(a) + 14.4 * Math.sin(a)) * 2
    const depth = along * Math.sin(a) + 14.4 * Math.cos(a)
    return Math.max(round ? 195 : 206, height / .936, across * 2 / (.919 * camera.aspect)) + slope * depth
  }
  function position() {
    const { x, y, tilt, yaw, zoom } = pose
    const a = degToRad(tilt), b = degToRad(yaw)
    const target = new Vector3(x, y, 3)
    const slope = 2 * Math.tan(degToRad(camera.fov / 2))
    camera.position.set(Math.sin(b) * Math.sin(a), -Math.cos(b) * Math.sin(a), Math.cos(a))
    camera.up.set(-Math.sin(b), Math.cos(b), 0)
    let height = fitHeight(a, b, slope)
    if (location.hash !== '#macro') {
      // Project the silhouettes of both objects on the camera axes. Account
      // for the nearer corners growing in perspective before fitting them.
      const right = new Vector3(Math.cos(b), Math.sin(b), 0)
      const up = camera.position.clone().cross(right)
      const points: Vector3[] = []
      for (let i = 0; i < 48; i++) {
        const theta = i * Math.PI / 24
        const c = Math.cos(theta), s = Math.sin(theta)
        for (const z of [-19, 9]) points.push(new Vector3(
          cx * Math.sign(c) + (radius + 9) * c, cy * Math.sign(s) + (radius + 9) * s, z - 3))
      }
      for (const u of [-47, 47]) for (const v of [-32, 32])
        points.push(card.group.localToWorld(new Vector3(u, v, 1)).sub(new Vector3(0, 0, 3)))
      height = 0
      for (const axis of [right, up]) {
        const ratio = axis === right ? camera.aspect : 1
        const pad = .93 * ratio
        const edge = (direction: number) => Math.max(...points.map(p =>
          direction * p.dot(axis) + p.dot(camera.position) * slope * pad * .5))
        const hi = edge(1), lo = edge(-1)
        target.addScaledVector(axis, (hi - lo) / 2)
        height = Math.max(height, (hi + lo) / pad)
      }
    }
    camera.position.multiplyScalar(height / (zoom * slope)).add(target)
    camera.lookAt(target)
    camera.updateMatrixWorld()
  }
  function update() {
    position()
    draw()
  }
  function cancelTap() {
    window.clearTimeout(timer)
    down = undefined
  }
  function reset() { cancelTap(); pose = start(); update() }
  const plane = new Plane(new Vector3(0, 0, 1), -7)
  const ray = new Raycaster()
  const pointAt = (x: number, y: number) => {
    ray.setFromCamera(new Vector2(2 * x / innerWidth - 1, 1 - 2 * y / innerHeight), camera)
    return ray.ray.intersectPlane(plane, new Vector3())!
  }
  function zoomAt(from: Vector2, to: Vector2, ratio: number) {
    const before = pointAt(from.x, from.y)
    pose.zoom = clamp(pose.zoom * ratio, 1, 5)
    position()
    const after = pointAt(to.x, to.y)
    const reach = 1 - 1 / pose.zoom
    const dx = 224 * reach, dy = 207 * reach
    pose.x = clamp(pose.x + before.x - after.x, -dx, dx)
    pose.y = clamp(pose.y + before.y - after.y, -dy, dy)
    update()
  }
  const pointers = new Map<number, Vector2>()
  let down: Vector2 | undefined, timer = 0
  canvas.addEventListener('pointerdown', e => {
    cancelTap()
    if (!pointers.size && e.isPrimary && !e.button) down = new Vector2(e.clientX, e.clientY)
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new Vector2(e.clientX, e.clientY))
  })
  canvas.addEventListener('pointermove', e => {
    const previous = pointers.get(e.pointerId)
    if (!previous) return
    const current = new Vector2(e.clientX, e.clientY)
    if (down && current.distanceTo(down) <= 5) return
    down = undefined
    if (pointers.size === 1) {
      pose.yaw = clamp(pose.yaw + (previous.x - current.x) * 0.2, -52, 52)
      pose.tilt = clamp(pose.tilt + (previous.y - current.y) * 0.2, 0, 68)
      update()
    } else if (pointers.size === 2) {
      const other = [...pointers.values()].find(v => v !== previous)!
      const mid = (p: Vector2) => p.clone().lerp(other, 0.5)
      zoomAt(mid(previous), mid(current), current.distanceTo(other) / Math.max(1, previous.distanceTo(other)))
    }
    pointers.set(e.pointerId, current)
  })
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const)
    canvas.addEventListener(type, e => {
      if (!pointers.delete(e.pointerId)) return
      // Give a second tap a chance to reset the camera, and let the mail
      // handler consume a click on the envelope before doing a mesh pick.
      if (type === 'pointerup' && down && down.distanceTo(new Vector2(e.clientX,e.clientY)) <= 5)
        timer = window.setTimeout(() => tap(e.clientX, e.clientY), 270)
      down = undefined
    })
  canvas.addEventListener('dblclick', reset)
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !canvas.inert && !card.isOpen()) reset() })
  canvas.addEventListener('wheel', e => {
    e.preventDefault()
    cancelTap()
    const p = new Vector2(e.clientX, e.clientY)
    zoomAt(p, p, Math.exp(-e.deltaY * (e.deltaMode === 1 ? .055 : .0016)))
  }, { passive: false })
  window.addEventListener('hashchange', reset)
  let portrait = !wide()
  return () => {
    if (portrait === wide()) {
      pose = start()
      portrait = !portrait
    }
    update()
  }
}
