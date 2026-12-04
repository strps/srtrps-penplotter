/** Page formats, the usable drawing area (mm) and the shared page / colour props. */

import { types } from '@theatre/core'

/** Portrait [width, height] in mm; `landscape` swaps them. */
export const PAPER = {
  a3: [297, 420],
  a4: [210, 297],
  a5: [148, 210],
  letter: [215.9, 279.4],
  // digital formats: only the aspect ratio matters, the mm size just sets how thick a pen looks
  wide: [320, 180], // 16:9 video / screens (1920×1080, 3840×2160)
  story: [180, 320], // 9:16 reels, stories, shorts
  square: [200, 200], // 1:1 posts
  post: [200, 250], // 4:5 portrait posts
  classic: [240, 180], // 4:3
  cinema: [420, 180], // 21:9 ultrawide
} as const

export type PaperSize = keyof typeof PAPER | 'custom'

export const SIZE_LABELS: Record<PaperSize, string> = {
  a3: 'A3',
  a4: 'A4',
  a5: 'A5',
  letter: 'Letter',
  wide: '16:9 video',
  story: '9:16 story',
  square: '1:1 square',
  post: '4:5 post',
  classic: '4:3',
  cinema: '21:9 cinema',
  custom: 'Custom',
}

/** The `page` prop every sketch uses. `width` / `height` only apply when size is Custom. */
export const pageProps = () =>
  types.compound({
    size: types.stringLiteral('a4' as PaperSize, SIZE_LABELS),
    landscape: types.boolean(false),
    margin: types.number(15, { range: [0, 50] }), // mm
    width: types.number(200, { range: [10, 2000] }), // mm, custom size
    height: types.number(200, { range: [10, 2000] }), // mm, custom size
  })

/** The `colors` prop: paper and pen colour for previews, video and PNG; the SVG keeps the pen colour. */
export const colorProps = () =>
  types.compound({
    background: types.rgba({ r: 1, g: 1, b: 1, a: 1 }),
    ink: types.rgba({ r: 0.067, g: 0.067, b: 0.067, a: 1 }),
  })

export interface PageSettings {
  size: PaperSize
  landscape: boolean
  margin: number
  width: number
  height: number
}

export interface Area {
  x: number
  y: number
  width: number
  height: number
}

export function page({ size, landscape, margin, width: cw, height: ch }: PageSettings) {
  const [w, h] = size === 'custom' ? [Math.max(1, cw), Math.max(1, ch)] : PAPER[size]
  const [width, height] = landscape ? [h, w] : [w, h]
  const m = Math.min(Math.max(0, margin), width / 2 - 0.5, height / 2 - 0.5) // keep a drawable area
  const area: Area = { x: m, y: m, width: width - 2 * m, height: height - 2 * m }
  return { width, height, area }
}

export interface Rgba {
  r: number
  g: number
  b: number
  a: number
}

/** Theatre rgba (0..1 channels) to a CSS hex colour, alpha dropped when opaque. */
export function cssColor({ r, g, b, a }: Rgba): string {
  const h = (v: number) =>
    Math.round(Math.min(1, Math.max(0, v)) * 255)
      .toString(16)
      .padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}${a >= 1 ? '' : h(a)}`
}

/** CSS hex (#rgb, #rrggbb, #rrggbbaa) to 0..255 channels. */
export function parseHex(hex: string): [number, number, number, number] {
  let s = hex.replace('#', '')
  if (s.length <= 4) s = [...s].map((c) => c + c).join('')
  const v = (i: number) => parseInt(s.slice(i, i + 2), 16)
  return [v(0), v(2), v(4), s.length >= 8 ? v(6) : 255]
}
