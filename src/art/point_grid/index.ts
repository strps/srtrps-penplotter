import type { Pt } from '../../tools/geometry'
import { page } from '../../tools/paper'
import { colorParams, p, pageParams, type Values as ValuesOf } from '../../tools/params'
import { rng } from '../../tools/random'
import { defineStaticSketch, type Drawing } from '../../tools/sketch'
import { ENTITIES, entityParams } from './entities'
import { Board, simulate, Starts, type Node, type Spawn } from './walkers'

const params = {
  page: pageParams(),
  colors: colorParams(),
  grid: p.group({
    cols: p.number(21, { min: 1, max: 199, step: 2, hint: 'always odd' }),
    rows: p.number(29, { min: 1, max: 199, step: 2, hint: 'always odd' }),
    square: p.boolean(true, { hint: 'same spacing both ways, grid centred in the area' }),
  }),
  walkers: p.group({
    seed: p.int(1, { min: 0, max: 9999, dice: true }),
    count: p.int(12, { min: 0, max: 500 }),
    maxSteps: p.int(400, { min: 1, max: 5000, hint: 'per walker' }),
    minLength: p.int(2, { min: 1, max: 50, hint: 'steps; shorter lines are not kept' }),
    shortLines: p.select('drop', { drop: 'Drop', retry: 'Retry' }, {
      hint: 'Drop: remove short lines afterwards, their points stay blocked. Retry: erase them at once and start a new walker elsewhere',
    }),
    retries: p.int(5, { min: 0, max: 20, hint: 'retry mode: replacement walkers allowed per line in count' }),
    mirror: p.select('none', { none: 'None', x: 'Left-right', y: 'Top-bottom', both: 'Both' }, {
      hint: 'grow in one half / quarter, clipped at the centre line, and mirror it across',
    }),
  }),
  entities: p.group(entityParams),
  // each walker draws with one stroke, picked by weight; mirrored copies keep it
  strokes: p.list(
    {
      weight: p.number(1, { min: 0, max: 10, step: 0.1, hint: 'relative chance, 0 = off' }),
      color: p.color('#111111'),
      width: p.number(0.3, { min: 0.05, max: 5, step: 0.05, hint: 'pen width in mm' }),
    },
    [{ weight: 1, color: '#111111', width: 0.3 }],
    { itemLabel: 'Stroke', min: 1, hint: 'grid marks have their own colour (Mark)' },
  ),
  mark: p.group({
    show: p.select('free', { all: 'All', free: 'Free', none: 'None' }, { hint: 'all points, only those no line passed through, or none' }),
    shape: p.select('dot', { dot: 'Dot', cross: 'Cross', circle: 'Circle' }, { hint: 'dot: the pen just touches down' }),
    color: p.color('#111111', { hint: 'same colour as a stroke or the ink = same pen' }),
    size: p.number(1.5, { min: 0.1, max: 20, step: 0.1, hint: 'mm, cross / circle width' }),
    segments: p.int(16, { min: 3, max: 64, hint: 'circle resolution' }),
  }),
}

type Values = ValuesOf<typeof params>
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

  // walkers: types picked by weight
  const seed = Math.round(v.walkers.seed)
  const rand = rng(`point_grid:${seed}`)
  const weights = v.entities as Record<string, { weight: number }>
  const kinds = Object.keys(ENTITIES).filter((k) => weights[k].weight > 0)
  const total = kinds.reduce((a, k) => a + weights[k].weight, 0)
  const pickType = () => {
    let r = rand() * total
    return kinds.find((k) => (r -= weights[k].weight) < 0) ?? kinds[kinds.length - 1]
  }
  const count = total > 0 ? Math.min(bc * br, Math.max(0, Math.round(v.walkers.count))) : 0
  const maxSteps = Math.max(1, Math.round(v.walkers.maxSteps))
  const minLength = Math.max(1, Math.round(v.walkers.minLength))
  const spawns: Spawn[] = []
  let walkers
  if (v.walkers.shortLines === 'retry') {
    // starts only where a long enough line can fit; short walkers are replaced
    const starts = new Starts(board, rand, minLength)
    for (let n = 0; n < count; n++) {
      const node = starts.next()
      if (!node) break
      spawns.push({ type: pickType(), node, rand: rng(`point_grid:${seed}:${n}`) })
    }
    const budget = count * Math.max(0, Math.round(v.walkers.retries))
    walkers = simulate(board, spawns, ENTITIES, v.entities, maxSteps, {
      minLength,
      budget,
      starts,
      rand: (k) => rng(`point_grid:${seed}:retry:${k}`),
    })
  } else {
    // the original behaviour: random points, short lines dropped afterwards
    for (let n = 0; n < count; n++) {
      spawns.push({ type: pickType(), node: [Math.floor(rand() * bc), Math.floor(rand() * br)], rand: rng(`point_grid:${seed}:${n}`) })
    }
    walkers = simulate(board, spawns, ENTITIES, v.entities, maxSteps)
  }
  const kept = walkers.filter((w) => w.path.length - 1 >= minLength)

  // copies: bit 1 = flipped left-right, bit 2 = flipped top-bottom
  const copies = [0, 1, 2, 3].filter((c) => (mx || !(c & 1)) && (my || !(c & 2)))
  const flip = (c: number, [i, j]: Node): Node => [c & 1 ? cols - 1 - i : i, c & 2 ? rows - 1 - j : j]

  // strokes use their own random sequence, so editing them never changes the lines
  const strokeRand = rng(`point_grid:${seed}:strokes`)
  const strokeTotal = v.strokes.reduce((a, s) => a + Math.max(0, s.weight), 0)
  const pickStroke = () => {
    if (strokeTotal <= 0) return -1 // all off: plain ink
    let r = strokeRand() * strokeTotal
    const k = v.strokes.findIndex((s) => (r -= Math.max(0, s.weight)) < 0)
    return k < 0 ? v.strokes.length - 1 : k
  }

  const lines: Pt[][] = []
  const pen: number[] = []
  const drawn = new Uint8Array(cols * rows)
  for (const w of kept) {
    const path = w.path
    if (path.length < 2) continue
    const stroke = pickStroke()
    const [ei, ej] = path[path.length - 1]
    // reached an axis: the copy across that axis continues this line
    const join = board.isStop(ei, ej) ? (mx && ei === bc - 1 ? 1 : 2) : 0
    for (const c of copies) {
      const nodes = path.map((n) => flip(c, n))
      for (const [i, j] of nodes) drawn[j * cols + i] = 1
      if (join && c & join) continue // drawn as the second half of its partner
      if (join) nodes.push(...path.slice(0, -1).reverse().map((n) => flip(c | join, n)))
      lines.push(nodes.map(([i, j]) => at(i, j)))
      pen.push(stroke)
    }
  }
  if (v.mark.show !== 'none') {
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        if (v.mark.show === 'free' && drawn[j * cols + i]) continue
        for (const m of mark(at(i, j), v.mark)) {
          lines.push(m)
          pen.push(v.strokes.length) // the mark pen, after the strokes
        }
      }
    }
  }
  const pens = [
    ...v.strokes.map((s) => ({ color: s.color, width: Math.max(0.05, s.width) })),
    { color: v.mark.color, width: 0.3 }, // marks are pen-width dots / small shapes
  ]
  return { width, height, lines, pens, pen }
}

export default defineStaticSketch({ id: 'point_grid', title: 'Point grid', params, draw })
