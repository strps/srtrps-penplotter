import { types, type ISheetObject } from '@theatre/core'
import type { Pt } from '../../tools/geometry'
import { simplifyLines } from '../../tools/lines'
import { noise2 } from '../../tools/noise'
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
    rows: types.number(44, { range: [8, 63] }), // spectra shown (live: at most the history length)
    points: types.number(96, { range: [24, 64 * 3] }), // samples per row, interpolated from the 64 bands
    amp: types.number(70, { range: [5, 200] }), // world height of a full-scale band
    time: types.number(0, { range: [0, 100] }), // scrolls the fallback spectra (no audio)
    speed: types.number(6, { range: [0, 30] }), // rows per time unit of that scroll
    roughness: types.number(1.6, { range: [0.3, 5] }), // fallback: detail across the bands
  }),
  view: types.compound({
    yaw: types.number(0, { range: [-60, 60] }),
    pitch: types.number(28, { range: [5, 80] }),
    distance: types.number(470, { range: [200, 1200] }),
    fov: types.number(32, { range: [10, 90] }),
  }),
}

type Values = ISheetObject<typeof props>['value']

const W = 220 // world width of the spectrum
const DEPTH = 160 // world depth of all rows
const BAND = 64

/** stand-in spectrum: a bass-heavy tilt with seeded peaks that drift row by row */
function fakeRow(n: (x: number, y: number) => number, r: number, rough: number): Float32Array {
  const row = new Float32Array(BAND)
  for (let b = 0; b < BAND; b++) {
    const x = b / (BAND - 1)
    const tilt = 0.95 - 0.7 * x
    const peaks = 0.5 + 0.5 * n(x * rough * 3, r * 0.17)
    const fine = 0.5 + 0.5 * n(x * rough * 11 + 40, r * 0.5)
    row[b] = Math.min(1, Math.max(0, tilt * (0.75 * peaks + 0.25 * fine)))
  }
  return row
}

function draw(v: Values, ctx: DrawContext): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const n2 = noise2(Math.round(v.seed))
  const nRows = Math.round(v.terrain.rows)
  const nPts = Math.round(v.terrain.points)

  // row 0 is the nearest and newest; live audio supplies the current spectrum plus its history
  let spectra: ArrayLike<number>[]
  if (ctx.audio) {
    spectra = [ctx.audio.spectrum, ...ctx.audio.history].slice(0, nRows)
  } else {
    const shift = v.terrain.time * v.terrain.speed
    spectra = []
    for (let r = 0; r < nRows; r++) spectra.push(fakeRow(n2, r - shift, v.terrain.roughness))
  }

  const cam = camera({ yaw: v.view.yaw, pitch: v.view.pitch, roll: 0, distance: v.view.distance, fov: v.view.fov })
  const amp = v.terrain.amp
  const zOf = (r: number) => DEPTH / 2 - (r / Math.max(1, nRows - 1)) * DEPTH
  const ref: Pt[] = []
  for (const x of [-W / 2, W / 2]) for (const z of [-DEPTH / 2, DEPTH / 2]) for (const y of [0, amp]) ref.push(project(cam, [x, y, z]).pt)
  const [o, u] = fitToArea([[0, 0], [1, 0]], area, ref)
  const sc = u[0] - o[0]

  // horizon[bucket] = smallest screen y (highest on paper) drawn so far; nearer rows fill it first
  const BUCKETS = 480
  const bw = area.width / BUCKETS
  const horizon = new Float64Array(BUCKETS).fill(Infinity)
  const out: Pt[][] = []

  for (let r = 0; r < spectra.length; r++) {
    const s = spectra[r]
    const z = zOf(r)
    const pts: Pt[] = []
    for (let i = 0; i < nPts; i++) {
      const f = (i / (nPts - 1)) * (BAND - 1)
      const b0 = Math.floor(f)
      const b1 = Math.min(BAND - 1, b0 + 1)
      const val = s[b0] + (s[b1] - s[b0]) * (f - b0)
      const p = project(cam, [(i / (nPts - 1) - 0.5) * W, val * amp, z]).pt
      pts.push([p[0] * sc + o[0], p[1] * sc + o[1]])
    }
    // sample finely so the cut against the horizon is accurate to about one bucket
    const samples: { x: number; y: number; vis: boolean; bucket: number }[] = []
    for (let i = 0; i < pts.length - 1; i++) {
      const [x0, y0] = pts[i]
      const [x1, y1] = pts[i + 1]
      const steps = Math.max(1, Math.ceil(Math.abs(x1 - x0) / bw))
      for (let k = i === 0 ? 0 : 1; k <= steps; k++) {
        const t = k / steps
        const x = x0 + (x1 - x0) * t
        const y = y0 + (y1 - y0) * t
        const bucket = Math.min(BUCKETS - 1, Math.max(0, Math.floor((x - area.x) / bw)))
        samples.push({ x, y, vis: y < horizon[bucket] - 1e-6, bucket })
      }
    }
    let run: Pt[] = []
    for (const q of samples) {
      if (q.vis) run.push([q.x, q.y])
      else {
        if (run.length > 1) out.push(run)
        run = []
      }
    }
    if (run.length > 1) out.push(run)
    for (const q of samples) if (q.y < horizon[q.bucket]) horizon[q.bucket] = q.y
  }
  return { width, height, lines: simplifyLines(out, 0.04) }
}

export default defineSketch({ id: 'sound_terrain', title: 'Sound terrain', props, draw })
