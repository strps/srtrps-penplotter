# Spectrum Voronoi

A page of stained-glass cells whose density follows a sound spectrum. Quiet regions are made of a few large, lightly hatched cells; loud regions break into many small, darkly hatched ones. Played with music, the page looks like an equaliser drawn in tone instead of bars. With no audio it uses a seeded fake spectrum that you can scrub in Theatre.js, so a plotted frame is the picture at one instant of the song.

<!-- photo: plotted result goes here -->

## How it works

The page is split into regions, one per band group: either vertical bands from left to right (low to high pitch) or concentric rings from the centre outward. Each region gets one level between 0 and 1. With live audio the level is the mean of a slice of `audio.spectrum`, the 64 log-spaced bands from `src/tools/audio.ts`. Because the bands are log-spaced, equal slices are equal steps in pitch. With no audio the level comes from `noise2` in `src/tools/noise.ts`, sampled at the band index and the `time` prop, which gives smooth, seeded movement. The level is then scaled by `gain` and lifted to at least `base`.

Points come from `poissonPoints` in `src/tools/voronoi.ts`, a wrapper around poisson-disk-sampling. Its density function returns the region level at each position, and the sampler spaces points between `minDist` (loudest) and `maxDist` (silent). The point list is capped at `maxPoints`, because sampling happens on every frame and is the main cost of the sketch.

`voronoiCells` (d3-delaunay underneath) then turns the points into convex cells clipped to the page. Every cell is shrunk slightly towards its seed point to leave a gap, outlined, and filled with `hatch()` from `src/tools/hatching.ts`. Hatch spacing comes from `spacingForTone(level)`, so louder regions have closer lines. Convex cells are the reason the simple `hatch()` is enough here and no clipper2 call is needed. The hatch angle is the base `angle` plus a seeded random offset up to `jitter` per cell, drawn from `rng` in `src/tools/random.ts`.

```
quiet            loud
+-------+----+--+-+-+
|       |    |//|\|/|
|       |    |//|/|\|
+-------+----+--+-+-+
```

## Parameters

| prop | effect | good range | keyframe? |
|---|---|---|---|
| page.size, landscape, margin | paper and drawing area | A4, 10-20 mm | no |
| seed | point layout and angle jitter | any | no |
| layout.mode | vertical bands or radial rings | either | no |
| layout.bands | number of regions | 5-12 | rarely |
| cells.minDist | spacing in the loudest regions | 4-7 mm | yes |
| cells.maxDist | spacing in silent regions | 10-20 mm | yes |
| cells.maxPoints | hard cap on cells | 600-1200 | no |
| cells.lead | gap between cells | 0.4-1.5 mm | yes |
| sound.time | position of the fake spectrum without audio | 0-60 s | yes |
| sound.gain | scales all levels | 0.6-1.5 | yes |
| sound.base | floor level of a silent region | 0-0.3 | yes |
| hatch.angle | base hatch direction | 0-180 | yes |
| hatch.jitter | random angle per cell | 0-90 | yes |
| hatch.minSpacing, maxSpacing | line spacing, loud and silent | 0.5 and 4 mm | yes |

## Plotting notes

Check `hatch.minSpacing` against your pen: with a 0.4 mm pen, spacing below 0.5 mm turns into a solid blotch and can wear the paper. A dense frame has several thousand strokes, and the exported SVG is joined and ordered by `src/tools/optimize.ts`, which helps with pen-up travel but not with the number of strokes. Plotting time grows with `maxPoints`, so lower it for a quicker plot. Each hatch line stops at its cell outline, so a pen with a soft tip may bleed at the corners; a larger `lead` avoids it.

Live audio changes the picture every frame, so use Save SVG while the music is running to capture a moment. The preview is not reproducible after that; the frame you saved is the artwork. Without audio the drawing depends only on the Theatre.js values, so the same time gives the same plot.

<!-- Live audio has not been tested in a browser; the static fallback is what the headless smoke test checks. -->

## Variations

- Switch `layout.mode` to radial for a target-like picture, with bass at the centre.
- Keyframe `sound.time` to scrub through a looping pattern, or `sound.gain` to fade the pattern in.
- Set `hatch.jitter` to 0 for a calm, uniform direction; set it to 90 for a chaotic one.
- Use `cells.lead` of 0 and a thick pen for cells that share outlines.
- Replace the hatch with `crossHatch` in the loud regions only, using a tone threshold.
- Take the number of regions from the real band count (64) for a very fine equaliser.
