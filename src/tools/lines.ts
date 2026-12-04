/** Polyline clean-up and iso-contours. */

import { contours } from 'd3-contour'
import simplify from 'simplify-js'
import type { Pt } from './geometry'

/** Douglas-Peucker simplification of each polyline, `tol` in mm. Closed rings stay closed. */
export function simplifyLines(lines: Pt[][], tol: number): Pt[][] {
  if (tol <= 0) return lines
  return lines.map((l) => {
    if (l.length < 3) return l
    const closed = l[0][0] === l[l.length - 1][0] && l[0][1] === l[l.length - 1][1]
    const out = simplify(l.map(([x, y]) => ({ x, y })), tol, true).map((p): Pt => [p.x, p.y])
    if (closed && out.length && (out[0][0] !== out[out.length - 1][0] || out[0][1] !== out[out.length - 1][1])) {
      out.push(out[0])
    }
    return out
  })
}

/**
 * Closed rings (outer boundaries and holes) of the iso-contours of `grid` (row-major, w x h)
 * at each threshold. `toPage` maps grid indices (i, j; sample (i, j) sits at exactly i, j) to mm.
 */
export function contourLines(
  grid: ArrayLike<number>,
  w: number,
  h: number,
  thresholds: number[],
  toPage: (x: number, y: number) => Pt,
): Pt[][] {
  const out: Pt[][] = []
  const gen = contours().size([w, h]).smooth(true)
  for (const mp of gen.thresholds(thresholds)(grid as number[])) {
    for (const polygon of mp.coordinates) {
      for (const ring of polygon) out.push(ring.map(([x, y]) => toPage(x - 0.5, y - 0.5)))
    }
  }
  return out
}
