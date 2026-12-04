/** Browser exporters: a frame-exact video of the sequence, and a zip of plotter SVGs. */

import type { ISheet, ISheetObject } from '@theatre/core'
import { strToU8, zipSync } from 'fflate'
import {
  BufferTarget,
  CanvasSource,
  Mp4OutputFormat,
  Output,
  QUALITY_VERY_HIGH,
  WebMOutputFormat,
  getFirstEncodableVideoCodec,
} from 'mediabunny'
import { optimize } from './optimize'
import { paintPage } from './render'
import type { Sketch } from './sketch'
import { toSvg } from './svg'
import { evenTimes, frameTimes, offlineContext, timeLabel, valuesAt, type AudioMode } from './timeline'

export interface ExportJob {
  sketch: Sketch<any>
  sheet: ISheet
  obj: ISheetObject<any>
  start: number
  end: number
  audio: AudioMode
  onProgress: (done: number, total: number) => void
  signal: AbortSignal
}

const even = (n: number) => 2 * Math.round(n / 2) // H.264 needs even dimensions

/** Renders every frame from start to end at `fps`, `height` px tall, and encodes it.
 *  MP4/H.264 when the browser can encode it, otherwise WebM (VP9/AV1/VP8). Restores the playhead. */
export async function recordVideo(job: ExportJob & { fps: number; height: number }): Promise<{ blob: Blob; ext: string }> {
  const { sketch, sheet, obj, fps, signal } = job
  const times = frameTimes(job.start, job.end, fps)
  const restore = sheet.sequence.position
  try {
    const first = sketch.draw(valuesAt(sheet, obj, times[0]), offlineContext(job.audio, times[0]))
    const height = even(job.height)
    const width = even((height * first.width) / first.height)
    const scale = height / first.height

    const codec = await getFirstEncodableVideoCodec(['avc', 'vp9', 'av1', 'vp8'], { width, height })
    if (!codec) throw new Error('this browser cannot encode video (no WebCodecs encoder)')
    const mp4 = codec === 'avc'
    const target = new BufferTarget()
    const output = new Output({ format: mp4 ? new Mp4OutputFormat({ fastStart: 'in-memory' }) : new WebMOutputFormat(), target })
    const canvas = new OffscreenCanvas(width, height)
    const ctx = canvas.getContext('2d')!
    const source = new CanvasSource(canvas, { codec, quality: QUALITY_VERY_HIGH, keyFrameInterval: 2 })
    output.addVideoTrack(source, { frameRate: fps })
    await output.start()

    for (let i = 0; i < times.length; i++) {
      if (signal.aborted) {
        await output.cancel()
        throw new DOMException('Recording cancelled', 'AbortError')
      }
      const t = times[i]
      const d = i === 0 ? first : sketch.draw(valuesAt(sheet, obj, t), offlineContext(job.audio, t))
      ctx.setTransform(1, 0, 0, 1, 0, 0)
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, width, height)
      paintPage(ctx, d, Math.min(scale, width / d.width)) // a page change mid-clip still fits
      await source.add(i / fps, 1 / fps)
      job.onProgress(i + 1, times.length)
    }
    await output.finalize()
    return { blob: new Blob([target.buffer!], { type: mp4 ? 'video/mp4' : 'video/webm' }), ext: mp4 ? 'mp4' : 'webm' }
  } finally {
    sheet.sequence.position = restore
  }
}

/** `count` evenly spaced frames as optimized plotter SVGs in one zip. Restores the playhead. */
export async function svgSet(job: ExportJob & { count: number }): Promise<Blob> {
  const { sketch, sheet, obj } = job
  const restore = sheet.sequence.position
  const files: Record<string, Uint8Array> = {}
  try {
    const times = evenTimes(job.start, job.end, job.count)
    for (let i = 0; i < times.length; i++) {
      if (job.signal.aborted) throw new DOMException('Export cancelled', 'AbortError')
      const t = times[i]
      const d = sketch.draw(valuesAt(sheet, obj, t), offlineContext(job.audio, t))
      files[`${sketch.id}_${String(i + 1).padStart(2, '0')}_t${timeLabel(t)}.svg`] = strToU8(toSvg(optimize(d)))
      job.onProgress(i + 1, times.length)
      await new Promise((r) => setTimeout(r)) // let the progress text paint (optimize is O(n²))
    }
  } finally {
    sheet.sequence.position = restore
  }
  return new Blob([zipSync(files) as Uint8Array<ArrayBuffer>], { type: 'application/zip' })
}

export function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
