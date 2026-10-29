# PLAN: Twelve new Theatre.js plotter artworks with audio input

Plan: 2026-10-29-twelve-artworks
Goal: Add 12 new pen-plotter sketches (each with its own README article) to sketches/theatre, built on shared tools for noise, clipping, Voronoi, 3D projection and Web Audio input.
Backlog: -
Out of scope: vsketch/Python side; svg2gcode changes; new npm dependencies; changes to hex_grid beyond what the new draw signature needs.
Stack: monorepo; active work in sketches/theatre: TypeScript 5.9, React 19, Vite 7, Theatre.js 0.7.2, pnpm
Verify command: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build
Constraints: no new npm dependencies without asking; sketches follow sketches/theatre/README.md (draw() deterministic via tools/random.ts, output Pt[][] in mm); shared helpers go in src/tools/
Commit per phase: yes

<!--
Header lines. Plan, Goal, Backlog and Out of scope belong to ONE plan: the
phase-planner sets them, /close-plan archives them and resets them to "none"/"-".
Stack, Verify command, Constraints and Commit per phase belong to the project
and survive every close-out.

Plan id: YYYY-MM-DD-<slug>. Phase commits are "<slug>/NN: <title>", review
fixes "<slug>/NN: fix review", decisions in STATE.md are tagged (<slug>/NN).

Status values: pending | in-progress | done | blocked
The Review line is filled in by run-plan: PASS, or FAIL -> fixed -> PASS.
Only the run-plan orchestrator changes status tags.
-->

<!--
Inventory (planner, 2026-10-29):
- Sketch type: src/tools/sketch.ts, draw(values) -> Drawing {width,height,lines: Pt[][]}; Pt = [number, number].
- App.tsx redraws only from obj.onValuesChange (rAF-debounced); stats {lines, ms}.
- tools: geometry.ts (rad, bbox, convexHull, occluder, subtract(seg, occluders)), hatching.ts (hatch/crossHatch convex only, spacingForTone), paper.ts page(size, landscape, margin) -> {width,height,area{x,y,width,height}}, random.ts rng(seed).
- Reference sketch: src/art/hex_grid/index.ts (props: page compound {size, landscape, margin}; seedless).
- tsconfig.app includes only "src" (DOM lib, no node types); tsconfig.node includes only vite.config.ts.
- No test runner, no node_modules/.bin/esbuild guaranteed (pnpm, not hoisted). Vite SSR build is the no-new-deps way to run TS in node.

Cross-phase conventions (every sketch phase follows these):
- Folder: src/art/<id>/index.ts + src/art/<id>/README.md; registered in SKETCHES (src/sketches.ts).
- Props: start with the same `page` compound as hex_grid, then `seed: types.number(1, {range:[0,9999], nudgeMultiplier:1})` (round it), then sketch-specific compounds.
- Defaults must draw a full, attractive page with median draw time <= 50 ms in `pnpm smoke`.
- README article (400-900 words, `wc -w`), with exactly these H2 headings so they can be grepped:
  `## How it works`, `## Parameters`, `## Plotting notes`, `## Variations`
  plus an H1 title and an intro paragraph before the first H2. "## Parameters" is a markdown table
  (prop | effect | good range | keyframe?). Optional inline SVG/ASCII diagram; no external images;
  a placeholder line like `<!-- photo: plotted result goes here -->` is fine.
  Name the libraries and src/tools helpers used and why.
-->

