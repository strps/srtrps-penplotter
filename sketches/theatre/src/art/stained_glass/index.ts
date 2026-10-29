import { types, type ISheetObject } from '@theatre/core'
import type { Pt } from '../../tools/geometry'
import { offset } from '../../tools/clip'
import { hatch, crossHatch } from '../../tools/hatching'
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
    minDist: types.number(9, { range: [4, 30] }), // mm, spacing in dense regions
    maxDist: types.number(26, { range: [4, 60] }), // mm, spacing in sparse regions
    scale: types.number(120, { range: [30, 400] }), // mm per density feature
    lead: types.number(1.4, { range: [0, 6] }), // mm width of the lead lines between panes
  }),
  glass: types.compound({
    spacing: types.number(1.6, { range: [0.4, 6] }), // mm hatch spacing
    angleNoise: types.number(180, { range: [0, 360] }), // degrees of angle variation across the page
    crossAbove: types.number(0.7, { range: [0, 1] }), // tone above which a pane is cross-hatched
    empty: types.number(0.15, { range: [0, 1] }), // fraction of panes left clear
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
  const density = noise2(seed)
  const tone = noise2(seed + 7919)
  const hang = noise2(seed + 104729)
  const inv = 1 / Math.max(1, v.cells.scale)

  const minD = Math.max(2, v.cells.minDist)
  const maxD = Math.max(minD, v.cells.maxDist)
  const pts = poissonPoints(area, minD, maxD, (x, y) => 0.5 + 0.5 * density(x * inv, y * inv), rng(`glass:${seed}`))
  const cells = voronoiCells(pts, area).filter((c) => c.length >= 3)

  // consistent orientation, then one batched inward offset for all panes
  const oriented = cells.map((c) => (signedArea(c) < 0 ? [...c].reverse() : c))
  const insets = v.cells.lead > 0 ? offset(oriented, -v.cells.lead / 2, 'miter') : oriented

  const pick = rng(`glass-pick:${seed}`)
  const lines: Pt[][] = []
  for (const poly of insets) {
    if (poly.length < 3) continue
    lines.push([...poly, poly[0]])
    let cx = 0
    let cy = 0
    for (const [x, y] of poly) {
      cx += x
      cy += y
    }
    cx /= poly.length
    cy /= poly.length
    if (pick() < v.glass.empty) continue
    const t = 0.5 + 0.5 * tone(cx * inv * 2, cy * inv * 2) // 0..1
    const angle = hang(cx * inv, cy * inv) * v.glass.angleNoise
    const spacing = v.glass.spacing * (1.6 - t)
    const segs = t > v.glass.crossAbove ? crossHatch(poly, spacing * 1.4, angle) : hatch(poly, spacing, angle)
    for (const s of segs) lines.push(s)
  }
  return { width, height, lines: simplifyLines(lines, 0.02) }
}

export default defineSketch({ id: 'stained_glass', title: 'Voronoi stained glass', props, draw })
