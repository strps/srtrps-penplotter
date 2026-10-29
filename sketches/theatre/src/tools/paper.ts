/** Paper sizes and the usable drawing area, in mm. */

export const PAPER = {
  a3: [297, 420],
  a4: [210, 297],
  a5: [148, 210],
  letter: [215.9, 279.4],
} as const

export type PaperSize = keyof typeof PAPER

export interface Area {
  x: number
  y: number
  width: number
  height: number
}

export function page(size: PaperSize, landscape: boolean, margin: number) {
  const [w, h] = PAPER[size]
  const [width, height] = landscape ? [h, w] : [w, h]
  const area: Area = { x: margin, y: margin, width: width - 2 * margin, height: height - 2 * margin }
  return { width, height, area }
}
