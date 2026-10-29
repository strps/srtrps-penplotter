# Topographic drift

A map of a landscape that does not exist. Dozens of nested contour lines wander across the page like the elevation lines on a hiking map, and every fifth line is drawn twice, a hair apart, the way cartographers mark index contours. Keyframe a single number and the whole terrain slowly breathes, hills swelling into ridges and islands splitting in two.

<!-- photo: plotted result goes here -->

## How it works

The sketch builds a scalar field and then asks "where is the field exactly equal to this value?" for a set of values. Each answer is a family of closed curves, and together they read as terrain.

1. **Field.** `tools/noise` provides seeded 3D simplex noise (`noise3`, built on the `simplex-noise` library and the seeded `rng`). The x and y axes are page millimetres divided by the `scale` prop. The third axis is the `z` prop. Because simplex noise is smooth in all three dimensions, changing `z` morphs the contours continuously, which is what makes keyframed animation look like breathing instead of flicker. A few octaves are summed for detail.
2. **Sampling.** `sampleGrid`-style row-major arrays are filled on a lattice with `resolution` millimetres per cell. The grid extends two cells beyond the drawing area so contours cross the margin rather than hugging it.
3. **Levels.** The sketch finds the minimum and maximum of the field actually produced and spreads `levels` thresholds evenly between them. Noise rarely reaches the theoretical range, so this keeps every page filled whatever the seed or octave count.
4. **Contours.** `tools/lines.contourLines` wraps `d3-contour` (marching squares with linear interpolation) and returns closed rings already converted to millimetres.
5. **Index lines.** Every `every`-th level is doubled: `tools/clip.offset` (the `clipper2-ts` polygon offsetter) produces a parallel ring `gap` millimetres away. Doubling happens before clipping so the pair stays parallel.
6. **Trim and tidy.** A small rectangle clipper cuts the rings to the drawing area, then `tools/lines.simplifyLines` (`simplify-js`) removes needless vertices. Clipper2 would also work for the trim, but with a few hundred rings a hand-written Liang-Barsky pass is several times faster, which matters because `draw` runs on every Theatre value change.

```
  grid sample      level k          doubled index line
  . . . . .       ,-----.           ,-----.
  . 3 5 4 .  ->  /  ,-.  \    ->   /,---.\
  . 4 7 5 .      \  `-'  /          \`---'/
  . . . . .       `-----'            `-----'
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and unprinted border | A4, margin 10-25 mm | no |
| seed | picks a different landscape | any integer | no, it jumps |
| terrain.scale | size of hills in mm | 40-150 | yes, slowly zooms |
| terrain.octaves | layers of detail | 1-4 | no |
| terrain.gain | strength of the fine layers | 0.3-0.6 | yes |
| terrain.z | position along the time axis of the noise | any, moves 0.05-0.2 per second | yes, this is the animation |
| lines.levels | number of contour lines | 12-50 | yes, but lines pop in |
| lines.resolution | grid cell size in mm | 1.5-3 | no, affects speed and smoothness |
| lines.simplify | vertex tolerance in mm | 0.03-0.2 | no |
| lines.every | every Nth level doubled, 0 disables | 4-8 | no |
| lines.gap | spacing of the doubled stroke | 0.3-0.8 | yes |

## Plotting notes

- Contours are closed loops cut at the border, so pen lifts are frequent but lines are long. Sort the paths in your plotter software (vpype `linesort`) to shorten travel.
- A gap below about 0.3 mm will merge into one thick line with a 0.3 mm fineliner. With a 0.7 mm pen use 0.8 or more.
- Fine resolution makes smooth curves but also thousands of tiny segments. The default of 2.5 mm with 0.08 mm simplification yields a clean G-code.
- Levels above 60 become dense enough that neighbouring lines touch in steep areas; widen `scale` or reduce `levels`.
- A brown or sepia pen on cream paper looks like a survey map. Plot the doubled lines in a second colour by splitting the SVG on stroke length if you like.

## Variations

- Set `every` to 0 and push `levels` to 60 for a quiet, engraved look.
- Use `octaves` 1 with a large `scale` for gentle dunes; 4 with `gain` 0.6 for rocky badlands.
- Keyframe `z` from 0 to 20 over ten seconds and record the viewport for a living map.
- Combine with a second pass at another seed in a different pen colour to get overlapping tectonic plates.
- Colour by level: split rings by index and send alternating bands to different pens.
