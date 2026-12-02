/** Dependency-light preview raster: anti-aliased pen strokes in the drawing's colours, encoded as an RGBA PNG.
 *  Pure TypeScript (fflate for deflate), so it runs in node for `pnpm render` and in the browser. */

import { zlibSync } from 'fflate'
import { parseHex } from './paper'
import type { Drawing } from './sketch'

/** Rasterizes the drawing `widthPx` wide. Returns ink coverage per pixel (0 = paper, 255 = ink). */
export function rasterize(d: Drawing, widthPx: number, penWidth = 0.3) {
  const scale = widthPx / d.width
  const w = Math.round(widthPx)
  const h = Math.round(d.height * scale)
  const ink = new Uint8Array(w * h)
  const r = Math.max(0.65, (penWidth * scale) / 2) // stroke radius in px
  const reach = Math.ceil(r + 1)

  const stamp = (cx: number, cy: number) => {
    const x0 = Math.max(0, Math.floor(cx - reach))
    const x1 = Math.min(w - 1, Math.ceil(cx + reach))
    const y0 = Math.max(0, Math.floor(cy - reach))
    const y1 = Math.min(h - 1, Math.ceil(cy + reach))
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const cover = r + 0.5 - Math.sqrt(dx * dx + dy * dy)
        if (cover <= 0) continue
        const v = cover >= 1 ? 255 : Math.round(cover * 255)
        const i = y * w + x
        if (v > ink[i]) ink[i] = v
      }
    }
  }

  for (const line of d.lines) {
    for (let k = 1; k < line.length; k++) {
      const ax = line[k - 1][0] * scale
      const ay = line[k - 1][1] * scale
      const bx = line[k][0] * scale
      const by = line[k][1] * scale
      const steps = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / 0.5))
      for (let s = k === 1 ? 0 : 1; s <= steps; s++) stamp(ax + ((bx - ax) * s) / steps, ay + ((by - ay) * s) / steps)
    }
    if (line.length === 1) stamp(line[0][0] * scale, line[0][1] * scale)
  }
  return { width: w, height: h, ink }
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    t[n] = c >>> 0
  }
  return t
})()

function crc32(bytes: Uint8Array) {
  let c = 0xffffffff
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array) {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** 8-bit RGBA PNG of a coverage raster: `inkColor` blended over `background` (CSS hex, defaults white / #111). */
export function encodePng(
  { width, height, ink }: { width: number; height: number; ink: Uint8Array },
  background = '#ffffff',
  inkColor = '#111111',
): Uint8Array {
  const bg = parseHex(background)
  const fg = parseHex(inkColor)
  const row = width * 4 + 1
  const raw = new Uint8Array(row * height)
  for (let y = 0; y < height; y++) {
    raw[y * row] = 0 // filter: none
    for (let x = 0; x < width; x++) {
      const t = (ink[y * width + x] / 255) * (fg[3] / 255)
      const o = y * row + 1 + x * 4
      for (let c = 0; c < 4; c++) raw[o + c] = Math.round(bg[c] + (fg[c] - bg[c]) * t)
      raw[o + 3] = Math.round(bg[3] + (255 - bg[3]) * t) // ink is opaque over transparent paper
    }
  }
  const ihdr = new Uint8Array(13)
  const v = new DataView(ihdr.buffer)
  v.setUint32(0, width)
  v.setUint32(4, height)
  ihdr.set([8, 6, 0, 0, 0], 8) // 8-bit, RGBA, deflate, no filter, no interlace
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlibSync(raw, { level: 6 })),
    chunk('IEND', new Uint8Array(0)),
  ]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
