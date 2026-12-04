/** Entity types for the point grid. Each one has params (a `weight` for how
 *  often it spawns, plus its own rules) and an EntityType saying where it wants to go.
 *  To add a type: write its props and behaviour here and add it to ENTITIES. */
import { p as param } from '../../tools/params'
import { byDeviation, turn, type EntityType } from './walkers'

const weight = (w: number) => param.number(w, { min: 0, max: 10, step: 0.1, hint: 'relative spawn chance, 0 = off' })
const pickSide = (rand: () => number) => (rand() < 0.5 ? 1 : -1)

/** Wanderer: random walk that mostly keeps its heading. */
const wandererProps = {
  weight: weight(1),
  straightness: param.number(0.7, { min: 0, max: 1, step: 0.01, hint: 'chance of not turning each step' }),
  sharpness: param.number(0.3, { min: 0, max: 1, step: 0.01, hint: 'when turning, chance of 90 instead of 45 degrees' }),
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
  run: param.int(2, { min: 1, max: 20, hint: 'steps before each turn' }),
  angle: param.select('45', { '45': '45°', '90': '90°' }, { hint: 'size of each zig' }),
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
  tightness: param.select('90', { '45': '45°', '90': '90°', '135': '135°' }, { hint: 'preferred turn' }),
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
export const entityParams = {
  wanderer: param.group(wandererProps),
  stairs: param.group(stairsProps),
  coil: param.group(coilProps),
}
