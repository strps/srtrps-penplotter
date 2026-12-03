/** Grid walkers: entities that draw continuous polylines between grid points.
 *
 *  Shared rules, enforced by the engine for every entity type:
 *  - a move goes to one of the 8 neighbours (steps of 45 degrees);
 *  - no grid point is visited twice, by anyone (so lines never touch or cross at a point);
 *  - two diagonals never cross inside a grid cell.
 *  An entity dies when none of its preferred moves is legal.
 *
 *  Entity types only decide *where they would like to go*: each step they return
 *  directions in order of preference and the engine takes the first legal one. */

/** Grid coordinates: column i, row j (j grows downwards). */
export type Node = [number, number]

// direction d = 0..7, counter-clockwise from east, 45 degrees apart (8 = full turn)
export const DX = [1, 1, 0, -1, -1, -1, 0, 1]
export const DY = [0, -1, -1, -1, 0, 1, 1, 1]
export const turn = (d: number, by: number) => (((d + by) % 8) + 8) % 8

export interface Walker<S = unknown> {
  type: string
  path: Node[]
  dir: number
  state: S
  rand: () => number
}

export interface EntityType<P, S> {
  /** Initial heading and per-entity state (a pattern, a turning side, ...). */
  spawn(rand: () => number, params: P): { dir: number; state: S }
  /** Directions to try this step, best first. Anything not listed is not tried. */
  prefer(w: Walker<S>, params: P): number[]
  /** Called after a move in direction `d` is taken. */
  moved?(w: Walker<S>, d: number, params: P): void
}

/** Every direction except straight back, ordered by how far it turns from `d`. */
export function byDeviation(d: number, side = 1): number[] {
  return [d, turn(d, side), turn(d, -side), turn(d, 2 * side), turn(d, -2 * side), turn(d, 3 * side), turn(d, -3 * side)]
}

export interface Spawn {
  type: string
  node: Node
  rand: () => number
}

export class Board {
  readonly used: Uint8Array
  readonly crossed: Uint8Array // per cell: a diagonal already passes through it
  /** Points that end a walker when it steps on them (mirror axes). */
  readonly stops: Uint8Array
  constructor(readonly cols: number, readonly rows: number) {
    this.used = new Uint8Array(cols * rows)
    this.crossed = new Uint8Array(cols * rows)
    this.stops = new Uint8Array(cols * rows)
  }
  isStop(i: number, j: number) {
    return this.stops[j * this.cols + i] === 1
  }
  inside(i: number, j: number) {
    return i >= 0 && j >= 0 && i < this.cols && j < this.rows
  }
  free(i: number, j: number) {
    return this.inside(i, j) && !this.used[j * this.cols + i]
  }
  occupy(i: number, j: number) {
    this.used[j * this.cols + i] = 1
  }
  canMove([i, j]: Node, d: number) {
    const ni = i + DX[d]
    const nj = j + DY[d]
    if (!this.free(ni, nj)) return false
    return d % 2 === 0 || !this.crossed[Math.min(nj, j) * this.cols + Math.min(ni, i)]
  }
  move([i, j]: Node, d: number): Node {
    const ni = i + DX[d]
    const nj = j + DY[d]
    if (d % 2 === 1) this.crossed[Math.min(nj, j) * this.cols + Math.min(ni, i)] = 1
    this.occupy(ni, nj)
    return [ni, nj]
  }
}

/** Grows all walkers in turns, one step each per round, so they compete for space.
 *  Path k of the result after r rounds is simply its first r + 1 nodes, which lets
 *  the caller animate growth by truncating. */
export function simulate(
  board: Board,
  spawns: Spawn[],
  types: Record<string, EntityType<any, any>>,
  params: Record<string, unknown>,
  maxSteps: number,
): Walker[] {
  const walkers: Walker[] = []
  for (const s of spawns) {
    const [i, j] = s.node
    if (!board.free(i, j) || board.isStop(i, j)) continue
    board.occupy(i, j)
    const { dir, state } = types[s.type].spawn(s.rand, params[s.type])
    walkers.push({ type: s.type, path: [s.node], dir, state, rand: s.rand })
  }
  let alive = walkers.slice()
  for (let step = 0; step < maxSteps && alive.length; step++) {
    alive = alive.filter((w) => {
      const t = types[w.type]
      const p = params[w.type]
      const head = w.path[w.path.length - 1]
      for (const d of t.prefer(w, p)) {
        if (!board.canMove(head, d)) continue
        const next = board.move(head, d)
        w.path.push(next)
        w.dir = d
        t.moved?.(w, d, p)
        return !board.isStop(next[0], next[1])
      }
      return false
    })
  }
  return walkers
}
