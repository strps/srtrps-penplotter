/** Hatch fills for convex polygons. */

import { rad, type Pt, type Seg } from './geometry'

/** Parallel lines `spacing` mm apart at `angleDeg`, clipped to the convex `poly`. */
export function hatch(poly: Pt[], spacing: number, angleDeg: number): Seg[] {
  if (poly.length < 3 || spacing <= 0) return []
  const c = Math.cos(rad(angleDeg))
  const s = Math.sin(rad(angleDeg))
  // rotate so the hatch lines are horizontal, scan, rotate back
  const r: Pt[] = poly.map(([x, y]) => [x * c + y * s, -x * s + y * c])
  let minY = Infinity
  let maxY = -Infinity
  for (const [, y] of r) {
    minY = Math.min(minY, y)
    maxY = Math.max(maxY, y)
  }

  const out: Seg[] = []
  for (let y = minY + spacing / 2; y < maxY; y += spacing) {
    let x0 = Infinity
    let x1 = -Infinity
    for (let i = 0; i < r.length; i++) {
      const p = r[i]
      const q = r[(i + 1) % r.length]
      if ((p[1] <= y && q[1] > y) || (q[1] <= y && p[1] > y)) {
        const x = p[0] + ((y - p[1]) * (q[0] - p[0])) / (q[1] - p[1])
        x0 = Math.min(x0, x)
        x1 = Math.max(x1, x)
      }
    }
    if (x1 > x0) out.push([[x0 * c - y * s, x0 * s + y * c], [x1 * c - y * s, x1 * s + y * c]])
  }
  return out
}

export function crossHatch(poly: Pt[], spacing: number, angleDeg: number): Seg[] {
  return [...hatch(poly, spacing, angleDeg), ...hatch(poly, spacing, angleDeg + 90)]
}

/** Map tone 0 (white) .. 1 (black) to hatch spacing; darker = denser. */
export function spacingForTone(tone: number, minSpacing = 0.4, maxSpacing = 4): number {
  const t = Math.min(Math.max(tone, 0), 1)
  return maxSpacing * Math.pow(minSpacing / maxSpacing, t)
}
