import type { Drawing } from './sketch'

const n = (v: number) => +v.toFixed(3)

/** Plotter SVG: page size in mm, user units = mm, one path per line. */
export function toSvg(d: Drawing, strokeWidth = 0.3): string {
  const paths = d.lines
    .map((l) => `<path d="M${l.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L')}"/>`)
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}mm" height="${d.height}mm" viewBox="0 0 ${d.width} ${d.height}">
<g fill="none" stroke="black" stroke-width="${strokeWidth}" stroke-linecap="round" stroke-linejoin="round">
${paths}
</g>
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
