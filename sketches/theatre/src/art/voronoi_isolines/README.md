# Voronoi distance isolines

Scatter a handful of points, then measure for every spot on the page how far it is from the closest of them. Draw lines of equal distance and you get a pattern of nested rings around each point that merge into sharp creases exactly where two points are equally close, which is the Voronoi boundary. A little noise added to the distance wobbles the rings so they look like ripples on a pond, tree growth rings or the contours of a cratered moon. When sound is available, the points move with the bass and the mid range, and the rings swim.

<!-- photo: plotted result goes here -->

## How it works

1. **Seeds.** `tools/voronoi.poissonPoints`, a wrapper around `poisson-disk-sampling`, creates blue-noise points at least `seeds.minDist` apart. The random generator comes from `tools/random.rng` keyed by the seed, which keeps the draw deterministic.
2. **Audio nudge.** When `ctx.audio` is present, each seed receives two seeded random directions. It is moved along the first by `audio.bass` times `react` millimetres and along the second by `audio.mid` times `react`. With no audio, the offset is zero and the drawing is unchanged, so the sketch looks the same in the browser and in `pnpm smoke`.
3. **Distance field.** A grid covering the drawing area is filled by `tools/noise.sampleGrid`. For each node the sketch asks `d3-delaunay` for the nearest seed with `Delaunay.find`. The previous answer is passed as the starting hint, and because the grid is walked row by row, the nearest seed rarely changes from one node to the next, so each lookup takes only a step or two instead of a full search.
4. **Wobble.** A value from `tools/noise.noise2` times `lines.wobble` millimetres is added to the distance. Zero wobble gives perfect circles and straight creases; larger values give hand-drawn, liquid lines.
5. **Isolines.** `tools/lines.contourLines`, built on `d3-contour`, extracts rings at every multiple of `lines.spacing`, `lines.count` times. The rings run through the grid and are mapped back to millimetres on the page.
6. **Clean-up.** `tools/lines.simplifyLines` (`simplify-js`) trims points that lie on nearly straight stretches.

```
   . seed          rings of equal distance
      ( ( (  .  ) ) )  <- crease where two seeds are equidistant
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and border | A4, 10 to 20 mm | no |
| seed | different arrangement of points | any integer | no |
| seeds.minDist | minimum spacing between seeds; fewer, bigger families of rings as it grows | 25 to 60 mm | no |
| seeds.resolution | grid cell size; smaller is smoother but slower | 1 to 2.5 mm | no |
| lines.spacing | distance between consecutive isolines | 1.5 to 4 mm | yes |
| lines.count | how many isolines are drawn | 12 to 40 | yes |
| lines.wobble | noise amplitude added to the distance | 0 to 8 mm | yes |
| lines.wobbleScale | size of the wobble features | 20 to 100 mm | yes |
| react | seed movement at full bass or mid | 5 to 30 mm | yes |

## Plotting notes

- The contour rings are closed loops that may run along the margin edge, where the field is cut by the grid. If you dislike a drawn frame, raise the margin and trim the page when mounting.
- A 0.3 mm to 0.5 mm pen works well with `lines.spacing` of 2 mm or more. Closer spacing makes the creases dense and dark.
- Ring counts are high near the seeds, so plotting time rises with `lines.count` and with the number of seeds. Both are cheap for the browser but long on paper.
- Ordering matters on a plotter: run the file through an optimiser to join and sort the loops, otherwise the pen jumps over the page.
- Reduce `seeds.resolution` only if the lines look polygonal; the simplification step keeps the file size under control.

## Variations

- Set `lines.wobble` to zero for a crisp geometric map of concentric circles with mitred creases.
- Make `seeds.minDist` large and `lines.count` large, so a few seeds produce a vast landscape of ripples.
- Keyframe `lines.wobble` over time and keep `lines.wobbleScale` high to make the whole field slowly flow.
- Increase `react` and play music: the seeds drift along their own directions, and bass hits push the pattern open.
- Take a snapshot of one frame while sound is live and save the SVG; the drawing is a pure function of the audio frame it receives.
- Multiply the field by a second noise term instead of adding it to obtain stretched, directional ripples.
