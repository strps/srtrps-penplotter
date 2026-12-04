/** Permanent smoke test: draws every registered sketch with default props and checks the output.
 *  Run with `pnpm smoke` (vite SSR build + node). Fails by throwing; uses no node-only APIs. */

import { SKETCHES } from './sketches'
import { syntheticAudio } from './tools/audio'
import { defaults as paramDefaults } from './tools/params'
import { isStatic, type AnySketch, type DrawContext } from './tools/sketch'

const MAX_MS = 100 // hard limit; the per-phase target is 50 ms

/** Default values of a Theatre props object. */
function defaults(props: unknown): unknown {
  if (typeof props !== 'object' || props === null) return props // raw number/string/boolean shorthand
  const p = props as { type?: string; props?: Record<string, unknown>; default?: unknown }
  if (p.type === 'compound' && p.props) return mapValues(p.props)
  if ('default' in p) return p.default
  if (p.type === undefined) return mapValues(p as Record<string, unknown>) // plain-object compound shorthand
  throw new Error(`cannot derive default for prop type ${p.type}`)
}

const mapValues = (o: Record<string, unknown>) =>
  Object.fromEntries(Object.entries(o).map(([k, v]) => [k, defaults(v)]))

function check(sketch: AnySketch, values: unknown, ctx: DrawContext, label: string) {
  const d = sketch.draw(values as never, ctx)
  const where = `${sketch.id} (${label})`
  if (!d.lines.length) throw new Error(`${where}: no lines`)
  const eps = 0.01
  for (const line of d.lines) {
    for (const [x, y] of line) {
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error(`${where}: non-finite point`)
      if (x < -eps || y < -eps || x > d.width + eps || y > d.height + eps) {
        throw new Error(`${where}: point (${x}, ${y}) outside ${d.width}x${d.height}`)
      }
    }
  }
  if (JSON.stringify(sketch.draw(values as never, ctx)) !== JSON.stringify(d)) {
    throw new Error(`${where}: not deterministic`)
  }
  return d
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]

for (const sketch of SKETCHES) {
  const values = isStatic(sketch) ? paramDefaults(sketch.params) : mapValues(sketch.props as Record<string, unknown>)
  // static sketches take no audio, so they only run once
  const contexts: [string, DrawContext][] = [
    ['audio null', { audio: null }],
    ...(isStatic(sketch) ? [] : [['synthetic audio', { audio: syntheticAudio(1.5) }] as [string, DrawContext]]),
  ]
  let lines = 0
  for (const [label, ctx] of contexts) {
    const d = check(sketch, values, ctx, label)
    const times: number[] = []
    for (let i = 0; i < 4; i++) {
      const t0 = performance.now()
      sketch.draw(values as never, ctx)
      if (i > 0) times.push(performance.now() - t0) // first run is warm-up
    }
    const ms = median(times)
    if (ms > MAX_MS) throw new Error(`${sketch.id} (${label}): median ${ms.toFixed(1)} ms > ${MAX_MS} ms`)
    if (label === 'audio null') {
      lines = d.lines.length
      console.log(`${sketch.id}  ${lines} lines  ${ms.toFixed(1)} ms`)
    } else {
      console.log(`${sketch.id}  ${d.lines.length} lines  ${ms.toFixed(1)} ms  [${label}]`)
    }
  }
}
