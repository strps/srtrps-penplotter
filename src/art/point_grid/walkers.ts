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
  readonly cols: number
  readonly rows: number
  constructor(cols: number, rows: number) {
    this.cols = cols
    this.rows = rows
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
  /** Frees a path's points and diagonals again (a walker that was too short). */
  release(path: Node[]) {
    path.forEach(([i, j], k) => {
      this.used[j * this.cols + i] = 0
      if (k === 0) return
      const [pi, pj] = path[k - 1]
      if (pi !== i && pj !== j) this.crossed[Math.min(pj, j) * this.cols + Math.min(pi, i)] = 0
    })
  }
  move([i, j]: Node, d: number): Node {
    const ni = i + DX[d]
    const nj = j + DY[d]
    if (d % 2 === 1) this.crossed[Math.min(nj, j) * this.cols + Math.min(ni, i)] = 1
    this.occupy(ni, nj)
    return [ni, nj]
  }
}

/** Start points for retry mode: a pool of candidates, drawn at random. A candidate that
 *  is taken, or whose free neighbourhood is too small for a line of `minLength` steps, is
 *  removed for good; points freed by a short walker go back in. The pool only shrinks
 *  between releases, so drawing from it always ends. */
export class Starts {
  private pool: Node[] = []
  private board: Board
  private rand: () => number
  private minLength: number
  constructor(board: Board, rand: () => number, minLength: number) {
    this.board = board
    this.rand = rand
    this.minLength = minLength
    for (let j = 0; j < board.rows; j++) for (let i = 0; i < board.cols; i++) this.pool.push([i, j])
  }
  add(nodes: Node[]) {
    this.pool.push(...nodes)
  }
  next(): Node | null {
    while (this.pool.length) {
      const k = Math.floor(this.rand() * this.pool.length)
      const n = this.pool[k]
      this.pool[k] = this.pool[this.pool.length - 1]
      this.pool.pop()
      const [i, j] = n
      if (this.board.free(i, j) && !this.board.isStop(i, j) && this.room(n)) return n
    }
    return null
  }
  /** Can at least minLength + 1 free points be reached from n? (Optimistic: ignores
   *  crossing diagonals, so it only rejects starts that can never work.) */
  private seen = new Uint32Array(0) // seen[k] === stamp: visited in the current search
  private stamp = 0
  private queue = new Int32Array(0)
  private room([si, sj]: Node) {
    const b = this.board
    const need = this.minLength + 1
    if (this.seen.length !== b.cols * b.rows) {
      this.seen = new Uint32Array(b.cols * b.rows)
      this.queue = new Int32Array(b.cols * b.rows)
    }
    const stamp = ++this.stamp
    const start = sj * b.cols + si
    this.seen[start] = stamp
    this.queue[0] = start
    let head = 0
    let found = 1
    let tail = 1
    while (head < tail) {
      const k = this.queue[head++]
      const i = k % b.cols
      const j = (k - i) / b.cols
      if (k !== start && b.stops[k]) continue // lines end on an axis
      for (let d = 0; d < 8; d++) {
        const ni = i + DX[d]
        const nj = j + DY[d]
        const nk = nj * b.cols + ni
        if (!b.free(ni, nj) || this.seen[nk] === stamp) continue
        if (++found >= need) return true
        this.seen[nk] = stamp
        this.queue[tail++] = nk
      }
    }
    return found >= need
  }
}

/** Retry mode: a walker that stops before `minLength` steps is erased at once and
 *  replaced by a new one of the same type, until `budget` replacements are used up. */
export interface Retry {
  minLength: number
  budget: number
  starts: Starts
  /** Randomness for replacement number k. */
  rand: (k: number) => () => number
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
  retry?: Retry,
): Walker[] {
  const walkers: Walker[] = []
  const born = new Map<Walker, number>() // round each walker started in
  const start = (s: Spawn, round: number) => {
    const [i, j] = s.node
    if (!board.free(i, j) || board.isStop(i, j)) return null
    board.occupy(i, j)
    const { dir, state } = types[s.type].spawn(s.rand, params[s.type])
    const w: Walker = { type: s.type, path: [s.node], dir, state, rand: s.rand }
    walkers.push(w)
    born.set(w, round)
    return w
  }
  for (const s of spawns) start(s, 0)
  let alive = walkers.slice()
  let replaced = 0
  const erased = new Set<Walker>()
  for (let step = 0; alive.length; step++) {
    const fresh: Walker[] = []
    // a short walker is erased and replaced (retry mode only)
    const died = (w: Walker) => {
      if (!retry || w.path.length - 1 >= retry.minLength) return false
      board.release(w.path)
      retry.starts.add(w.path)
      erased.add(w)
      while (replaced < retry.budget) {
        const node = retry.starts.next()
        if (!node) break
        const n = start({ type: w.type, node, rand: retry.rand(replaced++) }, step + 1)
        if (n) return void fresh.push(n)
      }
      return false
    }
    alive = alive.filter((w) => {
      if (step - born.get(w)! >= maxSteps) return false
      const t = types[w.type]
      const p = params[w.type]
      const head = w.path[w.path.length - 1]
      for (const d of t.prefer(w, p)) {
        if (!board.canMove(head, d)) continue
        const next = board.move(head, d)
        w.path.push(next)
        w.dir = d
        t.moved?.(w, d, p)
        if (!board.isStop(next[0], next[1])) return true
        died(w)
        return false
      }
      died(w)
      return false
    })
    alive.push(...fresh)
  }
  return erased.size ? walkers.filter((w) => !erased.has(w)) : walkers
}
