import { types, type ISheetObject } from '@theatre/core'
import { noise2 } from '../../tools/noise'
import { spacingForTone, hatch } from '../../tools/hatching'
import { page } from '../../tools/paper'
import { rng } from '../../tools/random'
import { defineSketch, type DrawContext, type Drawing } from '../../tools/sketch'
import type { Pt, Seg } from '../../tools/geometry'
import { poissonPoints, voronoiCells } from '../../tools/voronoi'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  layout: types.compound({
    mode: types.stringLiteral('vertical', { vertical: 'Vertical bands', radial: 'Radial rings' }),
    bands: types.number(8, { range: [2, 16] }), // regions, one per band group
  }),
  cells: types.compound({
    minDist: types.number(5, { range: [3, 12] }), // mm between points in the loudest regions
    maxDist: types.number(14, { range: [4, 30] }), // mm between points in silent regions
    maxPoints: types.number(900, { range: [100, 2500] }), // cap to keep frames fast
    lead: types.number(0.6, { range: [0, 3] }), // mm gap between neighbouring cells
  }),
  sound: types.compound({
    time: types.number(2, { range: [0, 60] }), // s, drives the fake spectrum when no audio is playing
    gain: types.number(1, { range: [0, 2] }), // multiplies every band level
    base: types.number(0.1, { range: [0, 1] }), // density and tone of a silent region
  }),
  hatch: types.compound({
    angle: types.number(45, { range: [0, 180] }), // degrees
    jitter: types.number(40, { range: [0, 90] }), // degrees of random angle per cell
    minSpacing: types.number(0.5, { range: [0.3, 2] }), // mm, loudest
    maxSpacing: types.number(4, { range: [1, 8] }), // mm, silent
  }),
}

type Values = ISheetObject<typeof props>['value']

/** Mean of the spectrum slice belonging to band group `i` of `n` (log bands, so groups are even in pitch). */
function groupLevels(spectrum: Float32Array, n: number): number[] {
  const out: number[] = []
  for (let i = 0; i < n; i++) {
    const a = Math.floor((i * spectrum.length) / n)
    const b = Math.max(a + 1, Math.floor(((i + 1) * spectrum.length) / n))
    let s = 0
    for (let k = a; k < b; k++) s += spectrum[k]
    out.push(s / (b - a))
  }
  return out
}

function draw(v: Values, ctx: DrawContext): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const n = Math.max(2, Math.round(v.layout.bands))
  const radial = v.layout.mode === 'radial'

  // one level per region: live spectrum, or a seeded noise spectrum that moves with `time`
  let levels: number[]
  if (ctx.audio) {
    levels = groupLevels(ctx.audio.spectrum, n)
  } else {
    const nz = noise2(`sv:${seed}`)
    levels = []
    for (let i = 0; i < n; i++) levels.push(0.5 + 0.5 * nz(i * 0.9, v.sound.time * 0.5))
  }
  levels = levels.map((l) => Math.min(1, Math.max(0, v.sound.base + l * v.sound.gain * (1 - v.sound.base))))

  const cx = area.x + area.width / 2
  const cy = area.y + area.height / 2
  const rMax = Math.hypot(area.width, area.height) / 2
  const levelAt = (x: number, y: number) => {
    const t = radial ? Math.hypot(x - cx, y - cy) / rMax : (x - area.x) / area.width
    const f = Math.min(n - 1, Math.max(0, t * n))
    // blend neighbouring regions slightly so density does not jump at region edges
    const i = Math.min(n - 1, Math.floor(f))
    return levels[i]
  }

  const minDist = v.cells.minDist
  const maxDist = Math.max(minDist + 0.5, v.cells.maxDist)
  // densityFn: 1 = densest, i.e. minDist spacing
  let points = poissonPoints(area, minDist, maxDist, (x, y) => levelAt(x, y), rng(`sv:${seed}`))
  if (points.length > v.cells.maxPoints) points = points.slice(0, Math.round(v.cells.maxPoints))
  if (points.length === 0) return { width, height, lines: [] }

  const cells = voronoiCells(points, area)
  const rand = rng(`svh:${seed}`)
  const lines: Pt[][] = []
  for (let i = 0; i < cells.length; i++) {
    const cell = cells[i]
    if (cell.length < 3) continue
    const [px, py] = points[i]
    const level = levelAt(px, py)
    // shrink toward the seed point to leave a gap between neighbouring cells
    const k = Math.max(0, 1 - v.cells.lead / Math.max(1, minDist))
    const inset: Pt[] = cell.map(([x, y]) => [px + (x - px) * k, py + (y - py) * k])
    lines.push([...inset, inset[0]])
    const angle = v.hatch.angle + (rand() - 0.5) * 2 * v.hatch.jitter
    const spacing = spacingForTone(level, v.hatch.minSpacing, v.hatch.maxSpacing)
    const segs: Seg[] = hatch(inset, spacing, angle)
    for (const s of segs) lines.push(s)
  }
  return { width, height, lines }
}

export default defineSketch({ id: 'spectrum_voronoi', title: 'Spectrum Voronoi', props, draw })
