# srtrps-penplotter

Generative art for a pen plotter: TypeScript + React + Vite sketches that export plotter SVG,
and a Rust converter that turns the SVG into G-code.

| Path | What |
| --- | --- |
| [src/](src/) | The sketches app (this README) |
| [svg2gcode/](svg2gcode/) | Rust + Axum API (and React frontend) that converts SVG to G-code |
| [docs/agent/](docs/agent/) | Planning notes from the phased work on the sketches |

Typical flow: write a sketch in `src/art/` → preview it → **Save SVG** → convert with `svg2gcode` → plot.

Sketches come in two kinds. **Theatre sketches** are animated: every parameter can be
keyframed with [Theatre.js](https://www.theatrejs.com/), and the preview is exactly what gets
plotted. **Static sketches** (such as the point grid) have no timeline: they use a plain
parameter panel beside the canvas, and `#/<id>` loads without Theatre at all.

```
src/
├── tools/          # reusable helpers
│   ├── geometry.ts    # points, convex hull, hidden-line removal (segments vs convex shapes)
│   ├── hatching.ts    # hatch / cross-hatch for convex polygons
│   ├── paper.ts       # page sizes, margins, drawing area (mm)
│   ├── random.ts      # seeded PRNG: rng(seed) → () => [0, 1)
│   ├── noise.ts       # seeded simplex noise2/noise3, fbm, sampleGrid
│   ├── clip.ts        # clipper2: offset, union, intersect, clipLines, hatchPolygon (any polygon)
│   ├── voronoi.ts     # poissonPoints (variable density) and voronoiCells
│   ├── lines.ts       # simplifyLines, contourLines (d3-contour rings in mm)
│   ├── projection.ts  # gl-matrix camera, project, fitToArea, hiddenLineRender
│   ├── audio.ts       # Web Audio engine (mic / file) and the AudioFrame type
│   ├── sketch.ts      # Sketch / StaticSketch / Drawing (with pens) / DrawContext types
│   ├── params.ts      # plain parameter schema for static sketches (number, select, color, group, list)
│   ├── render.ts      # canvas preview
│   ├── optimize.ts    # join lines + order them for less pen-up travel, per pen (export only)
│   ├── svg.ts         # plotter SVG (one Inkscape layer per pen) + download
│   ├── converter.ts   # client for the svg2gcode API
│   └── theatre.ts     # Theatre.js project
├── art/            # one folder per sketch: index.ts + README.md article
│   ├── hex_grid_towers/ topo/ flow/ stained_glass/ concentric/ circle_pack/
│   └── voronoi_isolines/ delaunay_landscape/ noise_sphere/ pulse_rings/
│       noise_islands/ sound_terrain/ spectrum_voronoi/ point_grid/
├── smoke.ts        # headless test of every sketch (pnpm smoke)
└── sketches.ts     # registry: add new sketches here
```

If two sketches need a helper, it goes in `tools/`.

## Sketches

Each sketch has an article (how it works, parameters, plotting notes, variations).

- Hex grid towers (`src/art/hex_grid_towers`, the reference sketch, no article): hexagonal tiles with hidden-line removal.
- [Topographic drift](src/art/topo/README.md): breathing noise contour lines, every Nth level doubled.
- [Spaced flow field](src/art/flow/README.md): noise-driven streamlines that keep their distance.
- [Voronoi stained glass](src/art/stained_glass/README.md): leaded Voronoi cells, each hatched by local noise.
- [Concentric cells](src/art/concentric/README.md): every Voronoi cell filled with shrinking outlines.
- [Circle packing growth](src/art/circle_pack/README.md): circles grow until they touch, filled with spirals or hatching.
- [Voronoi distance isolines](src/art/voronoi_isolines/README.md): contours of the distance to the nearest seed.
- [Delaunay landscape](src/art/delaunay_landscape/README.md): a lit triangulated terrain with hidden lines.
- [Noise sphere](src/art/noise_sphere/README.md): a noise-displaced sphere or torus as a hidden-line mesh.
- [Pulse rings](src/art/pulse_rings/README.md): merging rings spawned by bass onsets (or a clock).
- [Noise islands](src/art/noise_islands/README.md): contour terraces extruded into stacked islands.
- [Sound terrain](src/art/sound_terrain/README.md): spectrum history as a ridge-line landscape.
- [Spectrum Voronoi](src/art/spectrum_voronoi/README.md): cell density and hatching follow the spectrum.
- Point grid (`src/art/point_grid`, a static sketch, no article): walkers that draw continuous 45° polylines between grid points without ever touching or crossing. Entity types (`entities.ts`) decide where each walker wants to go; the engine (`walkers.ts`) enforces the rules. Options for mirroring across the centre lines, retrying short lines, and weighted strokes (colour and width per pen).

Check them all headlessly with `pnpm smoke`: it draws every registered sketch with and
without synthetic audio, and fails on empty output, non-finite or out-of-page points,
non-deterministic drawing, or a median draw time over 100 ms (it prints the times).

## Setup and run

```bash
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
  sequence time (or the seed, for static sketches). Sketches with several pens get one Inkscape layer per pen.
- **Send to G-code** posts that SVG to the converter and downloads the G-code. Start it
  first with `cd svg2gcode && cargo run` (port 3005). Set `VITE_CONVERTER_URL` in
  `.env.local` to use another address.

## New sketch

A static sketch (no Theatre) is the same idea with `defineStaticSketch({ id, title, params, draw })`,
where `params` is a schema from `tools/params.ts` and `draw(values)` takes no audio; see `art/point_grid`.

A Theatre sketch:

1. Create `src/art/my_sketch/index.ts` exporting `defineSketch({ id, title, props, draw })`.
   `props` are Theatre.js props (`types.number`, `types.compound`, …); `draw(values, ctx)`
   (`ctx.audio` is an `AudioFrame` or `null`) returns `{ width, height, lines }` in mm.
2. Add it to `SKETCHES` in `src/sketches.ts`; a picker appears when there's more than one.

Keep `draw` fast (it runs every animation frame): hide lines with `subtract()` against
convex `occluder()`s rather than general polygon booleans.

Keep `draw` deterministic too: never use `Math.random()`, or the drawing changes on
every frame. Add a `seed` prop and use `rng(seed)` from `tools/random.ts`.

## Libraries

Drawing is done by hand in `tools/`, wrapping these libraries; all of them return plain
numbers that convert directly to `Pt[][]`.

| Package | Use it for |
|---|---|
| [`simplex-noise`](https://github.com/jwagner/simplex-noise.js) | 2D/3D/4D noise: flow fields, displacement, wobble. Pass `rng(seed)` to `createNoise3D()` so it's reproducible; use time or a prop as the extra dimension to animate smoothly. |
| [`d3-contour`](https://github.com/d3/d3-contour) | Isolines (marching squares) of any grid of values, such as a noise field. Gives topographic maps. |
| [`d3-delaunay`](https://github.com/d3/d3-delaunay) | Voronoi and Delaunay. Voronoi cells are convex, so `hatch()` and `occluder()` work on them directly. |
| [`poisson-disk-sampling`](https://github.com/kchapelier/poisson-disk-sampling) | Evenly spaced random points, fixed or variable density. Pass `rng(seed)` as the second argument. |
| [`clipper2-ts`](https://github.com/countertype/clipper2-ts) | Booleans and offsetting for any polygon, including concave shapes and holes: concentric fills, outlines, clipping hatching to non-convex shapes. Slower than the convex tools, so watch `ms` in the toolbar. |
| [`flatbush`](https://github.com/mourner/flatbush) | Static spatial index for neighbour and overlap queries: `circle_pack` (neighbour radii) and `hiddenLineRender` in `tools/projection.ts` (candidate occluders). `flow` uses a plain grid hash instead, because its index changes as lines grow and flatbush can't be updated. |
| [`simplify-js`](https://github.com/mourner/simplify-js) | Remove redundant points from dense lines (noise, contours) before export. |
| [`gl-matrix`](https://github.com/toji/gl-matrix) | 3D camera and projection in `tools/projection.ts`, with hidden lines via `subtract()`. |

What was left out, and why:
- `seedrandom`, `alea`: no release since 2019 and 2021, so `tools/random.ts` covers seeding in about 30 lines instead.
- `polygon-clipping` / `polyclip-ts`: they only do booleans, while `clipper2-ts` also offsets.
- `canvas-sketch-util`: no release since 2019, and it overlaps with the packages above.
- `hersheytext` (single-stroke fonts): no release since 2020, and it depends on a Node-only `cheerio` 0.22. If text is needed, load the Hershey SVG fonts directly.
- `clipper2-ts` is pinned to `2.0.1` because its npm `latest` tag points at a prerelease.

## Sound

Sketches get audio through `draw(values, ctx)`: `ctx.audio` is an `AudioFrame` while
sound is running and `null` otherwise, so every sketch keeps a static fallback and stays a
pure function of its inputs. No package is needed; `tools/audio.ts` uses the Web Audio API.

- Start it from the toolbar: **Mic** (asks for permission; not played back, to avoid
  feedback), **Audio file** (picks a file, loops it and plays it through the speakers),
  **Stop** (releases the mic and returns to the Theatre.js-only path). A refused
  permission shows in the status text.
- While audio runs, `App.tsx` redraws on every animation frame with the latest Theatre
  values; when stopped, it redraws only when a value changes.
- `AudioFrame` fields: `time` (s), `level`, `bass`, `mid`, `treble` (0-1, smoothed),
  `spectrum` (64 log-spaced bands, 0-1), `waveform` (-1..1), `history` (past spectra,
  newest first, up to 64 rows) and `onsets` (times in s of recent bass hits, newest last,
  up to 32).
- `syntheticAudio(t)` makes a deterministic fake frame; `pnpm smoke` uses it.

Live audio can't be replayed exactly, so to plot a frame use **Save SVG** while it's
running. The live path (mic, file, rAF loop) has only been checked by typecheck and build,
not in a browser. Consider [`meyda`](https://github.com/meyda/meyda) only if you need
features like spectral centroid, chroma or loudness; its last release was April 2024.
