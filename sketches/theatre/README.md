# Theatre.js sketches

Real-time sketches with animation curves: TypeScript + React + Vite, animated with
[Theatre.js](https://www.theatrejs.com/). Every sketch parameter can be keyframed and
eased in the studio's curve editor, and the preview is exactly what gets plotted.

```
theatre/
└── src/
    ├── tools/          # reusable helpers
    │   ├── geometry.ts    # points, convex hull, hidden-line removal (segments vs convex shapes)
    │   ├── hatching.ts    # hatch / cross-hatch for convex polygons
    │   ├── paper.ts       # page sizes, margins, drawing area (mm)
    │   ├── random.ts      # seeded PRNG: rng(seed) → () => [0, 1)
    │   ├── sketch.ts      # Sketch / Drawing types
    │   ├── render.ts      # canvas preview
    │   ├── optimize.ts    # join lines + order them for less pen-up travel (export only)
    │   ├── svg.ts         # plotter SVG + download
    │   ├── converter.ts   # client for the svg2gcode API
    │   └── theatre.ts     # Theatre.js project
    ├── art/            # one folder per sketch
    │   └── hex_grid/
    └── sketches.ts     # registry: add new sketches here
```

Same rule as `vsketch/`: if two sketches need it, it goes in `tools/`.

## Setup and run

```bash
cd sketches/theatre
pnpm install
pnpm dev            # http://localhost:5173
```

## Animating

- Click **Hex grid → Params** in the outline (top left) to show every prop in the
  props panel (right).
- Right-click a prop → *Sequence* to animate it. The timeline appears at the bottom
  once a prop is sequenced and Params is selected in the outline. Select two keyframes to edit the
  easing curve between them.
- The icons in the studio's top corners pin or unpin the outline (left) and props
  panel (right). An unpinned panel shows while you hover that edge.
- Space or the toolbar's **Play** button plays the sequence.
- **Studio** in the toolbar (or `Alt+\`) hides or shows the whole studio.

Animations are saved in the browser's localStorage. To keep them in git, use the
project's **Export** button in the studio and save the file as `src/theatre-state.json`;
it is loaded automatically when it exists.

## Plotting

- **Save SVG** downloads the current frame (lines joined and sorted), named after the
  sequence time.
- **Send to G-code** posts that SVG to the converter and downloads the G-code. Start it
  first with `cd svg2gcode && cargo run` (port 3005). Set `VITE_CONVERTER_URL` in
  `.env.local` to use another address.

## New sketch

1. Create `src/art/my_sketch/index.ts` exporting `defineSketch({ id, title, props, draw })`.
   `props` are Theatre.js props (`types.number`, `types.compound`, …); `draw(values)`
   returns `{ width, height, lines }` in mm.
2. Add it to `SKETCHES` in `src/sketches.ts`; a picker appears when there's more than one.

Keep `draw` fast (it runs every animation frame): hide lines with `subtract()` against
convex `occluder()`s rather than general polygon booleans.

Keep `draw` deterministic too: never use `Math.random()`, or the drawing changes on
every frame. Add a `seed` prop and use `rng(seed)` from `tools/random.ts`.

## Libraries

Drawing is done by hand in `tools/`. These libraries are installed for building new
sketches; all of them return plain numbers that convert directly to `Pt[][]`.

| Package | Use it for |
|---|---|
| [`simplex-noise`](https://github.com/jwagner/simplex-noise.js) | 2D/3D/4D noise: flow fields, displacement, wobble. Pass `rng(seed)` to `createNoise3D()` so it's reproducible; use time or a prop as the extra dimension to animate smoothly. |
| [`d3-contour`](https://github.com/d3/d3-contour) | Isolines (marching squares) of any grid of values, such as a noise field. Gives topographic maps. |
| [`d3-delaunay`](https://github.com/d3/d3-delaunay) | Voronoi and Delaunay. Voronoi cells are convex, so `hatch()` and `occluder()` work on them directly. |
| [`poisson-disk-sampling`](https://github.com/kchapelier/poisson-disk-sampling) | Evenly spaced random points, fixed or variable density. Pass `rng(seed)` as the second argument. |
| [`clipper2-ts`](https://github.com/countertype/clipper2-ts) | Booleans and offsetting for any polygon, including concave shapes and holes: concentric fills, outlines, clipping hatching to non-convex shapes. Slower than the convex tools, so watch `ms` in the toolbar. |
| [`flatbush`](https://github.com/mourner/flatbush) | Spatial index for fast neighbour and overlap queries, e.g. keeping flow-field lines apart. |
| [`simplify-js`](https://github.com/mourner/simplify-js) | Remove redundant points from dense lines (noise, contours) before export. |
| [`gl-matrix`](https://github.com/toji/gl-matrix) | 3D transforms and projection for wireframes; pair with `subtract()` for hidden lines. |

What was left out, and why:
- `seedrandom`, `alea`: no release since 2019 and 2021, so `tools/random.ts` covers seeding in about 30 lines instead.
- `polygon-clipping` / `polyclip-ts`: they only do booleans, while `clipper2-ts` also offsets.
- `canvas-sketch-util`: no release since 2019, and it overlaps with the packages above.
- `hersheytext` (single-stroke fonts): no release since 2020, and it depends on a Node-only `cheerio` 0.22. If text is needed, load the Hershey SVG fonts directly.
- `clipper2-ts` is pinned to `2.0.1` because its npm `latest` tag points at a prerelease.

## Sound

No package is needed: the browser's Web Audio API reads the microphone or an audio
file. An `AnalyserNode` gives the spectrum (`getByteFrequencyData`) and the waveform
(`getFloatTimeDomainData`) every frame, which can be averaged into levels such as
bass, mid and treble (0–1). Two pieces aren't built yet:

- `App.tsx` redraws only when a Theatre value changes. A sound-reactive sketch also needs
  a redraw on every animation frame while audio is running.
- `draw(values)` takes only Theatre values. Audio levels would be a second argument,
  e.g. `draw(values, { audio })`, so sketches stay pure functions of their inputs.

Live audio can't be replayed exactly, so to plot a frame use **Save SVG** while it's
running. Consider [`meyda`](https://github.com/meyda/meyda) only if you need features like
spectral centroid, chroma or loudness; its last release was April 2024.
