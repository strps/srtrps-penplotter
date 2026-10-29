/** Seeded randomness. `draw` runs every frame, so anything random must come from a
 *  seed (usually a sketch prop) or the drawing flickers during playback. */

/** sfc32: fast, small-state PRNG returning floats in [0, 1). Same seed, same sequence. */
export function rng(seed: number | string): () => number {
  // hash the seed into four 32-bit words (cyrb128)
  const str = String(seed)
  let h1 = 1779033703
  let h2 = 3144134277
  let h3 = 1013904242
  let h4 = 2773480762
  for (let i = 0; i < str.length; i++) {
    const k = str.charCodeAt(i)
    h1 = h2 ^ Math.imul(h1 ^ k, 597399067)
    h2 = h3 ^ Math.imul(h2 ^ k, 2869860233)
    h3 = h4 ^ Math.imul(h3 ^ k, 951274213)
    h4 = h1 ^ Math.imul(h4 ^ k, 2716044179)
  }
  let a = Math.imul(h3 ^ (h1 >>> 18), 597399067)
  let b = Math.imul(h4 ^ (h2 >>> 22), 2869860233)
  let c = Math.imul(h1 ^ (h3 >>> 17), 951274213)
  let d = Math.imul(h2 ^ (h4 >>> 19), 2716044179)

  return () => {
    a |= 0
    b |= 0
    c |= 0
    d |= 0
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
}
