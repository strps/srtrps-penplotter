import type { ISheet, ISheetObject } from '@theatre/core'
import { useRef, useState } from 'react'
import { downloadBlob, recordVideo, svgSet } from './tools/export'
import type { Sketch } from './tools/sketch'
import { sequenceLength, type AudioMode } from './tools/timeline'

interface Props {
  sketch: Sketch<any>
  sheet: ISheet
  obj: ISheetObject<any>
  /** live audio can't be rendered offline: exports are disabled while it runs */
  liveAudio: boolean
  onStatus: (s: { text: string; error?: boolean } | null) => void
  /** stop playback (exports move the playhead themselves) */
  pause: () => void
  onClose: () => void
}

/** Offline exports of the whole sequence (or a range): a video, or a set of plotter SVGs. */
export function ExportPanel({ sketch, sheet, obj, liveAudio, onStatus, pause, onClose }: Props) {
  const length = sequenceLength(sheet)
  const [start, setStart] = useState(0)
  const [end, setEnd] = useState(length)
  const [fps, setFps] = useState(30)
  const [height, setHeight] = useState(1080)
  const [count, setCount] = useState(12)
  const [audio, setAudio] = useState<AudioMode>('off')
  const [busy, setBusy] = useState(false)
  const abortRef = useRef<AbortController | null>(null)

  const run = async (label: string, work: (base: Parameters<typeof svgSet>[0] & {}) => Promise<void>) => {
    const controller = new AbortController()
    abortRef.current = controller
    setBusy(true)
    pause()
    const t0 = performance.now()
    try {
      await work({
        sketch,
        sheet,
        obj,
        start: Math.max(0, start),
        end: Math.max(start, end),
        audio,
        count,
        signal: controller.signal,
        onProgress: (done, total) => onStatus({ text: `${label} ${done}/${total}` }),
      })
      onStatus({ text: `${label} done in ${((performance.now() - t0) / 1000).toFixed(1)} s` })
    } catch (e) {
      const cancelled = e instanceof DOMException && e.name === 'AbortError'
      onStatus(cancelled ? { text: `${label} cancelled` } : { text: `${label} failed: ${String(e)}`, error: true })
    } finally {
      setBusy(false)
      abortRef.current = null
    }
  }

  const span = `${start.toFixed(1)}-${end.toFixed(1)}s`

  const video = () =>
    run('Recording', async (job) => {
      const { blob, ext } = await recordVideo({ ...job, fps, height })
      downloadBlob(`${sketch.id}_${span}_${fps}fps.${ext}`, blob)
    })

  const svgs = () =>
    run('SVG set', async (job) => {
      downloadBlob(`${sketch.id}_${span}_x${count}.zip`, await svgSet(job))
    })

  const num = (value: number, set: (n: number) => void, step = 1, min = 0) => (
    <input type="number" value={value} step={step} min={min} disabled={busy}
      onChange={(e) => Number.isFinite(e.target.valueAsNumber) && set(e.target.valueAsNumber)} />
  )

  const frames = Math.max(1, Math.round((end - start) * fps))

  return (
    <div className="export-panel">
      <div className="row head">
        <strong>Export</strong>
        <button onClick={onClose} aria-label="Close">×</button>
      </div>
      <label>From {num(start, setStart, 0.1)} s</label>
      <label>to {num(end, setEnd, 0.1)} s <small>(sequence {length} s)</small></label>
      <label>
        Audio
        <select value={audio} disabled={busy} onChange={(e) => setAudio(e.target.value as AudioMode)}>
          <option value="off">off</option>
          <option value="synthetic">synthetic</option>
        </select>
      </label>
      <fieldset>
        <legend>Video</legend>
        <label>FPS {num(fps, setFps, 1, 1)}</label>
        <label>Height {num(height, setHeight, 2, 64)} px</label>
        <button onClick={video} disabled={busy || liveAudio}>Record {frames} frames</button>
      </fieldset>
      <fieldset>
        <legend>Plotter snapshots</legend>
        <label>Frames {num(count, setCount, 1, 1)}</label>
        <button onClick={svgs} disabled={busy || liveAudio}>Save SVG set (.zip)</button>
      </fieldset>
      {busy && <button onClick={() => abortRef.current?.abort()}>Cancel</button>}
      {liveAudio && <small className="error">Stop live audio to export.</small>}
    </div>
  )
}
