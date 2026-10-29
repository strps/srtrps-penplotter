import { types, type ISheetObject } from '@theatre/core'
import type { Pt } from '../../tools/geometry'
import { offset } from '../../tools/clip'
import { simplifyLines } from '../../tools/lines'
import { noise2 } from '../../tools/noise'
import { page } from '../../tools/paper'
import { rng } from '../../tools/random'
import { defineSketch, type Drawing } from '../../tools/sketch'
import { poissonPoints, voronoiCells } from '../../tools/voronoi'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  cells: types.compound({
    minDist: types.number(16, { range: [6, 50] }), // mm between cell sites
    jitter: types.number(0.4, { range: [0, 1] }), // 0 = even sites, 1 = max spacing variation
    gap: types.number(1, { range: [0, 6] }), // mm clear border between neighbours
  }),
  rings: types.compound({
    spacing: types.number(1.5, { range: [0.4, 6] }), // mm between rings
    phase: types.number(0, { range: [0, 1] }), // 0..1 slides rings inward: keyframe 0 -> 1 to loop
    maxRings: types.number(14, { range: [1, 60], nudgeMultiplier: 1 }),
  }),
}

type Values = ISheetObject<typeof props>['value']

const signedArea = (p: Pt[]) => {
  let a = 0
  for (let i = 0; i < p.length; i++) {
    const q = p[(i + 1) % p.length]
    a += p[i][0] * q[1] - q[0] * p[i][1]
  }
  return a / 2
}

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const n = noise2(seed)
  const minD = Math.max(3, v.cells.minDist)
  const maxD = minD * (1 + v.cells.jitter)
  const pts = poissonPoints(area, minD, maxD, v.cells.jitter > 0 ? (x, y) => 0.5 + 0.5 * n(x / 90, y / 90) : undefined, rng(`concentric:${seed}`))
  const cells = voronoiCells(pts, area)
    .filter((c) => c.length >= 3)
    .map((c) => (signedArea(c) < 0 ? [...c].reverse() : c))

  const spacing = Math.max(0.2, v.rings.spacing)
  const phase = Math.min(Math.max(v.rings.phase, 0), 0.9999)
  const lines: Pt[][] = []

  // current: polygons still alive; each carries its cell index to vary spacing
  let current = v.cells.gap > 0 ? offset(cells, -v.cells.gap / 2, 'miter') : cells
  // first ring sits at depth phase*spacing; each later one a full spacing deeper
  if (phase > 0) current = offset(current, -phase * spacing, 'miter')
  const maxRings = Math.max(1, Math.round(v.rings.maxRings))
  for (let k = 0; k < maxRings && current.length; k++) {
    for (const poly of current) lines.push([...poly, poly[0]])
    // one batched call per ring step for every cell
    current = offset(current, -spacing, 'miter')
  }
  return { width, height, lines: simplifyLines(lines, 0.02) }
}

export default defineSketch({ id: 'concentric', title: 'Concentric cells', props, draw })
