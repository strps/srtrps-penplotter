import { useEffect, useRef, useState } from 'react'
import { ParamsPanel } from './ParamsPanel'
import { outputActions, SketchSelect, type Status } from './Toolbar'
import { defaults, loadValues, saveValues, setIn } from './tools/params'
import { render } from './tools/render'
import type { Drawing, StaticSketch } from './tools/sketch'

/** A sketch without Theatre: a parameter panel beside the canvas, redrawn on every change. */
export default function StaticApp({ sketch }: { sketch: StaticSketch<any> }) {
  const [values, setValues] = useState(() => loadValues(sketch.id, sketch.params))
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const drawingRef = useRef<Drawing | null>(null)
  const [stats, setStats] = useState({ lines: 0, ms: 0 })
  const [status, setStatus] = useState<Status>(null)
  const [panelOpen, setPanelOpen] = useState(true)

  useEffect(() => {
    document.title = `${sketch.title} · Sketches`
  }, [sketch])

  // redraw on the next frame after a change, so dragging a slider never queues up draws
  useEffect(() => {
    saveValues(sketch.id, values)
    const frame = requestAnimationFrame(() => {
      const t0 = performance.now()
      const drawing = sketch.draw(values)
      const ms = performance.now() - t0
      drawingRef.current = drawing
      if (canvasRef.current) render(canvasRef.current, drawing)
      setStats({ lines: drawing.lines.length, ms })
    })
    return () => cancelAnimationFrame(frame)
  }, [sketch, values])

  useEffect(() => {
    const canvas = canvasRef.current!
    const observer = new ResizeObserver(() => drawingRef.current && render(canvas, drawingRef.current))
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  const seed = (values as { walkers?: { seed?: number }; seed?: number }).walkers?.seed ?? (values as { seed?: number }).seed
  const { saveSvg, sendGcode } = outputActions(
    () => ({ name: seed === undefined ? sketch.id : `${sketch.id}_s${seed}`, drawing: drawingRef.current! }),
    setStatus,
  )

  return (
    <>
      <header className="toolbar static">
        <SketchSelect id={sketch.id} />
        <button onClick={() => setPanelOpen(!panelOpen)}>{panelOpen ? 'Hide controls' : 'Controls'}</button>
        <button onClick={saveSvg}>Save SVG</button>
        <button onClick={sendGcode}>Send to G-code</button>
        <span className="stats">
          {stats.lines} lines · {stats.ms.toFixed(1)} ms
        </span>
        {status && <span className={status.error ? 'error' : undefined}>{status.text}</span>}
      </header>
      <div className="static-body">
        {panelOpen && (
          <aside className="params-panel">
            <ParamsPanel schema={sketch.params} values={values} onChange={(path, v) => setValues((old) => setIn(old, path, v))} />
            <button className="params-reset" onClick={() => confirm('Reset all controls to their defaults?') && setValues(defaults(sketch.params))}>
              Reset to defaults
            </button>
          </aside>
        )}
        <canvas ref={canvasRef} />
      </div>
    </>
  )
}
