import type { Drawing } from './sketch'

/** Draw the page and its lines centred in the canvas, resizing its backing store to match. */
export function render(canvas: HTMLCanvasElement, d: Drawing, penWidth = 0.3) {
  const dpr = window.devicePixelRatio || 1
  const cssWidth = canvas.clientWidth
  const cssHeight = canvas.clientHeight
  if (canvas.width !== Math.round(cssWidth * dpr) || canvas.height !== Math.round(cssHeight * dpr)) {
    canvas.width = Math.round(cssWidth * dpr)
    canvas.height = Math.round(cssHeight * dpr)
  }
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.fillStyle = '#26262b'
  ctx.fillRect(0, 0, cssWidth, cssHeight)

  const pad = 32
  const scale = Math.min((cssWidth - 2 * pad) / d.width, (cssHeight - 2 * pad) / d.height)
  if (scale <= 0) return
  ctx.translate((cssWidth - d.width * scale) / 2, (cssHeight - d.height * scale) / 2)
  ctx.scale(scale, scale)

  ctx.fillStyle = '#fff'
  ctx.fillRect(0, 0, d.width, d.height)

  ctx.beginPath()
  for (const line of d.lines) {
    ctx.moveTo(line[0][0], line[0][1])
    for (let i = 1; i < line.length; i++) ctx.lineTo(line[i][0], line[i][1])
  }
  ctx.strokeStyle = '#111'
  ctx.lineWidth = Math.max(penWidth, 0.75 / scale) // never thinner than ~1 screen px
  ctx.lineCap = 'round'
  ctx.stroke()
}
