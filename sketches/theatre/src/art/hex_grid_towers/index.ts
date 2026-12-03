import { types, type ISheetObject } from '@theatre/core'
import { bbox, convexHull, occluder, rad, subtract, type Occluder, type Pt, type Seg } from '../../tools/geometry'
import { crossHatch, hatch, spacingForTone } from '../../tools/hatching'
import { colorProps, page, pageProps } from '../../tools/paper'
import { defineSketch, type Drawing } from '../../tools/sketch'

/** Sine wave controls, measured from the board centre. */
const wave = (
  d: { base: number; amp: number; freq: number; phase: number; angle: number; radial: boolean },
  range: [number, number],
) =>
  types.compound({
    base: types.number(d.base, { range }),
    amp: types.number(d.amp, { range: [0, range[1]] }),
    freq: types.number(d.freq), // cycles from centre to board edge; unbounded
    phase: types.number(d.phase, { range: [-360, 360] }), // degrees
    angle: types.number(d.angle, { range: [-180, 180] }), // wave direction, degrees
    radial: types.boolean(d.radial), // ripple out from the centre, else a linear wave through it
  })

const props = {
  page: pageProps(),
  colors: colorProps(),
  board: types.compound({
    rings: types.number(5, { range: [0, 15], nudgeMultiplier: 1 }), // cells from the centre to the edge
    squash: types.number(0.577, { range: [0.1, 1] }), // 0.577 = isometric
    pointy: types.boolean(false),
    showGrid: types.boolean(true),
    // auto: re-fit to the current prisms every frame (best for a single print).
    // fixed: frame the board for a constant prism height, so it stays still while heights animate.
    fit: types.stringLiteral('auto', { auto: 'Auto', fixed: 'Fixed' }),
    headroom: types.number(1.8, { range: [0, 10] }), // fixed fit: tallest prism to leave room for, in cell radii
  }),
  // prism height, in cell radii
  height: wave({ base: 1, amp: 0.8, freq: 1, phase: 0, angle: 0, radial: true }, [0, 5]),
  // prism width, as a fraction of the cell
  width: wave({ base: 0.6, amp: 0.25, freq: 1, phase: 90, angle: 90, radial: true }, [0, 1]),
  // side shading: faces turned away from the light get denser hatching
  shading: types.compound({
    pattern: types.stringLiteral('contour', {
      none: 'None',
      lines: 'Lines',
      cross: 'Cross',
      vertical: 'Vertical',
      contour: 'Contour',
    }),
    angle: types.number(45, { range: [-180, 180] }), // degrees, for lines / cross
    min: types.number(0.4, { range: [0.1, 5] }), // mm spacing in full shadow
    max: types.number(3, { range: [0.1, 10] }), // mm spacing at the lightest hatched tone
    lightAngle: types.number(150, { range: [-180, 360] }), // light direction on the floor, degrees
    cutoff: types.number(0.15, { range: [0, 1] }), // faces lighter than this stay blank
  }),
}

type Values = ISheetObject<typeof props>['value']
type Wave = Values['height']
type Shading = Values['shading']

/** One hexagon of the board: axial coords, centre and 6 vertices (mm). */
interface Cell {
  q: number
  r: number
  cx: number
  cy: number
  vertices: Pt[]
}

/** A visible side face of a prism, in screen space. */
interface Face {
  quad: Pt[]
  normal: number // outward normal direction on the floor, degrees
  slope: number // screen angle of its bottom edge, degrees
}

/** Cells forming a big hexagon `rings` cells out from the centre one, at (ox, oy).
 *  `radius` is the cell circumradius before squashing. */
function hexBoard(rings: number, radius: number, squash: number, pointy: boolean, ox = 0, oy = 0): Cell[] {
  const offset = pointy ? 30 : 0
  const unit: Pt[] = Array.from({ length: 6 }, (_, i) => [
    radius * Math.cos(rad(60 * i + offset)),
    radius * Math.sin(rad(60 * i + offset)) * squash,
  ])

  const cells: Cell[] = []
  for (let q = -rings; q <= rings; q++) {
    for (let r = Math.max(-rings, -q - rings); r <= Math.min(rings, -q + rings); r++) {
      let x: number, y: number
      if (pointy) [x, y] = [Math.sqrt(3) * radius * (q + r / 2), 1.5 * radius * r]
      else [x, y] = [1.5 * radius * q, Math.sqrt(3) * radius * (r + q / 2)]
      x += ox
      y = y * squash + oy
      cells.push({ q, r, cx: x, cy: y, vertices: unit.map(([vx, vy]) => [x + vx, y + vy]) })
    }
  }
  return cells
}

/** Hexagonal prism standing on `cell`, shrunk by `scale`, extruded up by `height`.
 *  Edges and faces are only the visible ones (back edges already removed). */
