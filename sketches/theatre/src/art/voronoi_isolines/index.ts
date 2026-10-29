import { types, type ISheetObject } from '@theatre/core'
import { Delaunay } from 'd3-delaunay'
import type { Pt } from '../../tools/geometry'
import { contourLines, simplifyLines } from '../../tools/lines'
import { noise2, sampleGrid } from '../../tools/noise'
import { page } from '../../tools/paper'
import { rng } from '../../tools/random'
import { defineSketch, type DrawContext, type Drawing } from '../../tools/sketch'
import { poissonPoints } from '../../tools/voronoi'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  seeds: types.compound({
    minDist: types.number(38, { range: [15, 120] }), // mm between seed points
    resolution: types.number(1.6, { range: [0.8, 4] }), // mm per grid cell
  }),
  lines: types.compound({
    spacing: types.number(2.2, { range: [0.8, 8] }), // mm distance between isolines
    count: types.number(24, { range: [2, 80] }), // number of isolines
    wobble: types.number(3, { range: [0, 15] }), // mm of noise added to the distance field
    wobbleScale: types.number(40, { range: [10, 200] }), // mm per noise feature
  }),
  react: types.number(12, { range: [0, 60] }), // mm seeds move at full bass/mid (audio only)
}

type Values = ISheetObject<typeof props>['value']

function draw(v: Values, ctx: DrawContext): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const base = poissonPoints(area, Math.max(8, v.seeds.minDist), undefined, undefined, rng(`vi:${seed}`))
  const dir = rng(`vi-dir:${seed}`)
  const bass = ctx.audio?.bass ?? 0
  const mid = ctx.audio?.mid ?? 0
  const pts: Pt[] = base.map(([x, y]) => {
    const a = dir() * Math.PI * 2
    const b = dir() * Math.PI * 2
    const m = v.react
    return [
      Math.min(area.x + area.width, Math.max(area.x, x + (Math.cos(a) * bass + Math.cos(b) * mid) * m)),
      Math.min(area.y + area.height, Math.max(area.y, y + (Math.sin(a) * bass + Math.sin(b) * mid) * m)),
    ]
  })
  if (pts.length === 0) return { width, height, lines: [] }
  const flat = new Float64Array(pts.length * 2)
  pts.forEach(([x, y], i) => {
    flat[2 * i] = x
    flat[2 * i + 1] = y
  })
  const delaunay = new Delaunay(flat)

  const res = Math.max(0.5, v.seeds.resolution)
  const w = Math.max(2, Math.ceil(area.width / res) + 1)
  const h = Math.max(2, Math.ceil(area.height / res) + 1)
  const sx = area.width / (w - 1)
  const sy = area.height / (h - 1)
  const wob = noise2(seed + 31)
  const inv = 1 / Math.max(1, v.lines.wobbleScale)
  let last = 0
  const grid = sampleGrid(w, h, (i, j) => {
    const x = area.x + i * sx
    const y = area.y + j * sy
    // rows are walked left to right, so the previous nearest seed is a good start hint
    last = delaunay.find(x, y, last)
    const d = Math.hypot(pts[last][0] - x, pts[last][1] - y)
    return d + wob(x * inv, y * inv) * v.lines.wobble
  })
  const n = Math.round(v.lines.count)
  const thresholds: number[] = []
  for (let k = 1; k <= n; k++) thresholds.push(k * v.lines.spacing)
  const rings = contourLines(grid, w, h, thresholds, (i, j): Pt => [area.x + i * sx, area.y + j * sy])
  return { width, height, lines: simplifyLines(rings, 0.03) }
}

export default defineSketch({ id: 'voronoi_isolines', title: 'Voronoi distance isolines', props, draw })
