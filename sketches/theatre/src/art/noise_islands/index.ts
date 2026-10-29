import { types, type ISheetObject } from '@theatre/core'
import { clipLinesOutside, offset, union, type Poly } from '../../tools/clip'
import type { Pt } from '../../tools/geometry'
import { contourLines, simplifyLines } from '../../tools/lines'
import { noise3, sampleGrid } from '../../tools/noise'
import { page } from '../../tools/paper'
import { camera, fitToArea, project } from '../../tools/projection'
import { defineSketch, type DrawContext, type Drawing } from '../../tools/sketch'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  terrain: types.compound({
    frequency: types.number(1.6, { range: [0.4, 5] }), // noise features across the island field
    time: types.number(0, { range: [0, 100] }), // 3rd noise dimension, animate this
    resolution: types.number(56, { range: [32, 110] }), // grid cells per side
    clean: types.number(2.5, { range: [0, 8] }), // world units; open/close radius that removes slivers and tiny islands
  }),
  terraces: types.compound({
    levels: types.number(6, { range: [2, 12] }),
    step: types.number(9, { range: [2, 30] }), // world height of one terrace
    base: types.number(-0.35, { range: [-0.8, 0.5] }), // noise value of the lowest shoreline
    top: types.number(0.55, { range: [0, 1] }), // noise value of the highest shoreline
    wallSpacing: types.number(3.2, { range: [1, 10] }), // world units between vertical wall strokes
  }),
  view: types.compound({
    yaw: types.number(25, { range: [-180, 180] }),
    pitch: types.number(42, { range: [5, 85] }),
    distance: types.number(520, { range: [250, 1200] }),
    fov: types.number(30, { range: [10, 90] }),
  }),
  react: types.number(0.5, { range: [0, 2] }), // bass makes terraces taller when audio is live
}

type Values = ISheetObject<typeof props>['value']

const SIZE = 200 // world side length

const area2 = (r: Pt[]) => {
  let a = 0
  for (let i = 0; i < r.length; i++) {
    const [x0, y0] = r[i]
    const [x1, y1] = r[(i + 1) % r.length]
    a += x0 * y1 - x1 * y0
  }
  return a / 2
}

function draw(v: Values, ctx: DrawContext): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const n3 = noise3(Math.round(v.seed))
  const res = Math.round(v.terrain.resolution)
  const K = Math.round(v.terraces.levels)
  const step = v.terraces.step * (1 + (ctx.audio ? v.react * ctx.audio.bass : 0))
  const f = v.terrain.frequency / SIZE
  const t = v.terrain.time * 0.05

  const grid = sampleGrid(res, res, (i, j) => {
    const x = (i / (res - 1) - 0.5) * SIZE
    const y = (j / (res - 1) - 0.5) * SIZE
    return 0.6 * n3(x * f, y * f, t) + 0.3 * n3(x * f * 2.1, y * f * 2.1, t + 7) + 0.1 * n3(x * f * 4.3, y * f * 4.3, t + 13)
  })
  const toWorld = (x: number, y: number): Pt => [(x / (res - 1) - 0.5) * SIZE, (y / (res - 1) - 0.5) * SIZE]

  const cam = camera({ yaw: v.view.yaw, pitch: v.view.pitch, roll: 0, distance: v.view.distance, fov: v.view.fov })
  const V = cam.view
  const eye = [
    -(V[0] * V[12] + V[1] * V[13] + V[2] * V[14]),
    -(V[4] * V[12] + V[5] * V[13] + V[6] * V[14]),
    -(V[8] * V[12] + V[9] * V[13] + V[10] * V[14]),
  ]
  // framing from a rotation-independent reference: the box of the tallest possible terrace stack
  const H = K * v.terraces.step * 1.15
  const ref: Pt[] = []
  for (const x of [-1, 1]) for (const z of [-1, 1]) for (const y of [0, H]) ref.push(project(cam, [(x * SIZE) / 2, y, (z * SIZE) / 2]).pt)
  const [o, u] = fitToArea([[0, 0], [1, 0]], area, ref)
  const sc = u[0] - o[0]
  const toPage = (x: number, y: number, z: number): Pt => {
    const p = project(cam, [x, y, z]).pt
    return [p[0] * sc + o[0], p[1] * sc + o[1]]
  }

  const thresholds: number[] = []
  for (let k = 0; k < K; k++) thresholds.push(v.terraces.base + ((v.terraces.top - v.terraces.base) * k) / Math.max(1, K - 1))
  const e = v.terrain.clean
  const cleaned = thresholds.map((th) => {
    let polys: Poly[] = contourLines(grid, res, res, [th], toWorld)
    if (e > 0 && polys.length) polys = offset(offset(simplifyLines(polys, 0.3), -e, 'miter'), e, 'miter')
    return simplifyLines(polys, 0.25).filter((r) => r.length >= 4 && Math.abs(area2(r)) > 4)
  })

  const lines: Pt[][] = []
  const spacing = v.terraces.wallSpacing
  let mask: Poly[] = [] // projected columns of all higher terraces
  for (let k = K - 1; k >= 0; k--) {
    const rings = cleaned[k]
    if (!rings.length) continue
    const topY = (k + 1) * step
    const baseY = k * step
    // the largest ring is an outer boundary: its winding says which side of an edge is solid
    let big = rings[0]
    for (const r of rings) if (Math.abs(area2(r)) > Math.abs(area2(big))) big = r
    const sgn = area2(big) > 0 ? 1 : -1

    const out: Pt[][] = []
    const topPolys: Poly[] = []
    const walls: Poly[] = []
    let screenSign = 1
    for (const r of rings) {
      const n = r.length
      const T = r.map((p) => toPage(p[0], topY, p[1]))
      const B = r.map((p) => toPage(p[0], baseY, p[1]))
      topPolys.push(T)
      if (r === big) screenSign = Math.sign(area2(T)) || 1
      out.push(T.concat([T[0]]))
      let carry = 0
      let base: Pt[] = []
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n
        const a = r[i]
        const b = r[j]
        const dx = b[0] - a[0]
        const dz = b[1] - a[1]
        const len = Math.hypot(dx, dz)
        // outward normal in plan (x, z); the solid is on the left of the direction for positive area
        const facing = sgn * dz * (eye[0] - (a[0] + b[0]) / 2) - sgn * dx * (eye[2] - (a[1] + b[1]) / 2) > 0
        if (!facing) {
          if (base.length > 1) out.push(base)
          base = []
          carry = 0
          continue
        }
        walls.push([T[i], T[j], B[j], B[i]])
        if (!base.length) base.push(B[i])
        base.push(B[j])
        let d = carry === 0 ? 0 : spacing - carry
        for (; d < len; d += spacing) {
          const s = d / len
          const x = a[0] + dx * s
          const z = a[1] + dz * s
          out.push([toPage(x, topY, z), toPage(x, baseY, z)])
        }
        carry = (carry + len) % spacing
      }
      if (base.length > 1) out.push(base)
    }
    lines.push(...clipLinesOutside(out, mask))
    // the column's silhouette hides everything lower; quads are wound like the outer top ring
    const solid: Poly[] = topPolys.slice()
    for (const q of walls) solid.push(Math.sign(area2(q)) === screenSign ? q : q.slice().reverse())
    mask = union(mask.concat(solid))
  }
  return { width, height, lines: simplifyLines(lines, 0.03) }
}

export default defineSketch({ id: 'noise_islands', title: 'Noise islands', props, draw })
