/** Point scattering and Voronoi cells. */

import { Delaunay } from 'd3-delaunay'
import PoissonDiskSampling from 'poisson-disk-sampling'
import type { Pt } from './geometry'
import type { Area } from './paper'

/**
 * Blue-noise points inside `area`, at least `minDist` apart. With `maxDist` and `densityFn`
 * (x, y in mm -> 0..1, 1 = densest) spacing varies between minDist and maxDist.
 * `rand` must be seeded (tools/random) so the result is deterministic.
 */
export function poissonPoints(
  area: Area,
  minDist: number,
  maxDist: number = minDist,
  densityFn: ((x: number, y: number) => number) | undefined,
  rand: () => number,
): Pt[] {
  const useDensity = !!densityFn && maxDist > minDist
  const sampler = new PoissonDiskSampling(
    {
      shape: [area.width, area.height],
      minDistance: minDist,
      maxDistance: useDensity ? maxDist : undefined,
      distanceFunction: useDensity
        ? ([x, y]: number[]) => Math.min(Math.max(densityFn!(x + area.x, y + area.y), 0), 1)
        : undefined,
      tries: 20,
    },
    rand,
  )
  return sampler.fill().map(([x, y]): Pt => [x + area.x, y + area.y])
}

/** Voronoi cells of `points`, each a convex polygon clipped to `area`. Cell i belongs to point i. */
export function voronoiCells(points: Pt[], area: Area): Pt[][] {
  if (points.length < 1) return []
  const delaunay = Delaunay.from(points)
  const vor = delaunay.voronoi([area.x, area.y, area.x + area.width, area.y + area.height])
  const cells: Pt[][] = []
  for (let i = 0; i < points.length; i++) {
    const cell = vor.cellPolygon(i)
    // closed ring repeats the first point; drop it. Points outside the area give no cell.
    cells.push(cell ? (cell.slice(0, -1) as Pt[]) : [])
  }
  return cells
}
