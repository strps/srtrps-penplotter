import { types, type ISheetObject } from '@theatre/core'
import { Delaunay } from 'd3-delaunay'
import { rad, type Pt, type Seg } from '../../tools/geometry'
import { hatch, spacingForTone } from '../../tools/hatching'
import { noise3 } from '../../tools/noise'
import { page } from '../../tools/paper'
import { camera, fitToArea, hiddenLineRender, project, type Vec3 } from '../../tools/projection'
import { rng } from '../../tools/random'
import { poissonPoints } from '../../tools/voronoi'
import { defineSketch, type Drawing } from '../../tools/sketch'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  terrain: types.compound({
    spacing: types.number(9, { range: [4, 20] }), // mm between mesh points
    amplitude: types.number(30, { range: [0, 120] }), // height in mm
    scale: types.number(140, { range: [30, 400] }), // mm per noise feature
    octaves: types.number(4, { range: [1, 6] }),
    time: types.number(0, { range: [0, 100] }), // 3rd noise dimension, animate this
  }),
  view: types.compound({
    yaw: types.number(-20, { range: [-180, 180] }),
    pitch: types.number(32, { range: [5, 85] }),
    distance: types.number(520, { range: [200, 1500] }),
    fov: types.number(35, { range: [10, 90] }),
  }),
  light: types.compound({
    azimuth: types.number(235, { range: [0, 360] }), // degrees around the vertical axis
    elevation: types.number(35, { range: [5, 90] }),
    hatchAngle: types.number(35, { range: [0, 180] }),
    density: types.number(0.8, { range: [0, 2] }), // scales how dark the shaded faces get
    wire: types.boolean(true), // draw triangle edges
  }),
}

type Values = ISheetObject<typeof props>['value']

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const rand = rng(`landscape:${seed}`)
  const sp = v.terrain.spacing

  // perimeter points keep the silhouette a clean rectangle, interior points are blue noise
  const pts2: Pt[] = []
  const nx = Math.max(1, Math.round(area.width / sp))
  const ny = Math.max(1, Math.round(area.height / sp))
  for (let i = 0; i <= nx; i++) {
    pts2.push([area.x + (area.width * i) / nx, area.y], [area.x + (area.width * i) / nx, area.y + area.height])
  }
  for (let j = 1; j < ny; j++) {
    pts2.push([area.x, area.y + (area.height * j) / ny], [area.x + area.width, area.y + (area.height * j) / ny])
  }
  const inset = sp * 0.75
  pts2.push(
    ...poissonPoints(
      { x: area.x + inset, y: area.y + inset, width: area.width - 2 * inset, height: area.height - 2 * inset },
      sp * 0.85,
      sp * 0.85,
      undefined,
      rand,
    ),
  )

  // heights from fractal 3D noise; the plane is centred on the origin, y is up
  const n3 = noise3(seed)
  const inv = 1 / v.terrain.scale
  const oct = Math.max(1, Math.round(v.terrain.octaves))
  const cx = area.x + area.width / 2
  const cy = area.y + area.height / 2
  const world: Vec3[] = pts2.map(([x, y]) => {
    let sum = 0
    let amp = 1
    let freq = 1
    let norm = 0
    for (let o = 0; o < oct; o++) {
      sum += amp * n3(x * inv * freq, y * inv * freq, v.terrain.time * 0.05 * freq)
      norm += amp
      amp *= 0.5
      freq *= 2
    }
    return [x - cx, (sum / norm) * v.terrain.amplitude, y - cy]
  })

  const tri = Delaunay.from(pts2).triangles
  const faces: [number, number, number][] = []
  for (let t = 0; t < tri.length; t += 3) {
    // order so every face is counter-clockwise seen from above (+y)
    const [a, b, c] = [tri[t], tri[t + 1], tri[t + 2]]
    const ux = world[b][0] - world[a][0]
    const uz = world[b][2] - world[a][2]
    const wx = world[c][0] - world[a][0]
    const wz = world[c][2] - world[a][2]
    faces.push(ux * wz - uz * wx < 0 ? [a, b, c] : [a, c, b])
  }

  const cam = camera({ yaw: v.view.yaw, pitch: v.view.pitch, roll: 0, distance: v.view.distance, fov: v.view.fov })
  const proj = world.map((p) => project(cam, p))
  // fit to the box the terrain can occupy, so framing stays steady while it animates
  const A = v.terrain.amplitude
  const ref: Pt[] = []
  for (const y of [-A, A])
    for (const x of [-1, 1]) for (const z of [-1, 1]) ref.push(project(cam, [x * (area.width / 2), y, z * (area.height / 2)]).pt)
  const screen = fitToArea(proj.map((p) => p.pt), area, ref)

  const az = rad(v.light.azimuth)
  const el = rad(v.light.elevation)
  const light: Vec3 = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]
  const depth = faces.map(([a, b, c]) => (proj[a].depth + proj[b].depth + proj[c].depth) / 3)
  const tone = faces.map(([a, b, c]) => {
    const A = world[a]
    const B = world[b]
    const C = world[c]
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2]
    const wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2]
    // normal pointing up for counter-clockwise-from-above faces
    let nx_ = uy * wz - uz * wy
    let ny_ = uz * wx - ux * wz
    let nz_ = ux * wy - uy * wx
    const len = Math.hypot(nx_, ny_, nz_) || 1
    nx_ /= len; ny_ /= len; nz_ /= len
    if (ny_ < 0) { nx_ = -nx_; ny_ = -ny_; nz_ = -nz_ }
    const lambert = Math.max(0, nx_ * light[0] + ny_ * light[1] + nz_ * light[2])
    return Math.min(1, (1 - lambert) * v.light.density)
  })

  const lines = hiddenLineRender(screen, faces, depth, {
    edge: v.light.wire ? undefined : () => false,
    fill: (f): Seg[] => {
      if (tone[f] < 0.15) return []
      const [a, b, c] = faces[f]
      return hatch([screen[a], screen[b], screen[c]], spacingForTone(tone[f], 0.8, 6), v.light.hatchAngle)
    },
  })
  return { width, height, lines }
}

export default defineSketch({ id: 'delaunay_landscape', title: 'Delaunay landscape', props, draw })
