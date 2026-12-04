# Noise islands

A field of smooth noise is cut into terraces, and each terrace is lifted into the air like a layer of a cardboard model. Seen from above and to the side you get a stepped archipelago: shorelines stacked on shorelines, with fine vertical strokes on every wall that faces you. Hidden lines are removed, so a lower terrace disappears behind the higher ones in front of it, exactly as it would on a real maquette. The page reads as a drawn isometric-style relief map.

<!-- photo: plotted result goes here -->

## How it works

First a square grid of noise values is sampled with `sampleGrid` from `src/tools/noise.ts`. The value is three octaves of `noise3` (simplex-noise, seeded through `src/tools/random.ts`); the third dimension is the `time` prop, so the islands breathe and merge when you animate it.

For each of K thresholds, `contourLines` from `src/tools/lines.ts` (d3-contour underneath) returns the closed shoreline rings of that level. Raw contours contain slivers and one-cell islands that look bad when extruded, so every level is simplified and then shrunk by `clean` and grown back by the same amount with `offset` from `src/tools/clip.ts` (clipper2). Anything thinner than twice `clean` vanishes in the shrink and does not come back.

Terrace k is then a column: its cleaned polygons at height `(k+1) * step` form the top, and the same polygons at `k * step` form the foot. The rings are projected with `camera` and `project` from `src/tools/projection.ts` (gl-matrix) and framed with `fitToArea`, using the corners of a fixed box as reference so that rotating or animating does not rescale the picture.

Hidden lines are done with polygons, not triangles. The terraces are not convex, so the triangle machinery of `hiddenLineRender` does not fit. Instead levels are processed from the highest to the lowest. Each level draws its top outline, plus for every wall edge that faces the eye, the base line and a vertical stroke every `wallSpacing` units. Those lines are cut with `clipLinesOutside` against a mask: the union of the projected silhouettes of all higher columns (the top polygons plus the quads of their visible walls). After the level is drawn its own silhouette is added to the mask with `union`. A wall faces the eye when the edge's outward normal, taken from the ring winding, points toward the camera position recovered from the view matrix.

```
   top   ____
        /    \___     wall strokes |||| on faces toward you
  step |||||||||||
 foot  \_________/    lower terraces hide behind higher ones
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper and drawing area | A4, 10-25 mm | no |
| seed | different island layout | 0-9999 | no |
| terrain.frequency | number of landmasses | 1-3 | yes |
| terrain.time | morphs the noise field | 0-100 | yes |
| terrain.resolution | grid cells per side, smoothness of shores | 40-80 | no |
| terrain.clean | sliver and tiny-island removal radius | 1-4 | no |
| terraces.levels | number of terraces | 4-9 | no |
| terraces.step | height of one terrace | 5-15 | yes |
| terraces.base / top | noise values of lowest and highest shoreline | -0.5 to 0.7 | yes |
| terraces.wallSpacing | distance between vertical strokes | 2-5 | no |
| view.yaw / pitch / distance / fov | camera | pitch 30-60 | yes |
| react | with live audio, bass raises the step height | 0-1 | yes |

## Plotting notes

The vertical wall strokes are the main pen time: lower `terraces.wallSpacing` below about 2 and the drawing turns into a dark block, raise it for a lighter, faster plot. A 0.3-0.5 mm fineliner works well. The strokes are short, separate paths, so a plotter with a slow pen lift will be dominated by lifts; let the optimiser in your workflow sort the paths. Edges that lie exactly on the border of the noise square become the outline of the slab, which is intended. Because lines are cut by a clipper mask there is a hairline tolerance at the cuts, so a wall base can stop a fraction of a millimetre short of a higher wall.

## Variations

Raise `levels` and lower `step` for a smooth hill; use a high `frequency` with `clean` near 0 for scattered rock stacks. Keyframe `time` and `yaw` together for a slow fly-around. Set `base` high so only peaks appear as lonely towers. A natural extension is hatching the top faces with `hatchPolygon` from `src/tools/clip.ts`, using a different angle per level, or inverting the heights to carve a quarry instead of building islands.
