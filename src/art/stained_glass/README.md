# Voronoi stained glass

A cathedral window is a mosaic of small panes held together by lead. This sketch imitates that on paper: the page is divided into irregular panes, each pane is outlined with a double-width gap for the lead, and each is filled with its own hatching. Some panes are dense and dark, some are light, a few are left empty like clear glass. Panes are small in some regions of the page and large in others, which gives the composition a focal point instead of an even texture.

<!-- photo: plotted result goes here -->

## How it works

1. **Variable-density sites.** `tools/voronoi.poissonPoints`, a wrapper over `poisson-disk-sampling`, scatters blue-noise points. It accepts a density function: here `tools/noise.noise2` (seeded simplex noise) is remapped to 0..1 and passed in, so the distance between neighbours slides between `cells.minDist` and `cells.maxDist` across the page. The random source is `tools/random.rng`, keyed by the seed, so the layout never changes between draws.
2. **Panes.** `tools/voronoi.voronoiCells` builds a Delaunay triangulation with `d3-delaunay` and returns the Voronoi cell of every site as a convex polygon clipped to the drawing area.
3. **Lead lines.** All cells are shrunk in a single call to `tools/clip.offset` with a negative delta of half the `cells.lead` width. This relies on `clipper2-ts`. Because each cell is shrunk by half the lead, neighbouring panes end up a full lead width apart, which leaves a physical gap that the pen never touches. Batching every cell into one call is much faster than calling clipper once per cell. Cells too small to survive the shrink simply disappear.
4. **Outline and fill.** Every surviving pane is outlined. A shrunk convex polygon is still convex, so the cheap `tools/hatching.hatch` scan-line fill is enough; no general polygon clipping is needed.
5. **Per-pane character.** Noise sampled at the pane's centroid gives a tone value and a hatch angle, so neighbouring panes have related but not identical looks. Tone controls spacing (darker means denser). Above `glass.crossAbove` a pane gets `crossHatch`, so the darkest glass has a woven pattern. A seeded random draw leaves a fraction of panes empty.
6. **Cleanup.** `tools/lines.simplifyLines` removes redundant vertices.

```
   +-----+--------+
   | /// |  \\\   |   each pane: outline + hatch,
   | /// |  \\\   |   separated from its neighbour
   +-----+--------+   by the lead gap
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and border | A4, margin 10-25 mm | no |
| seed | different layout and colours of tone | any integer | no |
| cells.minDist | pane spacing in dense regions (mm) | 6-14 | no, re-lays out |
| cells.maxDist | pane spacing in sparse regions (mm) | 18-40 | no, re-lays out |
| cells.scale | size of the dense and sparse regions (mm) | 80-200 | no |
| cells.lead | width of the unplotted lead gap (mm) | 0.8-3 | yes |
| glass.spacing | base hatch spacing (mm) | 1-3 | yes |
| glass.angleNoise | how much hatch angle varies (degrees) | 90-360 | yes |
| glass.crossAbove | tone threshold for cross-hatching | 0.5-0.9 | yes |
| glass.empty | share of panes left blank | 0-0.3 | no |

Changing the cell props moves every site, so avoid keyframing them unless you want the window to reshuffle. The glass props and the lead width only alter the fill, so they animate smoothly.

## Plotting notes

- A fine pen (0.3-0.5 mm) suits the default hatch spacing; with a broader pen raise `glass.spacing` and `cells.lead`, otherwise lines of adjacent panes fuse.
- A lead gap smaller than the pen width makes outlines of neighbouring panes touch, which looks like a single thick line. That can be a nice effect if intended.
- Each hatch line is its own stroke, so there are many short strokes. Sort paths in your plotter software (for example with `vpype linesort`) to cut pen-up travel considerably.
- Use a different pen colour for the outlines by splitting layers in post if your workflow allows it.
- Dark panes with cross-hatching soak up ink; use a paper heavy enough to handle it.

## Variations

- Replace the noise density with a radial function to concentrate small panes at a rosette in the middle.
- Fill panes in two pen colours by assigning them according to tone.
- Skip the hatch and draw `tools/clip.offset` rings inside each pane for a more ornamental look (see the `concentric` sketch).
- Feed the density function with audio bands so small panes follow the music (see `spectrum_voronoi`).
- Use `cells.lead` of zero for a plain Voronoi tessellation with shared edges.
