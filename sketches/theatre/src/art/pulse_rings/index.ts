import { types, type ISheetObject } from '@theatre/core'
import { clipLines, union, type Poly } from '../../tools/clip'
import type { Pt } from '../../tools/geometry'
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
  centres: types.compound({
    minDist: types.number(45, { range: [20, 120] }), // mm between possible ring centres
  }),
  rings: types.compound({
    time: types.number(6, { range: [0, 60] }), // s, drives the rings when no audio is playing
    interval: types.number(0.6, { range: [0.2, 3] }), // s between spawned rings (no audio)
    speed: types.number(40, { range: [10, 150] }), // mm/s expansion
    maxRadius: types.number(110, { range: [20, 300] }), // mm, rings vanish beyond this
    echoes: types.number(3, { range: [1, 5] }), // rings per pulse
    echoGap: types.number(0.12, { range: [0.04, 0.5] }), // s between echoes
    gap: types.number(1.6, { range: [0.4, 6] }), // mm between the two lines of a ring
  }),
}

type Values = ISheetObject<typeof props>['value']

const SEGMENTS = 72

/** cheap integer hash so an onset time always picks the same centre */
const hash = (n: number) => {
  let h = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b)
  h ^= h >>> 13
  h = Math.imul(h, 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** thin annulus: outer ring counter-clockwise, inner reversed, so a non-zero union keeps the hole */
function annulus([cx, cy]: Pt, r: number, gap: number): Poly[] {
  const outer: Poly = []
  const inner: Poly = []
  const ri = Math.max(0.05, r - gap)
  for (let i = 0; i < SEGMENTS; i++) {
    const a = (i / SEGMENTS) * Math.PI * 2
    outer.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r])
    inner.push([cx + Math.cos(-a) * ri, cy + Math.sin(-a) * ri])
  }
  return [outer, inner]
}

function draw(v: Values, ctx: DrawContext): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const centres = poissonPoints(area, Math.max(10, v.centres.minDist), undefined, undefined, rng(`pr:${seed}`))
  if (centres.length === 0) return { width, height, lines: [] }

  // pulses: [centre index, age in s]
  const pulses: [number, number][] = []
  const r = v.rings
  if (ctx.audio) {
    for (const t of ctx.audio.onsets) pulses.push([hash(Math.round(t * 1000) + seed) % centres.length, ctx.audio.time - t])
  } else {
    const n = Math.floor(r.time / r.interval)
    // only pulses young enough to still be visible
    const life = r.maxRadius / r.speed + r.echoes * r.echoGap
    for (let k = Math.max(0, Math.floor((r.time - life) / r.interval)); k <= n; k++) {
      pulses.push([hash(k * 7919 + seed) % centres.length, r.time - k * r.interval])
    }
  }

  // each ring is a thin annulus; overlapping bands are merged so rings melt into one another,
  // and the outline of the merged band is the double line
  const bands: Poly[] = []
  const echoes = Math.max(1, Math.round(r.echoes))
  for (const [ci, age] of pulses) {
    for (let e = 0; e < echoes; e++) {
      const radius = (age - e * r.echoGap) * r.speed
      if (radius <= r.gap || radius > r.maxRadius) continue
      bands.push(...annulus(centres[ci], radius, r.gap))
    }
  }
  const merged = union(bands)
  const closed: Pt[][] = merged.filter((p) => p.length > 2).map((p) => [...p, p[0]])
  const rect: Poly = [
    [area.x, area.y],
    [area.x + area.width, area.y],
    [area.x + area.width, area.y + area.height],
    [area.x, area.y + area.height],
  ]
  return { width, height, lines: clipLines(closed, [rect]) }
}

export default defineSketch({ id: 'pulse_rings', title: 'Pulse rings', props, draw })
