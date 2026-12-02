import type { ISheetObject, types } from '@theatre/core'
import type { AudioFrame } from './audio'
import type { Pt } from './geometry'
import { cssColor, type Rgba } from './paper'

/** What a sketch produces for one frame: a page in mm and the polylines to plot. */
export interface Drawing {
  width: number
  height: number
  lines: Pt[][]
  /** CSS colours; renderers fall back to white paper and near-black ink. */
  background?: string
  ink?: string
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
