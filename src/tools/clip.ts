/** Polygon booleans, offsets and clipping on top of clipper2 (double API, 3 decimals = micrometres). */

import { ClipType, EndType, FillRule, JoinType, Clipper, ClipperD, type PathD, type PathsD } from 'clipper2-ts'
import { rad, type Pt } from './geometry'

export type Poly = Pt[]
export type Join = 'round' | 'miter' | 'square'

const PRECISION = 3
const JOIN = { round: JoinType.Round, miter: JoinType.Miter, square: JoinType.Square }

export const toPath = (pts: Pt[]): PathD => pts.map(([x, y]) => ({ x, y }))
export const fromPath = (path: PathD): Pt[] => path.map(({ x, y }): Pt => [x, y])
export const toPaths = (polys: Pt[][]): PathsD => polys.map(toPath)
export const fromPaths = (paths: PathsD): Pt[][] => paths.map(fromPath)

/** Grow (delta > 0) or shrink (delta < 0) closed polygons. Shrinking can return fewer or no polygons. */
export function offset(polys: Poly[], delta: number, join: Join = 'round'): Poly[] {
  if (!polys.length) return []
  return fromPaths(Clipper.inflatePathsD(toPaths(polys), delta, JOIN[join], EndType.Polygon, 2, PRECISION))
}

/** Union of polygons (non-zero fill), holes preserved. */
export function union(polys: Poly[]): Poly[] {
  if (!polys.length) return []
  return fromPaths(Clipper.unionD(toPaths(polys), FillRule.NonZero))
}

/** Intersection of two polygon sets. */
export function intersect(a: Poly[], b: Poly[]): Poly[] {
  if (!a.length || !b.length) return []
  return fromPaths(Clipper.intersectD(toPaths(a), toPaths(b), FillRule.NonZero, PRECISION))
}

/** Open polylines clipped to the inside of `polys` (even-odd, so holes cut lines out). */
export function clipLines(lines: Pt[][], polys: Poly[]): Pt[][] {
  if (!lines.length || !polys.length) return []
  const c = new ClipperD(PRECISION)
  c.addOpenSubjectPaths(toPaths(lines))
  c.addClipPaths(toPaths(polys))
  const closed: PathsD = []
  const open: PathsD = []
  c.execute(ClipType.Intersection, FillRule.EvenOdd, closed, open)
  return fromPaths(open)
}

/** Open polylines with the parts inside `polys` removed (non-zero fill, so overlapping shapes act as one mask). */
export function clipLinesOutside(lines: Pt[][], polys: Poly[]): Pt[][] {
  if (!lines.length) return []
  if (!polys.length) return lines
  const c = new ClipperD(PRECISION)
  c.addOpenSubjectPaths(toPaths(lines))
  c.addClipPaths(toPaths(polys))
  const closed: PathsD = []
  const open: PathsD = []
  c.execute(ClipType.Difference, FillRule.NonZero, closed, open)
  return fromPaths(open)
}

/** Parallel hatch lines `spacing` mm apart at `angleDeg`, clipped to any polygons (concave, with holes). */
export function hatchPolygon(polys: Poly[], spacing: number, angleDeg: number): Pt[][] {
  if (!polys.length || spacing <= 0) return []
  const c = Math.cos(rad(angleDeg))
  const s = Math.sin(rad(angleDeg))
  // work in a frame where the lines are horizontal
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity
  const rot = polys.map((p) =>
    p.map(([x, y]): Pt => {
      const rx = x * c + y * s
      const ry = -x * s + y * c
      if (rx < minX) minX = rx
      if (rx > maxX) maxX = rx
      if (ry < minY) minY = ry
      if (ry > maxY) maxY = ry
      return [rx, ry]
    }),
  )
  const lines: Pt[][] = []
  for (let y = minY + spacing / 2; y < maxY; y += spacing) lines.push([[minX - 1, y], [maxX + 1, y]])
  return clipLines(lines, rot).map((l) => l.map(([x, y]): Pt => [x * c - y * s, x * s + y * c]))
}
