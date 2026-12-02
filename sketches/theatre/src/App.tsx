import studio from '@theatre/studio'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ExportPanel } from './ExportPanel'
import { SKETCHES } from './sketches'
import { CONVERTER_URL, sendToConverter } from './tools/converter'
import { readFrame, startFile, startMic, stop as stopAudio } from './tools/audio'
import { optimize } from './tools/optimize'
import { render } from './tools/render'
import type { Drawing } from './tools/sketch'
import { download, toSvg } from './tools/svg'
import { project } from './tools/theatre'

// Each sketch lives at its own URL (#/<sketch id>) and gets a fresh page load,
// so the studio's outliner only ever holds the one sheet being worked on:
// Theatre keeps every sheet it has created listed until the page reloads.
const sketch = SKETCHES.find((s) => `#/${s.id}` === location.hash) ?? SKETCHES[0]
if (location.hash !== `#/${sketch.id}`) history.replaceState(null, '', `#/${sketch.id}`)
window.addEventListener('hashchange', () => location.reload())

export default function App() {
  const sheet = useMemo(() => project.sheet(sketch.title), [sketch])
  const obj = useMemo(() => sheet.object('Params', sketch.props, { reconfigure: true }), [sheet, sketch])

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef<Drawing | null>(null)
  const [stats, setStats] = useState({ lines: 0, ms: 0 })
  const [playing, setPlaying] = useState(false)
  const [audioOn, setAudioOn] = useState<'mic' | 'file' | null>(null)
  const valuesRef = useRef<any>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const [status, setStatus] = useState<{ text: string; error?: boolean } | null>(null)
  const [exportOpen, setExportOpen] = useState(false)

  useEffect(() => {
    document.title = `${sketch.title} · Theatre sketches`
  }, [sketch])

  // redraw whenever any prop changes: scrubbing, playback or editing in the studio
  useEffect(() => {
    let frame = 0
    valuesRef.current = obj.value
    const unsubscribe = obj.onValuesChange((values) => {
      valuesRef.current = values
      if (audioOn) return // the audio loop redraws every frame
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const t0 = performance.now()
        const drawing = sketch.draw(values, { audio: null })
        const ms = performance.now() - t0
        drawingRef.current = drawing
        if (canvasRef.current) render(canvasRef.current, drawing)
        setStats({ lines: drawing.lines.length, ms })
      })
    })
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
    }
  }, [obj, sketch, audioOn])

  // while audio is active, redraw every animation frame with the latest analysis
  useEffect(() => {
    if (!audioOn) return
    let frame = 0
    const tick = () => {
      const audio = readFrame()
      const t0 = performance.now()
      const drawing = sketch.draw(valuesRef.current, { audio })
      const ms = performance.now() - t0
      drawingRef.current = drawing
      if (canvasRef.current) render(canvasRef.current, drawing)
      setStats({ lines: drawing.lines.length, ms })
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [audioOn, sketch])

  useEffect(() => () => stopAudio(), [])

  const begin = async (kind: 'mic' | 'file', start: () => Promise<void>) => {
    try {
      await start()
      setAudioOn(kind)
      setStatus({ text: kind === 'mic' ? 'Listening to microphone' : 'Playing audio file' })
    } catch (e) {
      stopAudio()
      setAudioOn(null)
      const denied = e instanceof DOMException && e.name === 'NotAllowedError'
      setStatus({ text: denied ? 'Audio permission denied' : `Audio failed: ${String(e)}`, error: true })
    }
  }

  const endAudio = () => {
    stopAudio()
    setAudioOn(null)
    setStatus(null)
  }

  useEffect(() => {
    const canvas = canvasRef.current!
    const observer = new ResizeObserver(() => drawingRef.current && render(canvas, drawingRef.current))
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  const togglePlay = () => {
    if (playing) sheet.sequence.pause()
    else void sheet.sequence.play({ iterationCount: Infinity })
    setPlaying(!playing)
  }

  // read isHidden at click time: Alt+\ can toggle it behind our back
  const toggleStudio = () => (studio.ui.isHidden ? studio.ui.restore() : studio.ui.hide())

  const exportFrame = () => {
    const drawing = drawingRef.current!
    const name = `${sketch.id}_t${sheet.sequence.position.toFixed(2)}`
    return { name, svg: toSvg(optimize(drawing)) }
  }

  const saveSvg = () => {
    const { name, svg } = exportFrame()
    download(`${name}.svg`, svg, 'image/svg+xml')
  }

  const sendGcode = async () => {
    const { name, svg } = exportFrame()
    setStatus({ text: 'Converting…' })
    try {
      const gcode = await sendToConverter(svg, `${name}.svg`)
      download(`${name}.gcode`, gcode)
      setStatus({ text: 'G-code saved' })
    } catch (e) {
      const reason = e instanceof TypeError ? `is the converter running at ${CONVERTER_URL}?` : String(e)
      setStatus({ text: `Conversion failed: ${reason}`, error: true })
    }
  }

  return (
    <>
      <header className="toolbar">
        {SKETCHES.length > 1 && (
          <select value={sketch.id} onChange={(e) => (location.hash = `#/${e.target.value}`)}>
            {SKETCHES.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title}
              </option>
            ))}
          </select>
        )}
        <button onClick={toggleStudio}>Studio</button>
        <button onClick={togglePlay}>{playing ? 'Pause' : 'Play'}</button>
        <button onClick={() => void begin('mic', startMic)} disabled={audioOn === 'mic'}>
          Mic
        </button>
        <button onClick={() => fileRef.current?.click()}>Audio file</button>
        <button onClick={endAudio} disabled={!audioOn}>
          Stop
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="audio/*"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void begin('file', () => startFile(file))
          }}
        />
        <button onClick={saveSvg}>Save SVG</button>
        <button onClick={sendGcode}>Send to G-code</button>
        <button onClick={() => setExportOpen(!exportOpen)}>Export…</button>
        <span className="stats">
          {stats.lines} lines · {stats.ms.toFixed(1)} ms
        </span>
        {status && <span className={status.error ? 'error' : undefined}>{status.text}</span>}
      </header>
      {exportOpen && (
        <ExportPanel
          key={sketch.id}
          sketch={sketch}
          sheet={sheet}
          obj={obj}
          liveAudio={audioOn !== null}
          onStatus={setStatus}
          pause={() => {
            sheet.sequence.pause()
            setPlaying(false)
          }}
          onClose={() => setExportOpen(false)}
        />
      )}
      <canvas ref={canvasRef} />
    </>
  )
}
