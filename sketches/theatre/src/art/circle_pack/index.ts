import { types, type ISheetObject } from '@theatre/core'
import Flatbush from 'flatbush'
import type { Pt } from '../../tools/geometry'
import { hatch } from '../../tools/hatching'
import { simplifyLines } from '../../tools/lines'
import { noise2 } from '../../tools/noise'
import { page } from '../../tools/paper'
import { rng } from '../../tools/random'
import { defineSketch, type Drawing } from '../../tools/sketch'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  pack: types.compound({
    count: types.number(700, { range: [50, 2000] }), // candidate centres
    maxRadius: types.number(26, { range: [4, 60] }), // mm, radius a circle reaches after all steps
    gap: types.number(0.8, { range: [0, 5] }), // mm between circles
    growth: types.number(1, { range: [0, 1] }), // fraction of the growth steps simulated
    minRadius: types.number(1.2, { range: [0.2, 10] }), // mm, smaller circles are dropped
  }),
  fill: types.compound({
    style: types.stringLiteral('spiral', { spiral: 'Spiral', hatch: 'Hatch', outline: 'Outline only' }),
    spacing: types.number(1.1, { range: [0.4, 4] }), // mm between spiral turns or hatch lines
    noiseScale: types.number(90, { range: [20, 300] }), // mm per noise feature
    variation: types.number(0.6, { range: [0, 1] }), // how much noise changes pitch and angle
  }),
}

type Values = ISheetObject<typeof props>['value']

const STEPS = 80

/** Deterministic growth: all circles grow in lockstep until blocked. Centres are fixed, so one static flatbush index serves every step. */
function grow(centres: Pt[], area: { x: number; y: number; width: number; height: number }, v: Values): Float64Array {
  const n = centres.length
  const index = new Flatbush(n)
  for (const [x, y] of centres) index.add(x, y, x, y)
  index.finish()

  const r = new Float64Array(n)
  const active = new Uint8Array(n).fill(1)
  const dr = v.pack.maxRadius / STEPS
  const steps = Math.round(STEPS * Math.min(Math.max(v.pack.growth, 0), 1))
  const gap = v.pack.gap
  let maxR = 0
  for (let s = 0; s < steps; s++) {
    let newMax = maxR
    for (let i = 0; i < n; i++) {
      if (!active[i]) continue
      const [x, y] = centres[i]
      let limit = Math.min(r[i] + dr, x - area.x, area.x + area.width - x, y - area.y, area.y + area.height - y)
      const reach = limit + maxR + gap
      for (const j of index.search(x - reach, y - reach, x + reach, y + reach)) {
        if (j === i) continue
        const d = Math.hypot(centres[j][0] - x, centres[j][1] - y)
        limit = Math.min(limit, d - r[j] - gap)
      }
      if (limit < r[i] + dr) active[i] = 0 // blocked
      r[i] = Math.max(r[i], limit)
      if (r[i] > newMax) newMax = r[i]
    }
    maxR = newMax
  }
  return r
}

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const rand = rng(`pack:${seed}`)
  const n = Math.round(v.pack.count)
  const centres: Pt[] = []
  for (let i = 0; i < n; i++) centres.push([area.x + rand() * area.width, area.y + rand() * area.height])

  const r = grow(centres, area, v)
  const field = noise2(seed)
  const inv = 1 / Math.max(1, v.fill.noiseScale)
  const lines: Pt[][] = []
  for (let i = 0; i < n; i++) {
    const R = r[i]
    if (R < v.pack.minRadius) continue
    const [cx, cy] = centres[i]
    const segs = Math.max(12, Math.min(72, Math.ceil(R * 3)))
    const ring: Pt[] = []
    for (let k = 0; k < segs; k++) {
      const a = (k / segs) * Math.PI * 2
      ring.push([cx + Math.cos(a) * R, cy + Math.sin(a) * R])
    }
    lines.push([...ring, ring[0]])

    const nv = field(cx * inv, cy * inv)
    const spacing = v.fill.spacing * (1 + v.fill.variation * 0.8 * nv)
    if (v.fill.style === 'hatch') {
      for (const s of hatch(ring, Math.max(0.3, spacing), nv * 180 * v.fill.variation + 45)) lines.push(s)
    } else if (v.fill.style === 'spiral') {
      const pitch = Math.max(0.3, spacing)
      const spiral: Pt[] = []
      const a0 = nv * Math.PI
      for (let th = 0; ; ) {
        const rad = (pitch * th) / (Math.PI * 2)
        if (rad > R - pitch * 0.5) break
        spiral.push([cx + Math.cos(th + a0) * rad, cy + Math.sin(th + a0) * rad])
        th += Math.max(0.12, Math.min(0.8, 0.9 / Math.max(rad, 0.5)))
      }
      if (spiral.length > 1) lines.push(spiral)
    }
  }
  return { width, height, lines: simplifyLines(lines, 0.02) }
}

export default defineSketch({ id: 'circle_pack', title: 'Circle packing growth', props, draw })
