import { types, type ISheetObject } from '@theatre/core'
import { mat4, vec3 } from 'gl-matrix'
import { rad, type Pt, type Seg } from '../../tools/geometry'
import { hatch, spacingForTone } from '../../tools/hatching'
import { noise3 } from '../../tools/noise'
import { page } from '../../tools/paper'
import { camera, fitToArea, hiddenLineRender, isFrontFacing, project, type Vec3 } from '../../tools/projection'
import { defineSketch, type Drawing } from '../../tools/sketch'

const props = {
  page: types.compound({
    size: types.stringLiteral('a4', { a3: 'A3', a4: 'A4', a5: 'A5', letter: 'Letter' }),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
  }),
  seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
  shape: types.compound({
    kind: types.stringLiteral('sphere', { sphere: 'Sphere', torus: 'Torus' }),
    segments: types.number(32, { range: [8, 64] }), // around
    rings: types.number(20, { range: [6, 40] }), // from pole to pole / around the tube
    tube: types.number(0.4, { range: [0.1, 0.7] }), // torus tube radius relative to the ring radius
  }),
  noise: types.compound({
    amount: types.number(0.16, { range: [0, 0.8] }), // radial displacement, fraction of the radius
    frequency: types.number(1.1, { range: [0.2, 5] }),
    time: types.number(0, { range: [0, 100] }), // 3rd noise dimension, animate this
  }),
  rotation: types.compound({
    x: types.number(20, { range: [-360, 360] }),
    y: types.number(30, { range: [-360, 360] }),
    z: types.number(0, { range: [-360, 360] }),
  }),
  view: types.compound({
    yaw: types.number(0, { range: [-180, 180] }),
    pitch: types.number(15, { range: [-80, 80] }),
    distance: types.number(420, { range: [150, 1200] }),
    fov: types.number(35, { range: [10, 90] }),
  }),
  shading: types.compound({
    hatch: types.boolean(true),
    azimuth: types.number(300, { range: [0, 360] }),
    elevation: types.number(40, { range: [-90, 90] }),
    angle: types.number(40, { range: [0, 180] }),
  }),
}

type Values = ISheetObject<typeof props>['value']

const R = 100 // base radius in world units

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page.size, v.page.landscape, v.page.margin)
  const seed = Math.round(v.seed)
  const n3 = noise3(seed)
  const nu = Math.round(v.shape.segments)
  const nv = Math.round(v.shape.rings)
  const torus = v.shape.kind === 'torus'
  const tubeR = R * v.shape.tube
  const ringR = R * (1 - v.shape.tube * 0.5)

  const model = mat4.create()
  mat4.rotateZ(model, model, rad(v.rotation.z))
  mat4.rotateX(model, model, rad(v.rotation.x))
  mat4.rotateY(model, model, rad(v.rotation.y))

  // grid of vertices: u wraps around; v runs pole to pole (sphere, v=0..nv) or wraps (torus)
  const rows = torus ? nv : nv + 1
  const world: Vec3[] = []
  const f = v.noise.frequency
  const t = v.noise.time * 0.05
  const p = vec3.create()
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < nu; i++) {
      const u = (i / nu) * Math.PI * 2
      let dir: Vec3
      let base: Vec3
      if (torus) {
        const w = (j / nv) * Math.PI * 2
        dir = [Math.cos(u) * Math.cos(w), Math.sin(w), Math.sin(u) * Math.cos(w)]
        base = [Math.cos(u) * (ringR + tubeR * Math.cos(w)), tubeR * Math.sin(w), Math.sin(u) * (ringR + tubeR * Math.cos(w))]
      } else {
        const w = (j / nv) * Math.PI - Math.PI / 2
        dir = [Math.cos(u) * Math.cos(w), Math.sin(w), Math.sin(u) * Math.cos(w)]
        base = [dir[0] * R, dir[1] * R, dir[2] * R]
      }
      const k = 1 + v.noise.amount * n3(dir[0] * f, dir[1] * f + t, dir[2] * f)
      vec3.set(p, base[0] * k, base[1] * k, base[2] * k)
      vec3.transformMat4(p, p, model)
      world.push([p[0], p[1], p[2]])
    }
  }

  const cam = camera({ yaw: v.view.yaw, pitch: v.view.pitch, roll: 0, distance: v.view.distance, fov: v.view.fov })
  const proj = world.map((q) => project(cam, q))
  const extent = (torus ? R * 1.5 : R) * (1 + v.noise.amount)
  const ref: Pt[] = []
  for (const [x, y, z] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
    ref.push(project(cam, [x * extent, y * extent, z * extent]).pt)
  }
  const screen = fitToArea(
    proj.map((q) => q.pt),
    area,
    ref,
  )

  // quads -> triangles; keep only the ones facing the camera (closed surfaces)
  const idx = (i: number, j: number) => (j % rows) * nu + (i % nu)
  const faces: [number, number, number][] = []
  const diagonals = new Set<number>()
  const N = world.length
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = idx(i, j)
      const b = idx(i + 1, j)
      const c = idx(i + 1, j + 1)
      const d = idx(i, j + 1)
      diagonals.add(Math.min(a, c) * N + Math.max(a, c))
      // outward-facing winding for u around +y and v going up
      for (const tri of [[a, d, c], [a, c, b]] as [number, number, number][]) {
        if (isFrontFacing(screen[tri[0]], screen[tri[1]], screen[tri[2]])) faces.push(tri)
      }
    }
  }
  const toEye: Vec3 = [cam.view[2], cam.view[6], cam.view[10]]
  const depth = faces.map(([a, b, c]) => (proj[a].depth + proj[b].depth + proj[c].depth) / 3)

  const az = rad(v.shading.azimuth)
  const el = rad(v.shading.elevation)
  const light: Vec3 = [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)]
  // light is fixed relative to the camera-free world, so the object turns through the light
  const tone = (face: number) => {
    const [a, b, c] = faces[face]
    const A = world[a], B = world[b], C = world[c]
    const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2]
    const wx = C[0] - A[0], wy = C[1] - A[1], wz = C[2] - A[2]
    let nx = uy * wz - uz * wy
    let ny = uz * wx - ux * wz
    let nz = ux * wy - uy * wx
    const len = Math.hypot(nx, ny, nz) || 1
    nx /= len; ny /= len; nz /= len
    // visible faces point towards the camera: flip to match the view axis
    if (nx * toEye[0] + ny * toEye[1] + nz * toEye[2] < 0) { nx = -nx; ny = -ny; nz = -nz }
    return 1 - Math.max(0, nx * light[0] + ny * light[1] + nz * light[2])
  }

  const lines = hiddenLineRender(screen, faces, depth, {
    edge: (a, b) => !diagonals.has(Math.min(a, b) * N + Math.max(a, b)),
    fill: v.shading.hatch
      ? (face): Seg[] => {
          const tn = tone(face)
          if (tn < 0.6) return []
          const [a, b, c] = faces[face]
          return hatch([screen[a], screen[b], screen[c]], spacingForTone((tn - 0.45) * 1.8, 0.7, 5), v.shading.angle)
        }
      : undefined,
  })
  return { width, height, lines }
}

export default defineSketch({ id: 'noise_sphere', title: 'Noise sphere', props, draw })
