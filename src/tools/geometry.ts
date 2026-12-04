/** 2D geometry in mm, y down. Hidden-line removal for segments vs convex shapes. */

export type Pt = [number, number]
export type Seg = [Pt, Pt]

export interface BBox {
  minX: number
  minY: number
  maxX: number
  maxY: number
}

export const rad = (deg: number) => (deg * Math.PI) / 180

export function bbox(pts: Pt[]): BBox {
  const box = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }
  for (const [x, y] of pts) {
    if (x < box.minX) box.minX = x
    if (y < box.minY) box.minY = y
    if (x > box.maxX) box.maxX = x
    if (y > box.maxY) box.maxY = y
  }
  return box
}

const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

/** Convex hull (monotone chain), counter-clockwise in math coordinates. */
export function convexHull(pts: Pt[]): Pt[] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  if (p.length < 3) return p
  const half = (list: Pt[]) => {
    const out: Pt[] = []
    for (const q of list) {
      while (out.length >= 2 && cross(out[out.length - 2], out[out.length - 1], q) <= 0) out.pop()
      out.push(q)
    }
    out.pop()
    return out
  }
  return [...half(p), ...half([...p].reverse())]
}

/** A convex polygon that hides whatever is behind it. */
export interface Occluder {
  poly: Pt[]
  box: BBox
  sign: number // orientation, so the inside test works for either winding
}

export function occluder(convexPoly: Pt[]): Occluder {
  let area = 0
  for (let i = 0; i < convexPoly.length; i++) {
    const [x0, y0] = convexPoly[i]
    const [x1, y1] = convexPoly[(i + 1) % convexPoly.length]
    area += x0 * y1 - x1 * y0
  }
  return { poly: convexPoly, box: bbox(convexPoly), sign: Math.sign(area) || 1 }
}

/** Range [t0, t1] of segment a→b that lies inside the occluder (Cyrus–Beck), or null. */
function insideRange(a: Pt, b: Pt, o: Occluder): [number, number] | null {
  const dx = b[0] - a[0]
  const dy = b[1] - a[1]
  let t0 = 0
  let t1 = 1
  const n = o.poly.length
  for (let i = 0; i < n; i++) {
    const p = o.poly[i]
    const q = o.poly[(i + 1) % n]
    const ex = q[0] - p[0]
    const ey = q[1] - p[1]
    const num = o.sign * (ex * (a[1] - p[1]) - ey * (a[0] - p[0]))
    const den = o.sign * (ex * dy - ey * dx)
    if (Math.abs(den) < 1e-12) {
      if (num < 0) return null
      continue
    }
    const t = -num / den
    if (den > 0) t0 = Math.max(t0, t)
    else t1 = Math.min(t1, t)
    if (t1 - t0 <= 1e-9) return null
  }
  return [t0, t1]
}

/** The parts of `seg` not covered by any occluder. */
export function subtract([a, b]: Seg, occluders: Occluder[]): Seg[] {
  const minX = Math.min(a[0], b[0])
  const maxX = Math.max(a[0], b[0])
  const minY = Math.min(a[1], b[1])
  const maxY = Math.max(a[1], b[1])

  const hidden: [number, number][] = []
  for (const o of occluders) {
    if (o.box.maxX < minX || o.box.minX > maxX || o.box.maxY < minY || o.box.minY > maxY) continue
    const r = insideRange(a, b, o)
    if (r) hidden.push(r)
  }
  if (!hidden.length) return [[a, b]]

  hidden.sort((r, s) => r[0] - s[0])
  const at = (t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
  const out: Seg[] = []
  let cursor = 0
  for (const [t0, t1] of hidden) {
    if (t0 > cursor + 1e-6) out.push([at(cursor), at(t0)])
    cursor = Math.max(cursor, t1)
  }
  if (cursor < 1 - 1e-6) out.push([at(cursor), b])
  return out
}
