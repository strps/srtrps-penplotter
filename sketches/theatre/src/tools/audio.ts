/** Audio analysis frame handed to sketches via DrawContext. The live engine comes later;
 *  `syntheticAudio` gives a deterministic stand-in for tests and previews. */

export interface AudioFrame {
  /** seconds since the input started */
  time: number
  /** overall level and three band levels, smoothed, 0-1 */
  level: number
  bass: number
  mid: number
  treble: number
  /** 64 log-spaced bands, 0-1 */
  spectrum: Float32Array
  /** time-domain samples, -1..1 */
  waveform: Float32Array
  /** past spectra, newest first, at most 64 rows */
  history: Float32Array[]
  /** times (s) of recent bass onsets, newest last, at most 32 */
  onsets: number[]
}

const BANDS = 64
const WAVE = 512
const HISTORY = 32
const BEAT = 0.5 // s between synthetic bass hits

function spectrumAt(t: number): Float32Array {
  const s = new Float32Array(BANDS)
  const beat = Math.exp(-((t % BEAT) / BEAT) * 5)
  for (let i = 0; i < BANDS; i++) {
    const x = i / (BANDS - 1)
    const tilt = Math.pow(1 - x, 1.5)
    const wob = 0.5 + 0.5 * Math.sin(t * (1.3 + x * 4) + i * 0.7)
    s[i] = Math.min(1, Math.max(0, tilt * (0.35 + 0.4 * wob) + (i < 10 ? 0.5 * beat : 0)))
  }
  return s
}

const avg = (a: Float32Array, from: number, to: number) => {
  let sum = 0
  for (let i = from; i < to; i++) sum += a[i]
  return sum / (to - from)
}

/** Deterministic fake audio at time `t` seconds: same t, same frame. */
export function syntheticAudio(t: number): AudioFrame {
  const spectrum = spectrumAt(t)
  const history: Float32Array[] = []
  for (let k = 1; k <= HISTORY; k++) history.push(spectrumAt(t - k * 0.05))
  const waveform = new Float32Array(WAVE)
  for (let i = 0; i < WAVE; i++) {
    waveform[i] = 0.6 * Math.sin(t * 40 + i * 0.15) * (0.4 + 0.6 * Math.sin(i * 0.01 + t))
  }
  const onsets: number[] = []
  for (let n = Math.floor(t / BEAT); n >= 0 && onsets.length < 32; n--) onsets.unshift(n * BEAT)
  return {
    time: t,
    level: avg(spectrum, 0, BANDS),
    bass: avg(spectrum, 0, 10),
    mid: avg(spectrum, 10, 38),
    treble: avg(spectrum, 38, BANDS),
    spectrum,
    waveform,
    history,
    onsets,
  }
}
