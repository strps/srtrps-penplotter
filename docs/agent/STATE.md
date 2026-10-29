# STATE: srtrps-penplotter        (working memory of the active plan, rewritten each phase, max 40 lines)
Plan: 2026-10-29-twelve-artworks
Last phase: 07
ADRs: docs/adr/README.md (long-lived decisions; read the index, open an ADR only when your phase touches it)

## Decisions (this plan)
- Smoke runs via vite.smoke.config.ts --ssr with ssr.noExternal for @theatre/core+studio (plain node import fails on CJS `types`) (twelve-artworks/01)
- clipLines/hatchPolygon use even-odd fill so polygon holes cut lines out; union/intersect/offset use non-zero (twelve-artworks/01)
- topo clips rings with a local Liang-Barsky clipToArea, not tools/clip.clipLines: clipper open-path clipping of ~300 rings cost ~100 ms (twelve-artworks/02)
- flow proximity test uses a uniform grid hash (cell = separation, 3x3 query) rather than flatbush (static, would need rebuilds) (twelve-artworks/02)
- Voronoi cells are batched into ONE clipper offset call per step (all cells at once), not one per cell; cells are first oriented consistently (reverse if signed area < 0) so negative deltas shrink all of them (twelve-artworks/03)
- circle_pack: 80 fixed growth steps, `growth` prop = fraction of steps run (deterministic scrubbing); one static flatbush over fixed centres, box query radius r+maxR+gap (twelve-artworks/04)
- voronoi_isolines: grid walked row-wise with Delaunay.find(x,y,lastIndex); audio nudges seeds along two seeded directions by bass/mid*react, null audio = unchanged (twelve-artworks/04)
- Hidden lines: faces sorted front-to-back, each edge/hatch seg cut by subtract() vs nearer faces only, candidates from ONE static flatbush over all face bboxes (filter rank < current); shared edge owned by nearer face (twelve-artworks/05)
- Sketch framing uses fitToArea with a rotation-independent reference (bounds box corners / 6 extent points), not the actual points, so animation does not rescale (twelve-artworks/05)
- Audio engine: one AudioContext per start, getFloatFrequencyData mapped -100..-30 dB to 0-1, 64 log bands 30-16k Hz, attack 0.6/release 0.12 per readFrame; onset = bass flux > 2*avg+0.04, 0.2 s refractory; file is looped and audible, mic is not routed out; frame.history excludes the current row (twelve-artworks/06)
- App: while audio runs a rAF loop calls readFrame() and draws with valuesRef (latest Theatre values); onValuesChange path skipped; stop re-subscribes and redraws with audio null (twelve-artworks/06)
- pulse_rings: union of thin annuli (opposite-wound inner ring) instead of discs, outline of band = double line, no extra offset; closed outlines cut with clipLines to the rect; onset time hashed to pick centre (twelve-artworks/06)
- noise_islands: terraces are non-convex, so no triangulation: levels drawn top-down, each level's lines cut by clipLinesOutside against the union of projected higher columns (top + camera-facing wall quads); facing = ring winding + eye pos from view matrix; clean = simplify then miter offset(-e)/(+e) (round joins cost 26 ms vs 9) (twelve-artworks/07)
- sound_terrain: ridge-line horizon (480 x-buckets, rows front to back, row = [spectrum, ...history]); audio null -> seeded noise2 fake spectra scrolled by time*speed (twelve-artworks/07)

## Contracts (between this plan's phases)
- DrawContext {audio: AudioFrame|null}; Sketch.draw(values, ctx): src/tools/sketch.ts
- AudioFrame {time s, level,bass,mid,treble 0-1, spectrum Float32Array(64 log bands), waveform Float32Array -1..1, history Float32Array[] newest first <=64, onsets number[] s newest last <=32}; syntheticAudio(t) (history is 32 rows); live: startMic(), startFile(file), stop(), isActive(), readFrame() (call once per rAF): src/tools/audio.ts
- noise2(seed)/noise3(seed) -> [-1,1], fbm(n,x,y,oct,lac,gain), sampleGrid(w,h,fn) row-major Float64Array: src/tools/noise.ts
- offset(polys,delta,'round'|'miter'|'square'), union, intersect, clipLines(lines,polys), hatchPolygon(polys,spacing,angleDeg), toPath/fromPath(s): src/tools/clip.ts
- poissonPoints(area,minDist,maxDist,densityFn|undefined,rand) (densityFn 0..1, 1=densest; maxDist defaults to minDist), voronoiCells(points,area) (cell i = point i, [] if none): src/tools/voronoi.ts
- simplifyLines(lines,tol), contourLines(grid,w,h,thresholds,toPage): src/tools/lines.ts
- camera({yaw,pitch,roll,distance,fov,ortho?}) -> {view,viewProj} (y-up world, +x right); project(cam,[x,y,z]) -> {pt (y down, unscaled), depth}; fitToArea(pts,area,ref?,fill?); isFrontFacing(a,b,c) (true for CCW-from-outside after project); hiddenLineRender(pagePts, faces[[i,j,k]], depthPerFace, {edge?(a,b), fill?(face)->Seg[]}) -> Pt[][]: src/tools/projection.ts. clipLinesOutside(lines,polys) (difference, non-zero) added to src/tools/clip.ts; islands/terrain frame via fitToArea([[0,0],[1,0]],area,ref) to recover scale+offset
- Sketch pattern to copy: src/art/stained_glass/index.ts (page + seed + compounds; pulse_rings/voronoi_isolines show ctx.audio use; noise_sphere/delaunay_landscape show 3D; README: 4 H2s, 400-900 words)

## Open issues
- clipper2 clipLines ~0.3 ms/ring: batch, or cheap rect clip for rectangles
- smoke timings are noisy (topo median 25-36 ms); keep new sketches well under 50 ms (delaunay_landscape ~9 ms, noise_sphere ~5 ms, noise_islands ~21-24 ms, sound_terrain ~2-4 ms, stained_glass ~8 ms, concentric ~18 ms, circle_pack ~6 ms, voronoi_isolines ~20-28 ms, pulse_rings ~5 ms)
- Live audio (mic/file, toolbar, rAF loop) is untested in a browser: needs manual check

## Blocked
- none

## Changes this phase (only when phases are not committed)
## Suggested for CLAUDE.md
- `pnpm -C sketches/theatre smoke` draws every registered sketch headlessly (determinism, bounds, timing)
