import { types, type ISheetObject } from '@theatre/core'
import type { Pt } from '../../tools/geometry'
import { colorProps, page, pageProps } from '../../tools/paper'
import { rng } from '../../tools/random'
import { defineSketch, type Drawing } from '../../tools/sketch'
import { ENTITIES, entityProps } from './entities'
import { Board, simulate, type Node, type Spawn } from './walkers'

const props = {
  page: pageProps(),
  colors: colorProps(),
  grid: types.compound({
    cols: types.number(21, { range: [1, 199], nudgeMultiplier: 2 }), // snapped to odd
    rows: types.number(29, { range: [1, 199], nudgeMultiplier: 2 }), // snapped to odd
    square: types.boolean(true), // same spacing both ways, grid centred in the area
  }),
  walkers: types.compound({
    seed: types.number(1, { range: [0, 9999], nudgeMultiplier: 1 }),
    count: types.number(12, { range: [0, 500], nudgeMultiplier: 1 }),
    maxSteps: types.number(400, { range: [1, 5000], nudgeMultiplier: 1 }), // per walker
    growth: types.number(1, { range: [0, 1] }), // keyframe 0 -> 1 to watch them grow
    minLength: types.number(2, { range: [1, 50], nudgeMultiplier: 1 }), // shorter lines are dropped
    // grow in one half / quarter, clipped at the centre line, and mirror it across
    mirror: types.stringLiteral('none', { none: 'None', x: 'Left-right', y: 'Top-bottom', both: 'Both' }),
  }),
  entities: types.compound(entityProps),
  mark: types.compound({
    // all points, only those no line passed through, or none
    show: types.stringLiteral('free', { all: 'All', free: 'Free', none: 'None' }),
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

// nearest odd count >= 1, so the grid always has a centre column / row
const odd = (n: number) => Math.max(1, 2 * Math.round((n - 1) / 2) + 1)

function draw(v: Values): Drawing {
  const { width, height, area } = page(v.page)
  const cols = odd(v.grid.cols)
  const rows = odd(v.grid.rows)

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

  const at = (i: number, j: number): Pt => [x0 + i * dx, y0 + j * dy]

  // mirroring: walkers live in the top-left half / quarter only. The centre column / row
  // is the last one in that region; stepping on it ends a walker, which then joins its
  // mirror image there into one continuous line. Odd counts guarantee the centre line.
  const mx = v.walkers.mirror === 'x' || v.walkers.mirror === 'both'
  const my = v.walkers.mirror === 'y' || v.walkers.mirror === 'both'
  const bc = mx ? (cols + 1) / 2 : cols
  const br = my ? (rows + 1) / 2 : rows
  const board = new Board(bc, br)
  for (let j = 0; j < br; j++) {
    for (let i = 0; i < bc; i++) {
      const onX = mx && i === bc - 1
      const onY = my && j === br - 1
      if (onX && onY) board.occupy(i, j) // centre point: four copies would meet there
      else if (onX || onY) board.stops[j * bc + i] = 1
    }
  }

  // walkers: spawn on random points, types picked by weight
  const seed = Math.round(v.walkers.seed)
  const rand = rng(`point_grid:${seed}`)
  const kinds = Object.keys(ENTITIES).filter((k) => v.entities[k as keyof Values['entities']].weight > 0)
  const total = kinds.reduce((a, k) => a + v.entities[k as keyof Values['entities']].weight, 0)
  const spawns: Spawn[] = []
  const count = Math.min(bc * br, Math.max(0, Math.round(v.walkers.count)))
  for (let n = 0; n < count && total > 0; n++) {
    let r = rand() * total
    const type = kinds.find((k) => (r -= v.entities[k as keyof Values['entities']].weight) < 0) ?? kinds[kinds.length - 1]
    spawns.push({ type, node: [Math.floor(rand() * bc), Math.floor(rand() * br)], rand: rng(`point_grid:${seed}:${n}`) })
  }
  const maxSteps = Math.max(1, Math.round(v.walkers.maxSteps))
  const walkers = simulate(board, spawns, ENTITIES, v.entities, maxSteps)

  // growth truncates every path to the same number of rounds
  const longest = walkers.reduce((a, w) => Math.max(a, w.path.length), 0)
  const shown = Math.round(Math.min(1, Math.max(0, v.walkers.growth)) * longest)
  const minLength = Math.max(1, Math.round(v.walkers.minLength))
  const kept = walkers.filter((w) => w.path.length - 1 >= minLength)

  // copies: bit 1 = flipped left-right, bit 2 = flipped top-bottom
  const copies = [0, 1, 2, 3].filter((c) => (mx || !(c & 1)) && (my || !(c & 2)))
  const flip = (c: number, [i, j]: Node): Node => [c & 1 ? cols - 1 - i : i, c & 2 ? rows - 1 - j : j]

  const lines: Pt[][] = []
  const drawn = new Uint8Array(cols * rows)
  for (const w of kept) {
    const path = w.path.slice(0, shown)
    if (path.length < 2) continue
    const [ei, ej] = path[path.length - 1]
    // reached an axis: the copy across that axis continues this line
    const join = board.isStop(ei, ej) ? (mx && ei === bc - 1 ? 1 : 2) : 0
    for (const c of copies) {
      const nodes = path.map((n) => flip(c, n))
      for (const [i, j] of nodes) drawn[j * cols + i] = 1
      if (join && c & join) continue // drawn as the second half of its partner
      if (join) nodes.push(...path.slice(0, -1).reverse().map((n) => flip(c | join, n)))
      lines.push(nodes.map(([i, j]) => at(i, j)))
    }
  }
  if (v.mark.show !== 'none') {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (v.mark.show === 'free' && drawn[j * cols + i]) continue
        lines.push(...mark(at(i, j), v.mark))
      }
    }
  }
  return { width, height, lines }
}

export default defineSketch({ id: 'point_grid', title: 'Point grid', props, draw })
