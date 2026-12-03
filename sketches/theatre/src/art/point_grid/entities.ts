/** Entity types for the point grid. Each one has Theatre props (a `weight` for how
 *  often it spawns, plus its own rules) and an EntityType saying where it wants to go.
 *  To add a type: write its props and behaviour here and add it to ENTITIES. */
import { types } from '@theatre/core'
import { byDeviation, turn, type EntityType } from './walkers'

const weight = (w: number) => types.number(w, { range: [0, 10] }) // relative spawn chance, 0 = off
const pickSide = (rand: () => number) => (rand() < 0.5 ? 1 : -1)

/** Wanderer: random walk that mostly keeps its heading. */
const wandererProps = {
  weight: weight(1),
  straightness: types.number(0.7, { range: [0, 1] }), // chance of not turning each step
  sharpness: types.number(0.3, { range: [0, 1] }), // when turning, chance of 90 instead of 45 degrees
}
type WandererP = { straightness: number; sharpness: number }
const wanderer: EntityType<WandererP, null> = {
  spawn: (rand) => ({ dir: Math.floor(rand() * 8), state: null }),
  prefer(w, p) {
    const side = pickSide(w.rand)
    if (w.rand() < p.straightness) return byDeviation(w.dir, side)
    const t = w.rand() < p.sharpness ? 2 : 1
    return [turn(w.dir, t * side), ...byDeviation(w.dir, side)]
  },
}

/** Stairs: repeats a fixed pattern of turns, giving zigzags and staircases. */
const stairsProps = {
  weight: weight(1),
  run: types.number(2, { range: [1, 20], nudgeMultiplier: 1 }), // steps before each turn
  angle: types.stringLiteral('45', { '45': '45°', '90': '90°' }), // size of each zig
}
type StairsP = { run: number; angle: '45' | '90' }
type StairsS = { base: number; side: number; count: number; zig: boolean; want: number }
const stairs: EntityType<StairsP, StairsS> = {
  spawn(rand) {
    const base = Math.floor(rand() * 8)
    return { dir: base, state: { base, side: pickSide(rand), count: 0, zig: false, want: base } }
  },
  prefer(w, p) {
    const s = w.state
    if (s.count >= Math.max(1, Math.round(p.run))) {
      s.zig = !s.zig
      s.count = 0
    }
    s.want = s.zig ? turn(s.base, (s.side * Number(p.angle)) / 45) : s.base
    return [s.want, ...byDeviation(s.want, s.side).slice(1)]
  },
  moved(w, d) {
    const s = w.state
    if (d === s.want) return void s.count++
    // blocked: restart the staircase along the direction actually taken
    s.base = d
    s.zig = false
    s.count = 1
  },
}

/** Coil: always turns toward one side when it can, so it curls and then hugs its own
 *  line, winding outwards in a spiral. */
const coilProps = {
  weight: weight(1),
  tightness: types.stringLiteral('90', { '45': '45°', '90': '90°', '135': '135°' }), // preferred turn
}
type CoilP = { tightness: '45' | '90' | '135' }
const coil: EntityType<CoilP, { side: number }> = {
  spawn: (rand) => ({ dir: Math.floor(rand() * 8), state: { side: pickSide(rand) } }),
  prefer(w, p) {
    const s = w.state.side
    const t = Number(p.tightness) / 45
    const out: number[] = []
    for (let k = t; k >= -3; k--) out.push(turn(w.dir, k * s))
    return out
  },
}

export const ENTITIES = { wanderer, stairs, coil } as Record<string, EntityType<any, any>>
export const entityProps = {
  wanderer: types.compound(wandererProps),
  stairs: types.compound(stairsProps),
  coil: types.compound(coilProps),
}
