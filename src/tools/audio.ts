/** Audio analysis frame handed to sketches via DrawContext. `startMic`/`startFile`/`readFrame`
 *  are the live Web Audio engine (browser only); `syntheticAudio` is a deterministic stand-in
 *  for tests and previews. */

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

// ---------------------------------------------------------------- live engine (browser)

const MAX_HISTORY = 64
const MAX_ONSETS = 32
const FFT = 2048
const DB_MIN = -100
const DB_MAX = -30
const F_LO = 30
const F_HI = 16000

interface Engine {
  ctx: AudioContext
  analyser: AnalyserNode
  source: AudioNode
  stream?: MediaStream
  media?: HTMLMediaElement
  url?: string
  freq: Float32Array<ArrayBuffer>
  wave: Float32Array<ArrayBuffer>
  start: number
  bandBins: [number, number][]
  smooth: Float32Array
  level: number
  bass: number
  mid: number
  treble: number
  history: Float32Array[]
  onsets: number[]
  prevBass: number
  fluxAvg: number
}

let engine: Engine | null = null

const norm = (db: number) => Math.min(1, Math.max(0, (db - DB_MIN) / (DB_MAX - DB_MIN)))

function binRange(ctx: AudioContext, f0: number, f1: number): [number, number] {
  const hz = ctx.sampleRate / FFT
  const a = Math.max(1, Math.floor(f0 / hz))
  return [a, Math.max(a + 1, Math.ceil(f1 / hz))]
}

function create(ctx: AudioContext, source: AudioNode): Engine {
  const analyser = ctx.createAnalyser()
  analyser.fftSize = FFT
  analyser.smoothingTimeConstant = 0.5
  source.connect(analyser)
  const bandBins: [number, number][] = []
  for (let i = 0; i < BANDS; i++) {
    const f0 = F_LO * Math.pow(F_HI / F_LO, i / BANDS)
    const f1 = F_LO * Math.pow(F_HI / F_LO, (i + 1) / BANDS)
    bandBins.push(binRange(ctx, f0, f1))
  }
  return {
    ctx, analyser, source,
    freq: new Float32Array(analyser.frequencyBinCount),
    wave: new Float32Array(analyser.fftSize),
    start: ctx.currentTime,
    bandBins,
    smooth: new Float32Array(BANDS),
    level: 0, bass: 0, mid: 0, treble: 0,
    history: [], onsets: [], prevBass: 0, fluxAvg: 0,
  }
}

/** Stop any running input, release the mic and close the context. Safe to call repeatedly. */
export function stop(): void {
  const e = engine
  engine = null
  if (!e) return
  e.source.disconnect()
  e.analyser.disconnect()
  e.stream?.getTracks().forEach((t) => t.stop())
  if (e.media) {
    e.media.pause()
    e.media.removeAttribute('src')
  }
  if (e.url) URL.revokeObjectURL(e.url)
  void e.ctx.close()
}

/** Capture the microphone. Not routed to the speakers (feedback). Rejects if permission is denied. */
export async function startMic(): Promise<void> {
  stop()
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
  const ctx = new AudioContext()
  engine = create(ctx, ctx.createMediaStreamSource(stream))
  engine.stream = stream
}

/** Play an audio file (audible, looped) and analyse it. */
export async function startFile(file: File): Promise<void> {
  stop()
  const ctx = new AudioContext()
  const media = new Audio()
  media.loop = true
  const url = URL.createObjectURL(file)
  media.src = url
  const source = ctx.createMediaElementSource(media)
  source.connect(ctx.destination)
  engine = create(ctx, source)
  engine.media = media
  engine.url = url
  await ctx.resume()
  await media.play()
}

export const isActive = () => engine !== null

const smoothTo = (prev: number, next: number) => prev + (next - prev) * (next > prev ? 0.6 : 0.12)

function rangeAvg(e: Engine, f0: number, f1: number): number {
  const [a, b] = binRange(e.ctx, f0, f1)
  let sum = 0
  for (let i = a; i < b; i++) sum += norm(e.freq[i])
  return sum / (b - a)
}

/** Analyse the current audio. Call once per animation frame; null when no input is running. */
export function readFrame(): AudioFrame | null {
  const e = engine
  if (!e) return null
  e.analyser.getFloatFrequencyData(e.freq)
  e.analyser.getFloatTimeDomainData(e.wave)
  const time = e.ctx.currentTime - e.start

  const spectrum = new Float32Array(BANDS)
  for (let i = 0; i < BANDS; i++) {
    const [a, b] = e.bandBins[i]
    let sum = 0
    for (let k = a; k < b; k++) sum += norm(e.freq[k])
    e.smooth[i] = smoothTo(e.smooth[i], sum / (b - a))
    spectrum[i] = e.smooth[i]
  }
  const rawBass = rangeAvg(e, 20, 250)
  e.bass = smoothTo(e.bass, rawBass)
  e.mid = smoothTo(e.mid, rangeAvg(e, 250, 2000))
  e.treble = smoothTo(e.treble, rangeAvg(e, 2000, 12000))
  e.level = smoothTo(e.level, avg(spectrum, 0, BANDS))

  // bass onset: positive flux well above its moving average, with a refractory time
  const flux = Math.max(0, rawBass - e.prevBass)
  e.prevBass = rawBass
  const last = e.onsets[e.onsets.length - 1] ?? -1
  if (flux > e.fluxAvg * 2 + 0.04 && time - last > 0.2) {
    e.onsets.push(time)
    if (e.onsets.length > MAX_ONSETS) e.onsets.shift()
  }
  e.fluxAvg += (flux - e.fluxAvg) * 0.1

  e.history.unshift(spectrum)
  if (e.history.length > MAX_HISTORY) e.history.pop()

  return {
    time,
    level: e.level,
    bass: e.bass,
    mid: e.mid,
    treble: e.treble,
    spectrum,
    waveform: e.wave.slice(0, WAVE),
    history: e.history.slice(1),
    onsets: e.onsets.slice(),
  }
}