## Phase 01 — Smoke harness, draw context and shared 2D tools   [status: done]
Deliverable: (a) `DrawContext { audio: AudioFrame | null }` and `Sketch.draw(values, ctx: DrawContext)` in tools/sketch.ts; App.tsx passes `{ audio: null }`; hex_grid still compiles unchanged. (b) tools/audio.ts with only the `AudioFrame` type and a pure `syntheticAudio(t: number): AudioFrame` (deterministic fake levels/spectrum/history/onsets, for the smoke test and fallbacks) — the real engine comes in phase 06. (c) Shared helpers: tools/noise.ts (seeded `noise2(seed)`, `noise3(seed)` via simplex-noise + rng, `fbm`, `sampleGrid(w,h,fn)` returning a Float64Array for d3-contour), tools/clip.ts (Pt[]<->{x,y} adapters, `offset(polys, delta, join)`, `union`, `intersect`, `clipLines(lines, polys)` using clipper2 open-path clipping, `hatchPolygon(polys, spacing, angle)` for non-convex shapes with holes), tools/voronoi.ts (`poissonPoints(area, minDist, maxDist?, densityFn?, rand)` wrapping poisson-disk-sampling, `voronoiCells(points, area)` returning convex Pt[] cells via d3-delaunay), tools/lines.ts (`simplifyLines(lines, tol)` via simplify-js, `contourLines(grid, w, h, thresholds, toPage)` turning d3-contour MultiPolygons into closed Pt[] rings in mm). (d) Permanent smoke test src/smoke.ts + `"smoke"` script.
Files: sketches/theatre/src/tools/sketch.ts, src/tools/audio.ts, src/tools/noise.ts, src/tools/clip.ts, src/tools/voronoi.ts, src/tools/lines.ts, src/smoke.ts, src/App.tsx, package.json
Depends on: none
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` exits 0 and prints one line per sketch (`hex_grid  <N> lines  <ms> ms`) with N > 0.
Notes:
- Smoke script: `"smoke": "vite build --ssr src/smoke.ts --outDir node_modules/.smoke --emptyOutDir && node node_modules/.smoke/smoke.js"` (writes outside dist/, adds no deps). src/smoke.ts lives in src so tsconfig.app typechecks it; it must not use node-only APIs (no `process`): fail by throwing.
- smoke.ts: import SKETCHES; build default values by walking props (raw number/string/boolean shorthand -> itself; compound -> recurse over `.props`; other prop types -> `.default`; check the real shape of Theatre 0.7.2 prop configs in node_modules/@theatre/core typings). For each sketch: draw with `{audio:null}` and with `{audio: syntheticAudio(1.5)}`; throw if lines is empty, any coordinate is non-finite, any point lies outside [0,width]x[0,height] (+0.01 tolerance), or two draws with the same inputs differ (JSON compare). Time 1 warm-up + 3 runs, print the median; throw if a median > 100 ms (the 50 ms target is checked per phase).
- If @theatre/core fails to load under node, try `ssr.noExternal` for it in the CLI (`--ssr` + a small `vite.smoke.config.ts` is acceptable, include it in tsconfig.node); record the outcome in STATE.md.
- AudioFrame contract (later phases rely on it): `{ time: number /*s*/, level, bass, mid, treble: number /*0-1 smoothed*/, spectrum: Float32Array /*64 log-spaced bands 0-1*/, waveform: Float32Array /*-1..1*/, history: Float32Array[] /*past spectra, newest first, <= 64 rows*/, onsets: number[] /*times (s) of recent bass onsets, newest last, <= 32*/ }`. Write it to STATE.md Contracts.
- clipper2-ts 2.0.1: check the actual export names (Clipper.inflatePaths, Clipper.union/intersect, ClipType/FillRule/JoinType/EndType, PathsD vs Paths64) in node_modules before writing clip.ts; prefer the D (double) API with a precision of 3 decimals (mm).
- Old `draw(v)` signatures are assignable to `(v, ctx) => Drawing`, so hex_grid needs no change.

## Phase 02 — Topographic drift and spaced flow field   [status: done]
Deliverable: sketches `topo` (#1) and `flow` (#2) with README articles, registered.
Files: sketches/theatre/src/art/topo/index.ts, src/art/topo/README.md, src/art/flow/index.ts, src/art/flow/README.md, src/sketches.ts
Depends on: 01
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists `topo` and `flow` with N > 0 lines and median <= 50 ms; both READMEs are 400-900 words (`wc -w`) and contain the four required H2 headings (grep).
Notes:
- topo: noise via tools/noise sampled with `sampleGrid` (grid resolution prop, default ~ 1.5-2 mm per cell), z/time prop feeds the 3rd noise dimension for breathing; levels/count prop; `contourLines` + `simplifyLines`; every Nth level (prop) doubled with tools/clip `offset` (small delta, e.g. 0.4 mm). Clip rings to the drawing area.
- flow: Poisson start points (tools/voronoi `poissonPoints`), angle = noise * TAU * turbulence; step integrate both directions; stop at area edge, max length, or when a sample is closer than `separation` to another line's points. Use a uniform grid hash or flatbush for the proximity test; note flatbush must be rebuilt (it is static), so a grid hash is likely faster - decide and record in STATE.md. Skip lines shorter than a min length; simplify.

## Phase 03 — Voronoi stained glass and concentric cells   [status: in-progress]
Deliverable: sketches `stained_glass` (#3) and `concentric` (#4) with README articles, registered.
Files: sketches/theatre/src/art/stained_glass/index.ts, src/art/stained_glass/README.md, src/art/concentric/index.ts, src/art/concentric/README.md, src/sketches.ts, (maybe) src/tools/voronoi.ts, src/tools/clip.ts
Depends on: 01
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists `stained_glass` and `concentric` with N > 0 lines and median <= 50 ms; both READMEs are 400-900 words and contain the four required H2 headings.
Notes:
- stained_glass: variable-density `poissonPoints` (densityFn from noise), `voronoiCells` clipped to the area, inset each cell by `lead/2` with clipper2 `offset` (negative; drop empty results), outline the insets, hatch each inset with the convex `hatch()` (an inset convex cell stays convex), angle and spacing from noise at the cell centroid; optional cross-hatch tone threshold.
- concentric: repeated clipper2 inward offsets of each cell until empty; props spacing and phase (phase in [0,1) shifts the first offset by phase*spacing so it animates seamlessly); cap rings per cell for speed. Watch ms: clipper calls per frame = cells x rings; batch all cells of one ring step into one inflatePaths call if needed.

## Phase 04 — Circle packing growth and Voronoi distance isolines   [status: pending]
Deliverable: sketches `circle_pack` (#9) and `voronoi_isolines` (#10) with README articles, registered.
Files: sketches/theatre/src/art/circle_pack/index.ts, src/art/circle_pack/README.md, src/art/voronoi_isolines/index.ts, src/art/voronoi_isolines/README.md, src/sketches.ts
Depends on: 01
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists `circle_pack` and `voronoi_isolines` with N > 0 lines and median <= 50 ms (both with audio null and synthetic audio); both READMEs are 400-900 words and contain the four required H2 headings.
Notes:
- circle_pack: seeded candidate centres; deterministic growth simulated in discrete steps up to the `growth` prop (0-1 of max steps) so scrubbing is deterministic: each circle grows until touching a neighbour or the area edge (MUST use flatbush: centres are fixed, so build one static index over the centres and query neighbours within the current max radius — the user wants every installed package used, and flow chose a grid hash). Fill per circle: `spiral` (Archimedean, pitch from noise) or `hatch` (lines clipped to the circle - a circle is convex, so polygonise it and use hatch()); fill style prop.
- voronoi_isolines: seeds via poissonPoints; field at each grid node = distance to nearest seed (`Delaunay.find` with the previous result as the start hint, walk the grid row-wise for speed) + noise * amount; contourLines + simplifyLines. When `ctx.audio` is present, nudge seeds by `audio.bass/mid` times a `react` prop along a seeded direction; audio null -> unchanged.

## Phase 05 — 3D projection tool, Delaunay landscape and noise sphere   [status: pending]
Deliverable: tools/projection.ts plus sketches `delaunay_landscape` (#7) and `noise_sphere` (#6) with README articles, registered.
Files: sketches/theatre/src/tools/projection.ts, src/art/delaunay_landscape/index.ts, src/art/delaunay_landscape/README.md, src/art/noise_sphere/index.ts, src/art/noise_sphere/README.md, src/sketches.ts
Depends on: 01
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists `delaunay_landscape` and `noise_sphere` with N > 0 lines and median <= 50 ms; both READMEs are 400-900 words and contain the four required H2 headings.
Notes:
- projection.ts (gl-matrix): `camera({ yaw, pitch, roll, distance, fov, ortho? })` -> view-projection mat4; `project(cam, p3) -> {pt: Pt, depth}`; `fitToArea(pts, area)` to scale/centre projected points into the page; `isFrontFacing(a,b,c)` by 2D winding; `hiddenLineRender(tris, edges)` helper: sort triangles back-to-front... note subtract() expects occluders drawn in front, so process front-to-back: emit a triangle's visible edges with subtract() against occluders of already-processed (nearer) triangles, then push occluder(triangle). Triangles are convex, so occluder() works directly.
- Occluder count grows with mesh size; subtract cost is O(segments x occluders). Keep default meshes modest (e.g. sphere 24x16, ~600 Poisson points) and cull occluders by bbox if needed (consider flatbush over occluder bboxes - if used by both sketches, put it in projection.ts).
- delaunay_landscape: Poisson points on a plane, height = fbm noise * amp (time prop for animation), d3-delaunay triangles, hatch visible triangles with hatch() spacing from light angle (Lambert vs a light direction prop) via spacingForTone.
- noise_sphere: UV sphere or torus (shape prop), radial displacement by noise3 (time prop), rotation props (keyframable) applied before the camera; cull back faces; shared edges drawn once.

## Phase 06 — Audio engine, toolbar and pulse rings   [status: pending]
Deliverable: working Web Audio input (mic or file) feeding `ctx.audio` every frame, and sketch `pulse_rings` (#8) with README article, registered.
Files: sketches/theatre/src/tools/audio.ts, src/App.tsx, src/index.css (or wherever toolbar styles live), src/art/pulse_rings/index.ts, src/art/pulse_rings/README.md, src/sketches.ts
Depends on: 01
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists `pulse_rings` with N > 0 lines and median <= 50 ms for both audio null and synthetic audio; tools/audio.ts exports `startMic()`, `startFile(file: File)`, `stop()` and `readFrame(): AudioFrame | null` (grep); App.tsx contains a toolbar control for Mic / audio file / Stop and a requestAnimationFrame loop that runs only while audio is active (code check); pulse_rings README is 400-900 words with the four required H2 headings.
Notes:
- audio.ts: one AudioContext; AnalyserNode (fftSize 2048); file via <input type="file"> -> decodeAudioData or MediaElementSource and also routed to destination so it is audible (mic is NOT routed to destination - feedback); 64 log-spaced bands; bass/mid/treble ranges (e.g. 20-250, 250-2000, 2000-12000 Hz); exponential smoothing (attack/release); history ring buffer updated in readFrame() once per tick (App calls it once per rAF, then passes the same frame to draw - draw stays pure); bass onset = bass flux above a moving average + threshold with a refractory time. Handle permission denial with the existing status span. Stop disconnects nodes and releases the mic tracks.
- App.tsx: while audio runs, the rAF loop calls readFrame() and redraws with the latest Theatre values (keep them in a ref updated by onValuesChange); when stopped, fall back to the onValuesChange path with `{audio:null}`. Save SVG uses the current drawing as before.
- pulse_rings: centres from poissonPoints (seeded); with audio, each onset in `audio.onsets` spawns a ring at a seeded centre (index by onset count hash) with radius (audio.time - onset)*speed, dropped after maxRadius; without audio, a `time` prop drives rings spawned at seeded fixed intervals so it still animates. Union overlapping rings (polygonised circles as closed outlines... union the ring bands as thin annuli, or union discs and take outlines - decide and record) with tools/clip `union`, then one `offset` for the double line. Clip to area.

## Phase 07 — Extruded noise islands and sound terrain   [status: pending]
Deliverable: sketches `noise_islands` (#12) and `sound_terrain` (#5) with README articles, registered.
Files: sketches/theatre/src/art/noise_islands/index.ts, src/art/noise_islands/README.md, src/art/sound_terrain/index.ts, src/art/sound_terrain/README.md, src/sketches.ts, (maybe) src/tools/projection.ts
Depends on: 05, 06
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists `noise_islands` and `sound_terrain` with N > 0 lines and median <= 50 ms for both audio null and synthetic audio; both READMEs are 400-900 words and contain the four required H2 headings.
Notes:
- noise_islands: noise grid -> contourLines at K levels -> clean each level's polygons with clipper2 offset(-e) then offset(+e) (removes slivers and tiny islands) -> each level extruded as a terrace at height k*step; project with projection.ts. Hidden lines: terraces are non-convex, so either triangulate each terrace's top and walls into convex pieces for occluder(), or draw levels top-down and clip lower-level lines against the union of projected higher-level outlines with tools/clip (clipLines with the outline as a "difference" region). Pick one, record in STATE.md, watch ms.
- sound_terrain: rows = `audio.history` (newest at front) or, when audio is null, seeded noise spectra scrolled by a `time` prop; each row is a polyline across the spectrum bands with height = value * amp, projected with projection.ts perspective. Occlusion: classic ridge-line approach - draw front-to-back keeping a per-x "horizon" (max screen height so far) and cut each row where it goes below it; it is O(rows x points) and faster than subtract(). simplifyLines at the end.

## Phase 08 — Spectrum Voronoi and workspace README   [status: pending]
Deliverable: sketch `spectrum_voronoi` (#11) with README article, registered; sketches/theatre/README.md updated: tools tree (noise, clip, voronoi, lines, projection, audio, smoke), art tree, a "Sketches" list linking every one of the 12 src/art/<id>/README.md articles, the `pnpm smoke` command, the draw(values, ctx) signature in "New sketch", and the Sound section rewritten as implemented (how to start mic/file, AudioFrame fields, onsets/history, saving frames while live).
Files: sketches/theatre/src/art/spectrum_voronoi/index.ts, src/art/spectrum_voronoi/README.md, src/sketches.ts, sketches/theatre/README.md
Depends on: 06, 07
Done when: pnpm -C sketches/theatre typecheck && pnpm -C sketches/theatre build passes, and `pnpm -C sketches/theatre smoke` lists all 13 sketches with N > 0 lines and medians <= 50 ms for the 12 new ones; spectrum_voronoi README is 400-900 words with the four required H2 headings; `grep -c 'src/art/.*/README.md' sketches/theatre/README.md` >= 12 and each linked file exists; the README no longer says the audio pieces "aren't built yet".
Notes:
- spectrum_voronoi: page split into vertical (or radial, prop) regions, one per band group; density fn for poissonPoints = base + gain * band level of the region (audio.spectrum, or seeded noise spectrum driven by a `time` prop when audio is null); voronoiCells; hatch each cell with spacingForTone(level) so louder regions are denser. Poisson sampling every frame is the cost - cap point count and check ms.
