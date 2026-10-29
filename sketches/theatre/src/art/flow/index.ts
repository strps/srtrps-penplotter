import { types, type ISheetObject } from '@theatre/core'
import type { Pt } from '../../tools/geometry'
import { simplifyLines } from '../../tools/lines'
import { fbm, noise2 } from '../../tools/noise'
import { page } from '../../tools/paper'
import { rng } from '../../tools/random'
import { defineSketch, type Drawing } from '../../tools/sketch'
import { poissonPoints } from '../../tools/voronoi'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  field: types.compound({
    scale: types.number(90, { range: [20, 400] }), // mm per noise feature
    turbulence: types.number(1, { range: [0, 3] }), // multiplies noise * TAU
    octaves: types.number(2, { range: [1, 5], nudgeMultiplier: 1 }),
    drift: types.number(0, { range: [-500, 500] }), // slides the field sideways: keyframe to animate
  }),
  lines: types.compound({
    separation: types.number(2.2, { range: [0.5, 10] }), // mm min distance between lines
    density: types.number(0.6, { range: [0.2, 1] }), // seeds sit (1 + 2 * density) x separation apart
    step: types.number(0.8, { range: [0.2, 3] }), // mm integration step
    maxLength: types.number(260, { range: [20, 1000] }), // mm
    minLength: types.number(8, { range: [0, 60] }), // mm
    simplify: types.number(0.05, { range: [0, 1] }), // mm
  }),
}

type Values = ISheetObject<typeof props>['value']

/** Uniform grid hash over accepted points; cell size = separation so a query touches 3x3 cells. */
class PointHash {
  private cells = new Map<number, Pt[]>()
  private cols: number
  private x0: number
  private y0: number
  private cell: number
  constructor(x0: number, y0: number, width: number, cell: number) {
    this.x0 = x0
    this.y0 = y0
    this.cell = cell
    this.cols = Math.ceil(width / cell) + 3
  }
  private key(ix: number, iy: number) {
    return iy * this.cols + ix
  }
  add(p: Pt) {
    const k = this.key(Math.floor((p[0] - this.x0) / this.cell) + 1, Math.floor((p[1] - this.y0) / this.cell) + 1)
    const c = this.cells.get(k)
    if (c) c.push(p)
    else this.cells.set(k, [p])
  }
  /** True when any stored point is closer than `d` (d <= cell) to p. */
  near(p: Pt, d: number): boolean {
    const ix = Math.floor((p[0] - this.x0) / this.cell) + 1
    const iy = Math.floor((p[1] - this.y0) / this.cell) + 1
    const d2 = d * d
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const c = this.cells.get(this.key(ix + dx, iy + dy))
        if (!c) continue
        for (const q of c) {
          const ex = q[0] - p[0]
          const ey = q[1] - p[1]
          if (ex * ex + ey * ey < d2) return true
        }
      }
    }
    return false
  }
}

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const n = noise2(seed)
  const inv = 1 / Math.max(1, v.field.scale)
  const octaves = Math.max(1, Math.round(v.field.octaves))
  const angleAt = (x: number, y: number) => fbm(n, x * inv + v.field.drift * inv, y * inv, octaves) * Math.PI * 2 * v.field.turbulence

  const sep = Math.max(0.3, v.lines.separation)
  const step = Math.max(0.1, v.lines.step)
  const maxSteps = Math.ceil(v.lines.maxLength / step)
  const inside = (p: Pt) =>
    p[0] >= area.x && p[0] <= area.x + area.width && p[1] >= area.y && p[1] <= area.y + area.height
  const hash = new PointHash(area.x, area.y, area.width, sep)
  // a point may sit this close to its own line's recent points without stopping
  const selfSkip = Math.ceil((sep * 1.5) / step) + 1

  const seeds = poissonPoints(area, sep * (1 + v.lines.density * 2), sep * (1 + v.lines.density * 2), undefined, rng(`flow:${seed}`))

  /** Walk from p in direction dir (+1/-1); returns points after p. */
  const trace = (p0: Pt, dir: number, own: Pt[], budget: number): Pt[] => {
    const out: Pt[] = []
    let p = p0
    for (let s = 0; s < budget; s++) {
      const a = angleAt(p[0], p[1])
      const q: Pt = [p[0] + Math.cos(a) * step * dir, p[1] + Math.sin(a) * step * dir]
      if (!inside(q) || hash.near(q, sep)) {
        break
      }
      // reject if close to own older points (spiral closing on itself)
      for (let k = 0; k < own.length - selfSkip; k += 1) {
        const dx = own[k][0] - q[0]
        const dy = own[k][1] - q[1]
        if (dx * dx + dy * dy < sep * sep) return out
      }
      out.push(q)
      own.push(q)
      p = q
    }
    return out
  }

  const lines: Pt[][] = []
  for (const s of seeds) {
    if (hash.near(s, sep)) continue
    // own points are checked only against the hash of *finished* lines, plus a self test
    const fwd = traceBoth(s)
    if (fwd) lines.push(fwd)
  }

  function traceBoth(s: Pt): Pt[] | null {
    const ownF: Pt[] = [s]
    const f = traceOwn(s, 1, ownF)
    const ownB: Pt[] = [s]
    const b = traceOwn(s, -1, ownB, f)
    const pts = [...b.reverse(), s, ...f]
    let len = 0
    for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
    if (len < v.lines.minLength) return null
    for (const p of pts) hash.add(p)
    return pts
  }

  /** Like trace, but also avoids `other` (the opposite half of the same line) beyond the seed's neighbourhood. */
  function traceOwn(s: Pt, dir: number, own: Pt[], other: Pt[] = []): Pt[] {
    const out = trace(s, dir, own, maxSteps)
    if (other.length === 0) return out
    // trim where this half comes within sep of the other half (past its first few points)
    for (let i = 0; i < out.length; i++) {
      for (let k = selfSkip; k < other.length; k++) {
        const dx = other[k][0] - out[i][0]
        const dy = other[k][1] - out[i][1]
        if (dx * dx + dy * dy < sep * sep) return out.slice(0, i)
      }
    }
    return out
  }

  return { width, height, lines: simplifyLines(lines, v.lines.simplify) }
}

export default defineSketch({ id: 'flow', title: 'Spaced flow field', props, draw })
