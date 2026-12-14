import svgpath from 'svgpath'
import { CubicBezierCurve, QuadraticBezierCurve, Vector2 } from 'three'

export type Point = Vector2
export type Segment = [Point, Point]

// Only path data reaches the parser. No SVG document, CSS, href, image, or DOM.
export function lines(d: string, cutter = false): Segment[] {
  if (typeof d !== 'string' || d.length > 8192 || /[^\s0-9eE.,+\-MmLlHhVvCcSsQqTtZz]/.test(d))
    throw new Error('仅支持纯 SVG 路径数据（M L H V C S Q T Z，不含 A 弧段、标签或脚本）')
  const path = svgpath(d).abs().unshort()
  if (path.err || path.segments.length > 512)
    throw new Error('路径语法有误或指令段超过 512 段，请简化线条')
  const result: Segment[] = []
  let first: Point | undefined
  let from = new Vector2()
  let closed = false
  const line = (to: Point) => {
    if (from.distanceToSquared(to) > 1e-10) result.push([from, to])
    from = to
  }
  for (const s of path.segments) {
    if (s.some(v => typeof v === 'number' && (!Number.isFinite(v) || Math.abs(v) > 256)))
      throw new Error('路径坐标须为有限数字且绝对值不超过 256')
    if (s[0] === 'M') {
      if (cutter && first) throw new Error('刀模轮廓只能有一条闭合外环，不能包含孔洞或多段外环')
      first = from = new Vector2(s[1], s[2])
      closed = false
      continue
    }
    if (!first || closed) throw new Error('路径必须以 M 起点命令开始')
    switch (s[0]) {
      case 'L': line(new Vector2(s[1], s[2])); break
      case 'H': line(new Vector2(s[1], from.y)); break
      case 'V': line(new Vector2(from.x, s[1])); break
      case 'Q':
      case 'C': {
        const c = new Vector2(s[1], s[2])
        const b = new Vector2(s[3], s[4])
        const curve = s[0] === 'C'
          ? new CubicBezierCurve(from, c, b, new Vector2(s[5], s[6]))
          : new QuadraticBezierCurve(from, c, b)
        const n = Math.max(5, Math.ceil(curve.getLength() / 0.48))
        for (let i = 1; i <= n; ++i) line(curve.getPoint(i / n))
        break
      }
      case 'Z': case 'z': line(first); closed = true; break
      default: throw new Error('不支持的路径命令：' + s[0] + '（仅支持 M L H V C S Q T Z）')
    }
    if (result.length > 4096) throw new Error('曲线细分线段过多，请简化轮廓')
  }
  if (!result.length || (cutter && !closed)) throw new Error('刀模轮廓不能为空且必须以 Z 闭合')
  return result
}

function cross(a: Point, b: Point, c: Point) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
}

export function cutter(d: string, locate?: (p: Point) => [number, number]) {
  const segments = lines(d, true)
  let perimeter = 0, area = 0
  const distance = segments.map(([a, b]) => {
    const start = perimeter
    perimeter += a.distanceTo(b)
    area += a.cross(b)
    return start
  })
  if (perimeter > 550)
    throw new Error(`轮廓周长 ${perimeter.toFixed(0)} mm 超过上限 550 mm，请减小 size 或简化锯齿细节`)
  if (Math.abs(area) < 20)
    throw new Error('轮廓有效面积过小，请增大 size 或加宽图形')
  for (let i = 0; i < segments.length; i++) {
    const [a, b] = segments[i]
    for (let j = i + 2; j < segments.length; j++) {
      if (i === 0 && j === segments.length - 1) continue
      const [c, e] = segments[j]
      if (Math.max(a.x, b.x) < Math.min(c.x, e.x) || Math.min(a.x, b.x) > Math.max(c.x, e.x) ||
          Math.max(a.y, b.y) < Math.min(c.y, e.y) || Math.min(a.y, b.y) > Math.max(c.y, e.y)) continue
      if (cross(a, b, c) * cross(a, b, e) <= 0 && cross(c, e, a) * cross(c, e, b) <= 0)
        throw new Error('轮廓存在自交线段，请检查路径顺序避免交叉')
    }
  }
  // Even spacing gives the side walls a regular sampling density, including straight lines.
  const count = Math.ceil(perimeter / 0.256)
  const rim: Point[] = []
  let edge = 0
  for (let i = 0; i < count; i++) {
    const t = perimeter * i / count
    while (distance[edge + 1] <= t) edge++
    const [a, b] = segments[edge]
    const p = a.clone().lerp(b, (t - distance[edge]) / a.distanceTo(b))
    for (let j = 0; j < i; ++j) {
      if (Math.min(i - j, count - i + j) * perimeter / count > 3.7 && p.distanceToSquared(rim[j]) < 1.5 ** 2) {
        const [lx, ly] = locate ? locate(p) : [p.x, p.y]
        const space = locate ? '原图坐标' : '盒内坐标'
        throw new Error(`轮廓在${space} (${lx.toFixed(1)}, ${ly.toFixed(1)}) 附近过细或间距过窄（不足 1.5 mm），请简化局部线条或增大 size`)
      }
    }
    rim.push(p)
  }
  return area > 0 ? rim : rim.reverse()
}
