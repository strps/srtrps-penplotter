import { layers, type Drawing } from './sketch'

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

/** Paints the page (its background colour) and its lines at `scale` px per mm, with the page's top-left at the current origin. */
export function paintPage(ctx: Ctx2D, d: Drawing, scale: number, penWidth = 0.3) {
  ctx.save()
  ctx.scale(scale, scale)
  ctx.fillStyle = d.background ?? '#fff'
  ctx.fillRect(0, 0, d.width, d.height)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const { pen, lines } of layers(d, penWidth)) {
    ctx.beginPath()
    for (const line of lines) {
      ctx.moveTo(line[0][0], line[0][1])
      for (let i = 1; i < line.length; i++) ctx.lineTo(line[i][0], line[i][1])
    }
    ctx.strokeStyle = pen.color
    ctx.lineWidth = Math.max(pen.width, 0.75 / scale) // never thinner than ~1 screen px
    ctx.stroke()
  }
  ctx.restore()
}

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
  paintPage(ctx, d, scale, penWidth)
}
