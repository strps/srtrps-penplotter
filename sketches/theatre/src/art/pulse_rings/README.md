# Pulse rings

Rings spread outward from a scattering of centres, like drops landing on still water, and wherever two rings meet they melt into a single shape. The sketch is the one made to be driven by sound: every bass hit in the music launches a pulse of rings from one of the centres. With no audio it keeps the same character by dropping pulses on a steady clock that you can scrub in Theatre.js, so a plotted frame is simply the water surface at one instant.

<!-- photo: plotted result goes here -->

## How it works

First `poissonPoints` from `src/tools/voronoi.ts` scatters a set of possible centres across the drawing area. Poisson-disk sampling keeps them evenly spaced without looking like a grid, and because it is seeded through `src/tools/random.ts` the same seed always yields the same layout.

Next the sketch builds a list of pulses, each a pair of (centre, age). With live audio, every entry of `audio.onsets` is a bass onset time. The centre is picked by hashing the onset time, so a given beat always lands on the same spot, and its age is `audio.time - onset`. Without audio, pulse number k is born at `k * interval` seconds and its age is `time - k * interval`. The hash of k selects the centre, so the animation is fully deterministic and scrubbing backwards works.

A pulse is drawn as several echoes. Echo e is the same ring delayed by `e * echoGap` seconds, so its radius is `(age - e * echoGap) * speed`. Echoes with a radius larger than `maxRadius` are dropped, which keeps the number of rings bounded.

Each ring is built as a thin annulus: a polygon of 72 points for the outer edge and an oppositely wound polygon for the inner edge, `gap` millimetres smaller. The opposite winding matters, because `union` from `src/tools/clip.ts` (clipper2, non-zero fill) then keeps the inside as a hole. We decided to union the thin bands rather than whole discs. A disc union would only give the silhouette of the cluster and lose the concentric look, whereas the band union keeps every ring and removes only the parts that lie under another ring. The outline of the merged band is the double line, so no extra offset pass is needed.

Finally the closed outlines are cut to the page area with `clipLines`, so rings leaving the paper simply stop at the margin.

```
   .-""""-.
  /  .--.  \
 |  ( () )  |     pulse = ring + echoes, merged where they overlap
  \  '--'  /
   '-....-'
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and border | A4, 10-20 mm | no |
| seed | selects centre layout and pulse order | any integer | rarely |
| centres.minDist | spacing between possible centres, fewer centres means bigger collisions | 30-70 mm | no |
| rings.time | clock for the no-audio animation, ignored when audio plays | 0-60 s | yes, main driver |
| rings.interval | seconds between pulses without audio | 0.3-1.5 s | no |
| rings.speed | expansion speed in mm per second | 20-80 mm/s | yes |
| rings.maxRadius | rings vanish beyond this radius | 60-150 mm | yes |
| rings.echoes | rings per pulse | 2-4 | no |
| rings.echoGap | delay between echoes | 0.08-0.2 s | yes |
| rings.gap | distance between the two lines of one ring | 1-3 mm | no |

## Plotting notes

Use a fine pen with a gap of at least twice the line width, otherwise the double line closes into a single fat stroke. Because the union removes hidden portions, the plot has no overdrawn lines and no pen has to cross an existing stroke. The `optimize` pass in the toolbar joins touching segments and orders the paths, which matters here as clipping at the margin splits closed rings into several open pieces. Larger `maxRadius` values produce many nested rings and longer plotting times; with the defaults the page has only a few dozen paths and plots in minutes. Dense overlaps are cheap to draw but can look busy, so lower `echoes` if the paper starts to cockle from ink.

When plotting a live moment, play the audio, wait for a frame you like, then press Save SVG. The saved file is exactly the frame on screen, since the toolbar keeps the current drawing.

## Variations

Set `echoes` to 1 and a large `gap` for a calm single ring per beat. Raise `centres.minDist` to 100 mm for a few giant interfering circles. Keyframe `rings.speed` and `rings.maxRadius` together to make the water seem to thicken and thin. For a graphic look use very high `echoes` with a tiny `echoGap`, which yields tightly packed concentric stripes. A natural extension would colour rings by the spectrum band that caused the onset, using a different pen per band, or scale the starting radius with `audio.level` so louder hits begin as wider rings. Using different seeds changes where the pulses fall, so you can pull several distinct plots from one piece of music.
