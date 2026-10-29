/** Seeded simplex noise. Same seed, same field, so draw() stays deterministic. */

import { createNoise2D, createNoise3D } from 'simplex-noise'
import { rng } from './random'

export type Noise2 = (x: number, y: number) => number
export type Noise3 = (x: number, y: number, z: number) => number

/** 2D simplex noise in [-1, 1]. */
export const noise2 = (seed: number | string): Noise2 => createNoise2D(rng(`n2:${seed}`))

/** 3D simplex noise in [-1, 1]; use z as time for fields that breathe. */
export const noise3 = (seed: number | string): Noise3 => createNoise3D(rng(`n3:${seed}`))

/** Fractal Brownian motion: summed octaves of `n`, normalised to about [-1, 1]. */
export function fbm(n: Noise2, x: number, y: number, octaves = 4, lacunarity = 2, gain = 0.5): number {
  let sum = 0
  let amp = 1
  let freq = 1
  let norm = 0
  for (let i = 0; i < octaves; i++) {
    sum += amp * n(x * freq, y * freq)
    norm += amp
    amp *= gain
    freq *= lacunarity
  }
  return sum / norm
}

/** Samples fn(i, j) for a w x h grid, row-major (index = j * w + i), for d3-contour. */
export function sampleGrid(w: number, h: number, fn: (i: number, j: number) => number): Float64Array {
  const out = new Float64Array(w * h)
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) out[j * w + i] = fn(i, j)
  return out
}
