/** Frame-exact sampling of a Theatre sequence, shared by the browser exporters and `pnpm render`. */

import { val, type ISheet, type ISheetObject } from '@theatre/core'
import { syntheticAudio } from './audio'
import type { DrawContext } from './sketch'

export type AudioMode = 'off' | 'synthetic'

/** Length of the sheet's sequence in seconds (Theatre's default is 10). */
export const sequenceLength = (sheet: ISheet) => val(sheet.sequence.pointer.length)

/** Every frame from `start` up to, not including, `end`, so a looping clip has no duplicate frame. */
export function frameTimes(start: number, end: number, fps: number): number[] {
  const n = Math.max(1, Math.round((end - start) * fps))
  return Array.from({ length: n }, (_, i) => start + i / fps)
}

/** `count` evenly spaced times including both ends (a single snapshot sits at `start`). */
export function evenTimes(start: number, end: number, count: number): number[] {
  if (count <= 1) return [start]
  return Array.from({ length: count }, (_, i) => start + ((end - start) * i) / (count - 1))
}

/** Moves the playhead to `t` and returns the object's values there (synchronous). */
export function valuesAt<T>(sheet: ISheet, obj: ISheetObject<any>, t: number): T {
  sheet.sequence.position = t
  return obj.value as T
}

/** Draw context for an offline frame: live audio can't be replayed, so offline frames use synthetic audio or none. */
export const offlineContext = (mode: AudioMode, t: number): DrawContext => ({
  audio: mode === 'synthetic' ? syntheticAudio(t) : null,
})

/** Sequence time as it appears in file names. */
export const timeLabel = (t: number) => t.toFixed(2)
