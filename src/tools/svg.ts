import { layers, type Drawing } from './sketch'

const n = (v: number) => +v.toFixed(3)

/** Plotter SVG: page size in mm, user units = mm, one path per line, stroked in the ink colour.
 *  The background is a CSS style on the root, so viewers show it but plotter tools see no extra shape. */
export function toSvg(d: Drawing, strokeWidth = 0.3): string {
  const path = (l: number[][]) => `<path d="M${l.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')}"/>`
  const bg = d.background ? ` style="background:${d.background}"` : ''
  const attrs = (color: string, width: number) =>
    `fill="none" stroke="${color}" stroke-width="${n(width)}" stroke-linecap="round" stroke-linejoin="round"`
  if (!d.pens || !d.pen) {
    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}mm" height="${d.height}mm" viewBox="0 0 ${d.width} ${d.height}"${bg}>
<g ${attrs(d.ink ?? 'black', strokeWidth)}>
${d.lines.map(path).join('\n')}
</g>
</svg>
`
  }
  // several pens: one Inkscape layer each, in plotting order, so a pen can be plotted on its own
  const groups = layers(d, strokeWidth).map(
    ({ pen, lines }, i) =>
      `<g inkscape:groupmode="layer" id="pen${i + 1}" inkscape:label="${i + 1} ${pen.color} ${n(pen.width)}mm" ${attrs(pen.color, pen.width)}>
${lines.map(path).join('\n')}
</g>`,
  )
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${d.width}mm" height="${d.height}mm" viewBox="0 0 ${d.width} ${d.height}"${bg}>
${groups.join('\n')}
</svg>
`
}

export function download(filename: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  URL.revokeObjectURL(url)
}
