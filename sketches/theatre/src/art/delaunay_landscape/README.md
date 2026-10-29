# Delaunay landscape

A sheet of paper becomes a low-poly mountain range seen from above and slightly to one side. A scatter of evenly spaced points is lifted by fractal noise, joined into triangles, and drawn as a wireframe in which every ridge properly hides what lies behind it. Each triangle is then hatched according to how directly it faces an imaginary lamp: faces turned towards the light stay white, faces turned away fill with tight parallel lines. The effect is the look of an old computer-graphics terrain, but made entirely of pen strokes.

<!-- photo: plotted result goes here -->

## How it works

1. **Points.** `tools/voronoi.poissonPoints` scatters blue-noise points, seeded through `tools/random.rng`, so the mesh has no clumps and no gaps. A ring of regularly spaced points around the margin keeps the outline a clean rectangle. The interior sampling area is inset a little so no interior point sits right next to a border point, which would create needle-thin triangles.
2. **Heights.** Each point gets a height from several octaves of 3D simplex noise (`tools/noise.noise3`). The third noise coordinate is the `terrain.time` prop, which makes the landscape slowly morph instead of sliding.
3. **Triangles.** `d3-delaunay` triangulates the points in the ground plane. Every triangle is wound the same way, so normals can be computed consistently.
4. **Camera.** `tools/projection.camera` builds a view-projection matrix with `gl-matrix`, and `project` maps every vertex to the screen. `fitToArea` scales the result into the page. It measures the scale from the eight corners of the box the terrain could occupy, not from the actual points, so the framing stays steady while you animate the heights.
5. **Hidden lines.** `hiddenLineRender` sorts the triangles nearest first. Each triangle owns its edges (a shared edge belongs to the nearer triangle) and its hatch lines, and each of those segments is cut by `tools/geometry.subtract` against the screen shapes of all nearer triangles. A triangle is convex, so it works directly as an occluder. To keep this fast, a static `flatbush` index of triangle bounding boxes returns only the candidates that overlap a segment.
6. **Light.** A Lambert term (the dot product of the face normal and the light direction) gives a tone between 0 and 1. `tools/hatching.spacingForTone` converts it into a line spacing and `tools/hatching.hatch` fills the triangle.

```
        /\      lit face: no hatch
       /  \
      /////\    shaded face: dense hatch
     /////  \
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and clear border | A4, 10 to 20 mm | no |
| seed | different point scatter and different mountains | any integer | no |
| terrain.spacing | distance between mesh points; smaller means more triangles | 7 to 12 mm | no |
| terrain.amplitude | height of the relief | 15 to 60 mm | yes |
| terrain.scale | size of the noise features | 100 to 250 mm | yes |
| terrain.octaves | how much fine detail is added | 3 to 5 | no |
| terrain.time | morphs the terrain | 0 to 100 | yes, the main animation |
| view.yaw / pitch | camera orbit | pitch 25 to 50 degrees | yes |
| view.distance / fov | perspective strength; large distance with small fov looks flatter | 400 to 700 / 25 to 45 | yes |
| light.azimuth / elevation | direction of the lamp | any | yes |
| light.hatchAngle | angle of the hatch lines | 20 to 60 degrees | yes |
| light.density | how dark the shaded faces get | 0.6 to 1.2 | yes |
| light.wire | draw triangle edges | on | no |

## Plotting notes

- Use a 0.3 to 0.4 mm pen. The closest hatch spacing is 0.8 mm, so anything thicker than 0.5 mm turns the darkest faces into solid patches.
- The drawing has thousands of short segments. Every hatch line is cut where triangles overlap, so the file is full of tiny paths. Run `vpype linemerge linesort` or a similar optimiser before plotting, otherwise pen-up moves will dominate the time.
- Because shared edges are drawn once, the wireframe does not double-stroke. Turn `light.wire` off for a pure hatched, almost engraved look.
- Hidden-line removal costs a few milliseconds at the defaults. Halving `terrain.spacing` quadruples the triangle count, which still stays interactive.

## Variations

- Set `terrain.amplitude` very high and `view.pitch` low for jagged alpine walls.
- Use a large `terrain.scale` and `terrain.octaves` of 1 for rolling dunes.
- Animate `terrain.time` and `light.azimuth` together so the shadows sweep over a slowly breathing landscape.
- Set `light.density` to 0 for a bare wireframe terrain that can be plotted very quickly.
