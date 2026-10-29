import { types, type ISheetObject } from '@theatre/core'
import { offset } from '../../tools/clip'
import type { Pt } from '../../tools/geometry'
import { contourLines, simplifyLines } from '../../tools/lines'
import { noise3 } from '../../tools/noise'
import { page, type Area } from '../../tools/paper'
import { defineSketch, type Drawing } from '../../tools/sketch'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  terrain: types.compound({
    scale: types.number(70, { range: [10, 300] }), // mm per noise feature
    octaves: types.number(2, { range: [1, 5], nudgeMultiplier: 1 }),
    gain: types.number(0.45, { range: [0.1, 0.9] }), // octave falloff
    z: types.number(0, { range: [-50, 50] }), // 3rd noise dimension: keyframe it to make the land breathe
  }),
  lines: types.compound({
    levels: types.number(26, { range: [2, 80], nudgeMultiplier: 1 }),
    resolution: types.number(2.5, { range: [0.8, 5] }), // mm per grid cell
    simplify: types.number(0.08, { range: [0, 1] }), // mm
    every: types.number(5, { range: [0, 20], nudgeMultiplier: 1 }), // every Nth level is doubled (0 = never)
    gap: types.number(0.45, { range: [0.1, 2] }), // mm between the two strokes of a doubled level
  }),
}

type Values = ISheetObject<typeof props>['value']

/** Cuts polylines to a rectangle (Liang-Barsky per segment); far cheaper than clipper for hundreds of rings. */
function clipToArea(lines: Pt[][], a: Area): Pt[][] {
  const out: Pt[][] = []
  const x1 = a.x + a.width
  const y1 = a.y + a.height
  for (const l of lines) {
    let cur: Pt[] = []
    for (let i = 1; i < l.length; i++) {
      const [ax, ay] = l[i - 1]
      const dx = l[i][0] - ax
      const dy = l[i][1] - ay
      let t0 = 0
      let t1 = 1
      const p = [-dx, dx, -dy, dy]
      const q = [ax - a.x, x1 - ax, ay - a.y, y1 - ay]
      let ok = true
      for (let k = 0; k < 4 && ok; k++) {
        if (p[k] === 0) ok = q[k] >= 0
        else {
          const r = q[k] / p[k]
          if (p[k] < 0) t0 = Math.max(t0, r)
          else t1 = Math.min(t1, r)
          ok = t0 <= t1
        }
      }
      if (!ok) {
        if (cur.length > 1) out.push(cur)
        cur = []
        continue
      }
      const s: Pt = [ax + t0 * dx, ay + t0 * dy]
      const e: Pt = [ax + t1 * dx, ay + t1 * dy]
      if (cur.length === 0 || t0 > 0) {
        if (cur.length > 1) out.push(cur)
        cur = [s]
      }
      cur.push(e)
      if (t1 < 1) {
        out.push(cur)
        cur = []
      }
    }
    if (cur.length > 1) out.push(cur)
  }
  return out
}

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const n = noise3(Math.round(v.seed))
  const res = Math.max(0.5, v.lines.resolution)
  const octaves = Math.max(1, Math.round(v.terrain.octaves))
  const gain = v.terrain.gain
  const inv = 1 / Math.max(1, v.terrain.scale)
  const z = v.terrain.z

  // grid reaches 2 cells past the area so contours leave it open, then clipLines trims them
  const pad = 2
  const w = Math.ceil(area.width / res) + 1 + 2 * pad
  const h = Math.ceil(area.height / res) + 1 + 2 * pad
  const toPage = (i: number, j: number): Pt => [area.x + (i - pad) * res, area.y + (j - pad) * res]

  const field = new Float64Array(w * h)
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) {
      const [x, y] = toPage(i, j)
      let sum = 0
      let amp = 1
      let f = 1
      let norm = 0
      for (let o = 0; o < octaves; o++) {
        sum += amp * n(x * inv * f, y * inv * f, z * f)
        norm += amp
        amp *= gain
        f *= 2
      }
      field[j * w + i] = sum / norm
    }
  }

  // the field rarely reaches +-1; spread the levels over the range actually present
  let lo = Infinity
  let hi = -Infinity
  for (const s of field) {
    if (s < lo) lo = s
    if (s > hi) hi = s
  }
  const count = Math.max(2, Math.round(v.lines.levels))
  const levels = Array.from({ length: count }, (_, k) => lo + ((k + 1) / (count + 1)) * (hi - lo))

  const every = Math.round(v.lines.every)

  const rings: Pt[][] = []
  const heavy: Pt[][] = []
  levels.forEach((t, k) => {
    const found = contourLines(field, w, h, [t], toPage)
    if (every > 0 && k % every === 0) {
      for (const ring of found) {
        heavy.push(ring)
        // a parallel stroke at +gap; very small loops vanish, which is fine
        for (const p of offset([ring], v.lines.gap, 'round')) rings.push([...p, p[0]])
      }
    } else rings.push(...found)
  })
  rings.push(...heavy)

  const lines = simplifyLines(clipToArea(rings, area), v.lines.simplify).filter((l) => l.length > 1)
  return { width, height, lines }
}

export default defineSketch({ id: 'topo', title: 'Topographic drift', props, draw })
