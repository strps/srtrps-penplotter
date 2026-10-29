/** Plot-time cleanup: join touching lines and order them to cut pen-up travel. */

import type { Pt } from './geometry'
import type { Drawing } from './sketch'

const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1])

/** Greedy nearest-neighbour ordering, reversing lines when that is shorter.
 *  Lines that start where the previous one ended are merged. O(n²): export only. */
export function optimize(d: Drawing, mergeTolerance = 0.01): Drawing {
  const remaining = d.lines.filter((l) => l.length >= 2)
  const lines: Pt[][] = []
  let pos: Pt = [0, 0]
  let current: Pt[] | null = null

  while (remaining.length) {
    let best = 0
    let bestDist = Infinity
    let reversed = false
    for (let i = 0; i < remaining.length; i++) {
      const l = remaining[i]
      const ds = dist(pos, l[0])
      const de = dist(pos, l[l.length - 1])
      if (ds < bestDist) [best, bestDist, reversed] = [i, ds, false]
      if (de < bestDist) [best, bestDist, reversed] = [i, de, true]
    }
    const line = reversed ? [...remaining[best]].reverse() : remaining[best]
    remaining[best] = remaining[remaining.length - 1]
    remaining.pop()

    if (current && bestDist <= mergeTolerance) current.push(...line.slice(1))
    else lines.push((current = [...line]))
    pos = line[line.length - 1]
  }
  return { ...d, lines }
}
