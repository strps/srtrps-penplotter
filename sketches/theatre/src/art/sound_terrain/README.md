# Sound terrain

Every spectrum the microphone has heard recently is drawn as one ridge line, newest in front and older sounds receding into the distance. The result is the familiar stacked-spectrum landscape: peaks at the bass end, a slope down toward the treble, and a history that slowly rolls away behind you. Rows in front hide the rows behind them, so it reads as a solid mountain range rather than a tangle of wires. Without audio the sketch draws a seeded imaginary spectrum that you can scroll with Theatre.js.

<!-- photo: plotted result goes here -->

## How it works

Each row is a spectrum of 64 log-spaced bands from `AudioFrame` in `src/tools/audio.ts`. With live audio the rows are `[audio.spectrum, ...audio.history]`, newest first, cut to the `rows` prop (history holds at most 63 past spectra). The sketch stays pure: the audio frame is read once per animation frame by the app and passed in through the draw context.

With `audio` null the rows come from `fakeRow`: a downward tilt (more energy at low frequencies), seeded `noise2` peaks (`src/tools/noise.ts`) that vary slowly from row to row, and a finer noise on top. The `time` prop shifts the noise coordinate along the row axis by `time * speed` rows, so scrubbing the timeline makes the terrain flow toward the viewer.

Row r becomes a polyline along x with `points` samples, interpolated between bands, with height `value * amp`. Row 0 sits at the front of a depth slab, later rows further back. All points go through `camera` and `project` from `src/tools/projection.ts` (a perspective camera built with gl-matrix) and `fitToArea` frames them with a fixed reference box so the picture does not rescale when the loudness changes.

Hidden lines use the ridge-line method instead of polygon subtraction. A `horizon` array stores, for each of 480 horizontal buckets across the page, the highest point drawn so far. Rows are processed front to back. A row is sampled finely enough that there is a sample per bucket; a sample is visible if it lies above the horizon of its bucket, and runs of visible samples become the output polylines. After the row has been cut, the horizon is raised wherever the row reached higher. This costs rows times samples operations, much cheaper than `subtract` against hundreds of polygons. Finally `simplifyLines` from `src/tools/lines.ts` removes the redundant collinear samples.

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper and drawing area | A4, 10-25 mm | no |
| seed | different fallback spectrum | 0-9999 | no |
| terrain.rows | number of spectra shown | 30-60 | no |
| terrain.points | samples per row | 64-160 | no |
| terrain.amp | height of a full-scale band | 40-100 | yes |
| terrain.time | scrolls the fallback spectra | 0-100 | yes |
| terrain.speed | rows scrolled per time unit | 2-10 | yes |
| terrain.roughness | detail of the fallback spectrum | 1-3 | no |
| view.yaw / pitch / distance / fov | camera | pitch 15-45 | yes |

## Plotting notes

A frame saved while the sound is playing is a snapshot of the last second or two. Because the horizon cut is sampled per bucket, cut ends can be off by up to half a millimetre; this is invisible with a 0.4 mm pen. Rows never cross each other, so a plot with 50 rows has fairly few paths and is fast. Pitch below 15 degrees makes the rows overlap heavily and hides most of the data, while a high pitch separates them but flattens the mountains. Pause the music before saving to avoid a different frame than the one you pressed the button on.

## Variations

Mirror the terrain by drawing a second copy with negative `amp` for a symmetrical view. Use a few rows only and a large `amp` for stage-like spikes. Colour each row with a different pen if your plotter supports pen changes. Replace the horizon with a filled silhouette using `clipLines` to draw the area under each ridge as hatching, or swap the frequency axis for the waveform to get an oscilloscope landscape.
