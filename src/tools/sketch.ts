import type { ISheetObject, types } from '@theatre/core'
import type { AudioFrame } from './audio'
import type { Pt } from './geometry'
import { cssColor, type Rgba } from './paper'
import type { Schema, Values } from './params'

/** What a sketch produces for one frame: a page in mm and the polylines to plot. */
export interface Drawing {
  width: number
  height: number
  lines: Pt[][]
  /** CSS colours; renderers fall back to white paper and near-black ink. */
  background?: string
  ink?: string
  /** Extra pens, and for each line the index of its pen. Lines without one (no `pen`
   *  array, or -1) use `ink` at the default width. */
  pens?: Pen[]
  pen?: number[]
}

/** A physical pen: CSS colour and stroke width in mm. */
export interface Pen {
  color: string
  width: number
}

/** The drawing split by pen, default ink first, empty pens left out. Pens with the same
 *  colour and width are one physical pen, so they share a layer. One layer = one pen to plot. */
export function layers(d: Drawing, penWidth = 0.3): { pen: Pen; index: number; lines: Pt[][] }[] {
  const ink: Pen = { color: d.ink ?? '#111', width: penWidth }
  if (!d.pens || !d.pen) return [{ pen: ink, index: -1, lines: d.lines }]
  const out = new Map<string, { pen: Pen; index: number; lines: Pt[][] }>()
  const keyOf = (p: Pen) => `${p.color.toLowerCase()}|${p.width}`
  for (const [index, pen] of [[-1, ink], ...d.pens.entries()] as [number, Pen][]) {
    if (!out.has(keyOf(pen))) out.set(keyOf(pen), { pen, index, lines: [] })
  }
  d.lines.forEach((line, i) => out.get(keyOf(d.pens![d.pen![i]] ?? ink))!.lines.push(line))
  return [...out.values()].filter((l) => l.lines.length)
}

/** Per-frame inputs that are not Theatre props. `audio` is null when no input is running. */
export interface DrawContext {
  audio: AudioFrame | null
}

type Props = types.UnknownShorthandCompoundProps

export interface Sketch<P extends Props = Props> {
  id: string
  title: string
  /** Theatre.js props: everything here can be keyframed in the studio. */
  props: P
  draw(values: ISheetObject<P>['value'], ctx: DrawContext): Drawing
}

/** Registers a sketch. If it has a `colors` prop (see `colorProps`), its colours are attached to every Drawing. */
export const defineSketch = <P extends Props>(sketch: Sketch<P>): Sketch<P> => ({
  ...sketch,
  draw(values, ctx) {
    const d = sketch.draw(values, ctx)
    const colors = (values as { colors?: { background: Rgba; ink: Rgba } }).colors
    return colors ? { ...d, background: cssColor(colors.background), ink: cssColor(colors.ink) } : d
  },
})

/** A sketch without Theatre: plain parameters in a side panel, no timeline or audio.
 *  Its `colors` group, if any, holds CSS colours that are attached to every Drawing. */
export interface StaticSketch<S extends Schema = Schema> {
  kind: 'static'
  id: string
  title: string
  params: S
  draw(values: Values<S>): Drawing
}

export const defineStaticSketch = <S extends Schema>(sketch: Omit<StaticSketch<S>, 'kind'>): StaticSketch<S> => ({
  ...sketch,
  kind: 'static',
  draw(values) {
    const d = sketch.draw(values)
    const colors = (values as { colors?: { background: string; ink: string } }).colors
    return colors ? { ...d, background: colors.background, ink: colors.ink } : d
  },
})

export type AnySketch = Sketch<any> | StaticSketch<any>
export const isStatic = (s: AnySketch): s is StaticSketch<any> => 'kind' in s && s.kind === 'static'
