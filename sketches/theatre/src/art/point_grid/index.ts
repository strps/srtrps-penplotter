import { types, type ISheetObject } from '@theatre/core'
import type { Pt } from '../../tools/geometry'
import { colorProps, page, pageProps } from '../../tools/paper'
import { defineSketch, type Drawing } from '../../tools/sketch'

const props = {
  page: pageProps(),
  colors: colorProps(),
  grid: types.compound({
    cols: types.number(20, { range: [1, 200], nudgeMultiplier: 1 }),
    rows: types.number(28, { range: [1, 200], nudgeMultiplier: 1 }),
    square: types.boolean(true), // same spacing both ways, grid centred in the area
  }),
  mark: types.compound({
    // dot: a zero-length line, so the pen just touches down at each point
    shape: types.stringLiteral('dot', { dot: 'Dot', cross: 'Cross', circle: 'Circle' }),
    size: types.number(1.5, { range: [0.1, 20] }), // mm, cross / circle width
    segments: types.number(16, { range: [3, 64], nudgeMultiplier: 1 }), // circle resolution
  }),
}

type Values = ISheetObject<typeof props>['value']
type Mark = Values['mark']

function mark([x, y]: Pt, m: Mark): Pt[][] {
  const r = Math.max(0.05, m.size) / 2
  if (m.shape === 'cross') {
    return [
      [[x - r, y], [x + r, y]],
      [[x, y - r], [x, y + r]],
    ]
  }
  if (m.shape === 'circle') {
    const n = Math.max(3, Math.round(m.segments))
    return [Array.from({ length: n + 1 }, (_, i) => {
      const a = (2 * Math.PI * i) / n
      return [x + r * Math.cos(a), y + r * Math.sin(a)] as Pt
    })]
  }
  return [[[x, y], [x, y]]]
}

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page)
  const cols = Math.max(1, Math.round(v.grid.cols))
  const rows = Math.max(1, Math.round(v.grid.rows))

  // keep marks inside the area: points are inset by the mark radius
  const inset = v.mark.shape === 'dot' ? 0 : Math.max(0.05, v.mark.size) / 2
  const w = Math.max(0, area.width - 2 * inset)
  const h = Math.max(0, area.height - 2 * inset)
  let dx = cols > 1 ? w / (cols - 1) : 0
  let dy = rows > 1 ? h / (rows - 1) : 0
  if (v.grid.square) {
    const d = Math.min(cols > 1 ? dx : Infinity, rows > 1 ? dy : Infinity)
    dx = dy = Number.isFinite(d) ? d : 0
  }
  const x0 = area.x + area.width / 2 - (dx * (cols - 1)) / 2
  const y0 = area.y + area.height / 2 - (dy * (rows - 1)) / 2

  const lines: Pt[][] = []
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) lines.push(...mark([x0 + i * dx, y0 + j * dy], v.mark))
  }
  return { width, height, lines }
}

export default defineSketch({ id: 'point_grid', title: 'Point grid', props, draw })
