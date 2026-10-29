import type { ISheetObject, types } from '@theatre/core'
import type { AudioFrame } from './audio'
import type { Pt } from './geometry'

/** What a sketch produces for one frame: a page in mm and the polylines to plot. */
export interface Drawing {
  width: number
  height: number
  lines: Pt[][]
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

export const defineSketch = <P extends Props>(sketch: Sketch<P>) => sketch