function prism(cell: Cell, scale: number, height: number, pointy: boolean) {
  const base: Pt[] = cell.vertices.map(([x, y]) => [cell.cx + (x - cell.cx) * scale, cell.cy + (y - cell.cy) * scale])
  const top: Pt[] = base.map(([x, y]) => [x, y - height])

  const edges: Seg[] = top.map((p, i) => [p, top[(i + 1) % 6]])
  const faces: Face[] = []
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6
    // side face i..j faces the viewer when its midpoint is below the centre
    if ((base[i][1] + base[j][1]) / 2 > cell.cy + 1e-9) {
      edges.push([base[i], base[j]], [base[i], top[i]], [base[j], top[j]])
      if (height > 1e-9) {
        const slope = (Math.atan2(base[j][1] - base[i][1], base[j][0] - base[i][0]) * 180) / Math.PI
        faces.push({ quad: [base[i], base[j], top[j], top[i]], normal: 60 * i + 30 + (pointy ? 30 : 0), slope })
      }
    }
  }
  return { silhouette: convexHull([...base, ...top]), edges, faces }
}

function waveAt(w: Wave, x: number, y: number): number {
  const t = w.radial ? Math.hypot(x, y) : x * Math.cos(rad(w.angle)) + y * Math.sin(rad(w.angle))
  return w.base + w.amp * Math.sin(2 * Math.PI * w.freq * t + rad(w.phase))
}

/** Hatch lines for a face, density from how much it turns away from the light. */
function shade(face: Face, s: Shading): Seg[] {
  const lit = Math.max(0, Math.cos(rad(face.normal - s.lightAngle)))
  const tone = 1 - lit
  if (s.pattern === 'none' || tone < s.cutoff) return []
  const spacing = spacingForTone(tone, Math.max(0.05, s.min), Math.max(0.05, s.max))
  if (s.pattern === 'cross') return crossHatch(face.quad, spacing, s.angle)
  const angle = { lines: s.angle, vertical: 90, contour: face.slope }[s.pattern]
  return hatch(face.quad, spacing, angle)
}

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page)
  const rings = Math.max(0, Math.round(v.board.rings))
  const squash = Math.max(0.05, v.board.squash)
  const { pointy } = v.board

  // lay out at unit radius to find sizes, then scale and centre to fit the area
  const unitCells = hexBoard(rings, 1, squash, pointy)
  // floor positions (undo the squash), normalised so the board edge is at 1
  const extent = Math.max(...unitCells.map((c) => Math.hypot(c.cx, c.cy / squash))) || 1
  const heights: number[] = []
  const widths: number[] = []
  for (const c of unitCells) {
    const x = c.cx / extent
    const y = c.cy / squash / extent
    heights.push(Math.max(0, waveAt(v.height, x, y)))
    widths.push(Math.min(1, Math.max(0.05, waveAt(v.width, x, y))))
  }
  // auto frames the prisms as they are now; fixed frames only the floor plus a constant headroom,
  // so the base grid keeps its position and scale while height / width are animated
  const box =
    v.board.fit === 'fixed'
      ? bbox(unitCells.flatMap((c) => prism(c, 1, Math.max(0, v.board.headroom), pointy).silhouette))
      : bbox(unitCells.flatMap((c, i) => [...c.vertices, ...prism(c, widths[i], heights[i], pointy).silhouette]))
  const fit = Math.min(area.width / (box.maxX - box.minX), area.height / (box.maxY - box.minY))
  const ox = area.x + area.width / 2 - ((box.minX + box.maxX) / 2) * fit
  const oy = area.y + area.height / 2 - ((box.minY + box.maxY) / 2) * fit
  const cells = hexBoard(rings, fit, squash, pointy, ox, oy)

  const lines: Pt[][] = []
  const occluders: Occluder[] = []
  const emit = (segs: Seg[]) => {
    for (const s of segs) for (const piece of subtract(s, occluders)) lines.push(piece)
  }

  // front to back: each prism is hidden by everything drawn before it
  const order = cells.map((_, i) => i).sort((a, b) => cells[b].cy - cells[a].cy)
  for (const i of order) {
    const p = prism(cells[i], widths[i], heights[i] * fit, pointy)
    emit(p.edges)
    for (const face of p.faces) emit(shade(face, v.shading))
    occluders.push(occluder(p.silhouette))
  }

  if (v.board.showGrid) {
    // the floor is behind every prism; shared borders drawn once
    const seen = new Set<string>()
    const key = ([x, y]: Pt) => `${x.toFixed(3)},${y.toFixed(3)}`
    const borders: Seg[] = []
    for (const c of cells) {
      c.vertices.forEach((a, i) => {
        const b = c.vertices[(i + 1) % 6]
        const k = [key(a), key(b)].sort().join('|')
        if (!seen.has(k)) {
          seen.add(k)
          borders.push([a, b])
        }
      })
    }
    emit(borders)
  }

  return { width, height, lines }
}

export default defineSketch({ id: 'hex_grid_towers', title: 'Hex grid towers', props, draw })
