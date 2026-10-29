/** 3D camera, projection to page mm and hidden-line removal for triangle meshes. */

import Flatbush from 'flatbush'
import { mat4, vec4 } from 'gl-matrix'
import { occluder, subtract, type Pt, type Seg } from './geometry'
import type { Area } from './paper'

export type Vec3 = [number, number, number]

export interface CameraOptions {
  yaw: number // degrees, orbit around the vertical axis
  pitch: number // degrees, positive looks down on the scene
  roll: number // degrees
  distance: number // eye distance from the origin (world units)
  fov: number // vertical field of view in degrees (ortho: sets the visible height)
  ortho?: boolean
}

export interface Camera {
  view: mat4
  viewProj: mat4
}

const D2R = Math.PI / 180

/** Orbit camera looking at the origin; world is y-up, +x right. */
export function camera({ yaw, pitch, roll, distance, fov, ortho = false }: CameraOptions): Camera {
  const view = mat4.create()
  mat4.rotateZ(view, view, roll * D2R)
  mat4.translate(view, view, [0, 0, -distance])
  mat4.rotateX(view, view, pitch * D2R)
  mat4.rotateY(view, view, yaw * D2R)
  const proj = mat4.create()
  const f = Math.min(Math.max(fov, 1), 170) * D2R
  if (ortho) {
    const h = distance * Math.tan(f / 2)
    mat4.ortho(proj, -h, h, -h, h, 0.1, distance * 20)
  } else {
    mat4.perspective(proj, f, 1, 0.1, distance * 20)
  }
  const viewProj = mat4.multiply(mat4.create(), proj, view)
  return { view, viewProj }
}

const tmp = vec4.create()

/** Projects a world point to unscaled screen coordinates (y down). depth = distance in front of the eye. */
export function project(cam: Camera, p: Vec3): { pt: Pt; depth: number } {
  vec4.set(tmp, p[0], p[1], p[2], 1)
  vec4.transformMat4(tmp, tmp, cam.viewProj)
  const w = tmp[3] || 1e-9
  const m = cam.view
  const depth = -(m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14])
  return { pt: [tmp[0] / w, -tmp[1] / w], depth }
}

/**
 * Uniformly scales and centres `pts` into `area`. The scale is measured from `ref`
 * (default `pts`); pass a rotation-independent reference so the size does not jump while animating.
 */
export function fitToArea(pts: Pt[], area: Area, ref: Pt[] = pts, fill = 1): Pt[] {
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  for (const [x, y] of ref) {
    if (x < minX) minX = x
    if (x > maxX) maxX = x
    if (y < minY) minY = y
    if (y > maxY) maxY = y
  }
  const s = fill * Math.min(area.width / Math.max(maxX - minX, 1e-9), area.height / Math.max(maxY - minY, 1e-9))
  const ox = area.x + area.width / 2 - ((minX + maxX) / 2) * s
  const oy = area.y + area.height / 2 - ((minY + maxY) / 2) * s
  return pts.map(([x, y]): Pt => [x * s + ox, y * s + oy])
}

const signedArea = (a: Pt, b: Pt, c: Pt) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])

/** True when the triangle's screen winding shows its front side (counter-clockwise in world space seen from outside). */
export const isFrontFacing = (a: Pt, b: Pt, c: Pt) => signedArea(a, b, c) < 0

export interface HiddenLineOptions {
  /** Return false to skip an edge (e.g. the diagonal of a split quad). */
  edge?: (a: number, b: number) => boolean
  /** Extra segments owned by a face (hatching); they are hidden like edges. */
  fill?: (face: number) => Seg[]
}

/**
 * Hidden-line removal for a triangle mesh already in page coordinates.
 * Faces are processed front to back; each owned segment is cut against the nearer faces only.
 * An edge shared by two faces is drawn once, owned by the nearer one. Nearer faces are found
 * through a static flatbush index of the face bounding boxes, so cost stays near-linear.
 */
export function hiddenLineRender(
  pts: Pt[],
  faces: [number, number, number][],
  depth: ArrayLike<number>,
  opts: HiddenLineOptions = {},
): Pt[][] {
  const live: number[] = []
  for (let f = 0; f < faces.length; f++) {
    const [i, j, k] = faces[f]
    if (Math.abs(signedArea(pts[i], pts[j], pts[k])) > 1e-6) live.push(f)
  }
  if (!live.length) return []
  live.sort((a, b) => depth[a] - depth[b] || a - b)

  const rank = new Int32Array(faces.length).fill(-1)
  const occ = live.map((f, r) => {
    rank[f] = r
    const [i, j, k] = faces[f]
    return occluder([pts[i], pts[j], pts[k]])
  })
  const index = new Flatbush(live.length)
  for (const o of occ) index.add(o.box.minX, o.box.minY, o.box.maxX, o.box.maxY)
  index.finish()

  // each edge belongs to the nearest live face that has it
  const n = pts.length
  const owner = new Map<number, number>()
  for (let r = 0; r < live.length; r++) {
    const [i, j, k] = faces[live[r]]
    for (const [a, b] of [[i, j], [j, k], [k, i]]) {
      const key = Math.min(a, b) * n + Math.max(a, b)
      if (!owner.has(key)) owner.set(key, r)
    }
  }

  const out: Pt[][] = []
  const emit = (seg: Seg, r: number) => {
    const minX = Math.min(seg[0][0], seg[1][0])
    const maxX = Math.max(seg[0][0], seg[1][0])
    const minY = Math.min(seg[0][1], seg[1][1])
    const maxY = Math.max(seg[0][1], seg[1][1])
    const near = r === 0 ? [] : index.search(minX, minY, maxX, maxY, (q) => q < r).map((q) => occ[q])
    for (const [a, b] of subtract(seg, near)) out.push([a, b])
  }
  for (let r = 0; r < live.length; r++) {
    const f = live[r]
    const [i, j, k] = faces[f]
    for (const [a, b] of [[i, j], [j, k], [k, i]]) {
      if (owner.get(Math.min(a, b) * n + Math.max(a, b)) !== r) continue
      if (opts.edge && !opts.edge(a, b)) continue
      emit([pts[a], pts[b]], r)
    }
    if (opts.fill) for (const seg of opts.fill(f)) emit(seg, r)
  }
  return out
}
