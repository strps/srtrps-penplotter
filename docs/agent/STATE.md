# STATE: srtrps-penplotter        (working memory of the active plan, rewritten each phase, max 40 lines)
Plan: 2026-10-29-twelve-artworks
Last phase: 05
ADRs: docs/adr/README.md (long-lived decisions; read the index, open an ADR only when your phase touches it)

## Decisions (this plan)
- Smoke runs via `vite build -c vite.smoke.config.ts --ssr` with `ssr.noExternal` for @theatre/core+studio: plain node import fails (CJS named export `types`); noExternal fixes it (twelve-artworks/01)
- contourLines subtracts d3-contour's 0.5 pixel-centre offset, so toPage gets grid indices: sample (i,j) sits at exactly (i,j) (twelve-artworks/01)
- clipLines/hatchPolygon use even-odd fill so polygon holes cut lines out; union/intersect/offset use non-zero (twelve-artworks/01)
- smoke checks each sketch with audio null and syntheticAudio(1.5), bounds, finiteness, determinism; hard limit 100 ms median, prints `id  N lines  ms` (twelve-artworks/01)
- topo clips rings with a local Liang-Barsky clipToArea, not tools/clip.clipLines: clipper open-path clipping of ~300 rings cost ~100 ms (twelve-artworks/02)
- flow proximity test uses a uniform grid hash (cell = separation, 3x3 query) rather than flatbush (static, would need rebuilds) (twelve-artworks/02)
- Voronoi cells are batched into ONE clipper offset call per step (all cells at once), not one per cell; cells are first oriented consistently (reverse if signed area < 0) so negative deltas shrink all of them (twelve-artworks/03)
- concentric ring k sits at depth (k+phase)*spacing; ring loop ends when all polygons are empty or maxRings; miter joins (twelve-artworks/03)
- circle_pack: 80 fixed growth steps, `growth` prop = fraction of steps run (deterministic scrubbing); one static flatbush over fixed centres, box query radius r+maxR+gap (twelve-artworks/04)
- voronoi_isolines: grid walked row-wise with Delaunay.find(x,y,lastIndex); audio nudges seeds along two seeded directions by bass/mid*react, null audio = unchanged (twelve-artworks/04)
- Hidden lines: faces sorted front-to-back, each edge/hatch seg cut by subtract() vs nearer faces only, candidates from ONE static flatbush over all face bboxes (filter rank < current); shared edge owned by nearer face (twelve-artworks/05)
- Sketch framing uses fitToArea with a rotation-independent reference (bounds box corners / 6 extent points), not the actual points, so animation does not rescale (twelve-artworks/05)

## Contracts (between this plan's phases)
- DrawContext {audio: AudioFrame|null}; Sketch.draw(values, ctx): src/tools/sketch.ts
- AudioFrame {time s, level,bass,mid,treble 0-1, spectrum Float32Array(64 log bands), waveform Float32Array -1..1, history Float32Array[] newest first <=64, onsets number[] s newest last <=32}; syntheticAudio(t) (history is 32 rows): src/tools/audio.ts
- noise2(seed)/noise3(seed) -> [-1,1], fbm(n,x,y,oct,lac,gain), sampleGrid(w,h,fn) row-major Float64Array: src/tools/noise.ts
- offset(polys,delta,'round'|'miter'|'square'), union, intersect, clipLines(lines,polys), hatchPolygon(polys,spacing,angleDeg), toPath/fromPath(s): src/tools/clip.ts
- poissonPoints(area,minDist,maxDist,densityFn|undefined,rand) (densityFn 0..1, 1=densest; maxDist defaults to minDist), voronoiCells(points,area) (cell i = point i, [] if none): src/tools/voronoi.ts
- simplifyLines(lines,tol), contourLines(grid,w,h,thresholds,toPage): src/tools/lines.ts
- camera({yaw,pitch,roll,distance,fov,ortho?}) -> {view,viewProj} (y-up world, +x right); project(cam,[x,y,z]) -> {pt (y down, unscaled), depth}; fitToArea(pts,area,ref?,fill?); isFrontFacing(a,b,c) (true for CCW-from-outside after project); hiddenLineRender(pagePts, faces[[i,j,k]], depthPerFace, {edge?(a,b), fill?(face)->Seg[]}) -> Pt[][]: src/tools/projection.ts. Phase 07 islands: reuse camera/project/fitToArea; for terraces triangulate or use own clip
- Smoke: `pnpm -C sketches/theatre smoke`; new sketches only need registering in src/sketches.ts; src/smoke.ts derives defaults from props
- Sketch pattern to copy: src/art/stained_glass/index.ts (voronoi_isolines shows ctx: DrawContext use; noise_sphere/delaunay_landscape show 3D) (page + seed + compounds; README has 4 H2s, 400-900 words)

## Open issues
- clipper2 clipLines is slow for many rings (~0.3 ms/ring); batch or use a cheap rect clip where the clip region is a rectangle
- smoke timings are noisy (topo median 25-36 ms); keep new sketches well under 50 ms (delaunay_landscape ~9 ms, noise_sphere ~5 ms, stained_glass ~8 ms, concentric ~18 ms, circle_pack ~6 ms, voronoi_isolines ~20-28 ms)

## Blocked
- none

## Changes this phase (only when phases are not committed)

## Suggested for CLAUDE.md
- `pnpm -C sketches/theatre smoke` draws every registered sketch headlessly (determinism, bounds, timing)
