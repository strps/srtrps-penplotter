# Circle packing growth

Drop a few hundred seeds on a sheet of paper, let each one inflate like a soap bubble, and freeze every bubble the moment it touches a neighbour or the margin. What remains is a tight, organic mosaic of circles of every size, from big calm discs to tiny gaps-fillers. Each circle is then filled with either a spiral, as if a pen had wound itself inwards, or a hatch of parallel lines. The result reads like cells under a microscope or a bowl of river pebbles, and it is plotter friendly because every circle is one or two continuous strokes.

<!-- photo: plotted result goes here -->

## How it works

1. **Candidate centres.** `tools/random.rng`, keyed by the seed, places `pack.count` points uniformly in the drawing area. Nothing random is ever drawn from `Math.random`, so the same seed always gives the same page.
2. **A static spatial index.** Centres never move, so the sketch builds one `flatbush` index over them. Flatbush is a packed R-tree: building it is cheap and querying it is very fast, but it cannot be modified afterwards, which suits this problem perfectly because only the radii change during growth.
3. **Discrete growth.** Growth is simulated in 80 fixed steps. In each step every still-active circle tries to grow by `maxRadius / 80`. It asks flatbush for all centres inside a box as large as its own radius plus the current largest radius plus the gap, which is the farthest anything could possibly touch it. For each neighbour found it limits its radius to the centre distance minus the neighbour radius minus `pack.gap`. It is also limited by the distance to the nearest page margin. If the limit is smaller than the intended growth, the circle becomes inactive and stays that size forever.
4. **Scrubbing is exact.** Because the simulation is discrete and has no randomness, the `pack.growth` prop simply decides how many of the 80 steps to run. Keyframe it from 0 to 1 in Theatre.js and the circles swell in a perfectly repeatable way, and you can scrub backwards without drift.
5. **Fills.** Circles smaller than `pack.minRadius` are dropped. Each remaining circle is polygonised into a ring of 12 to 72 segments, depending on its size. With the `spiral` style the sketch walks an Archimedean spiral outwards with the pitch taken from `tools/noise.noise2`, so neighbouring circles wind at slightly different densities. With `hatch` it calls `tools/hatching.hatch`, which works because a circle is convex. The hatch angle also follows the noise.
6. **Clean-up.** `tools/lines.simplifyLines`, which uses `simplify-js`, removes redundant points. Spirals in particular are sampled finely and shrink a lot.

```
 seeds      step 20        step 80 (frozen)
  .  .       o  o            (O)  (o)
   .  .  ->   o  o   ->    (o) (O) (.)
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and clear border | A4, 10 to 20 mm | no |
| seed | different layout of centres | any integer | no |
| pack.count | number of candidate seeds; more means more small circles | 300 to 1200 | rarely |
| pack.maxRadius | largest radius any circle can reach | 15 to 40 mm | yes |
| pack.gap | clear space between circles | 0.5 to 2 mm | yes |
| pack.growth | how much of the growth simulation has run | 0 to 1 | yes, the main animation |
| pack.minRadius | circles below this size are omitted | 1 to 3 mm | no |
| fill.style | spiral, hatch or outline only | spiral | no |
| fill.spacing | distance between spiral turns or hatch lines | 0.8 to 2 mm | yes |
| fill.noiseScale | size of the noise features that vary the fills | 50 to 150 mm | no |
| fill.variation | how strongly noise changes pitch and angle | 0.3 to 0.8 | yes |

## Plotting notes

- Use a fine pen, 0.3 to 0.5 mm. With `fill.spacing` near 1 mm a 0.5 mm pen leaves visible paper between turns; going below the pen width produces solid black discs and may bleed.
- Every circle outline and every spiral is a separate path, so pen-up travel between circles dominates plotting time. Use an optimiser such as `vpype linesort` before sending the file to the plotter, or accept a slightly longer run.
- Increasing `pack.count` is the biggest cost: runtime grows with the number of candidates times the number of steps. The defaults draw in under ten milliseconds, so the sketch stays smooth in the browser.

## Variations

- Set `fill.style` to `outline` and keep a very small `gap` for a pure packing pattern, a close relative of Apollonian gaskets.
- Raise `pack.maxRadius` and lower `pack.count` for a few giant discs, each carrying a densely wound spiral.
- Keyframe `pack.growth` and `pack.gap` together to make the circles breathe: the packing opens up as the gap widens.
- Combine hatch fills with `fill.variation` near 1 so every circle has a different angle, which resembles a field of crystal grains.
