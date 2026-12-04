import { SKETCHES } from './sketches'
import { CONVERTER_URL, sendToConverter } from './tools/converter'
import { optimize } from './tools/optimize'
import type { Drawing } from './tools/sketch'
import { download, toSvg } from './tools/svg'

export type Status = { text: string; error?: boolean } | null

/** Sketch picker: changing it loads the other sketch's URL. */
export function SketchSelect({ id }: { id: string }) {
  if (SKETCHES.length < 2) return null
  return (
    <select value={id} onChange={(e) => (location.hash = `#/${e.target.value}`)}>
      {SKETCHES.map((s) => (
        <option key={s.id} value={s.id}>
          {s.title}
        </option>
      ))}
    </select>
  )
}

/** Save SVG / Send to G-code for the drawing on screen. */
export function outputActions(frame: () => { name: string; drawing: Drawing }, setStatus: (s: Status) => void) {
  const svgOf = () => {
    const { name, drawing } = frame()
    return { name, svg: toSvg(optimize(drawing)) }
  }
  return {
    saveSvg() {
      const { name, svg } = svgOf()
      download(`${name}.svg`, svg, 'image/svg+xml')
    },
    async sendGcode() {
      const { name, svg } = svgOf()
      setStatus({ text: 'Converting…' })
      try {
        const gcode = await sendToConverter(svg, `${name}.svg`)
        download(`${name}.gcode`, gcode)
        setStatus({ text: 'G-code saved' })
      } catch (e) {
        const reason = e instanceof TypeError ? `is the converter running at ${CONVERTER_URL}?` : String(e)
        setStatus({ text: `Conversion failed: ${reason}`, error: true })
      }
    },
  }
}
