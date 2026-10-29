# Spaced flow field

A flow field is a classic of generative art: invisible currents push a particle along, and the paths it leaves behind look like combed hair or wind over grass. The usual problem is that lines crowd together or cross, making plots dark and slow. This sketch uses an evenly spaced variation: each line stops the moment it would come closer than a chosen distance to another, so the page fills with parallel streams that never touch.

<!-- photo: plotted result goes here -->

## How it works

1. **Direction field.** `tools/noise.noise2` gives seeded 2D simplex noise and `fbm` sums octaves of it. The result, in about [-1, 1], is multiplied by TAU and by the `turbulence` prop to get an angle at every point of the page. Low turbulence gives long gentle sweeps, high values give whirlpools.
2. **Starting points.** `tools/voronoi.poissonPoints`, which wraps `poisson-disk-sampling`, scatters blue-noise seeds across the drawing area using a seeded `rng`. Blue noise guarantees that seeds are evenly spread, so very few of them are rejected.
3. **Integration.** From each seed the sketch walks in both directions, taking steps of `step` millimetres along the local angle (simple Euler integration is enough because the field is smooth).
4. **Stopping rules.** A walk ends when it leaves the area, reaches `maxLength`, or comes within `separation` of a point from an already finished line. It also stops when it approaches its own older points, which prevents tight spirals from curling over themselves.
5. **Proximity test.** The test is the hot loop, so it uses a uniform grid hash with cell size equal to `separation`: each query only inspects the 3 x 3 neighbouring cells. We considered `flatbush`, but it is a static index that would have to be rebuilt after every finished line; a hash supports incremental insertion in constant time and was decisively faster.
6. **Cleanup.** Lines shorter than `minLength` are discarded (their points are not added to the hash, so they do not block others), and `tools/lines.simplifyLines` removes redundant vertices, typically cutting point counts by 70 percent without visible change.

Because seeds are visited in a fixed order and everything is seeded, the result is identical on every call. Order matters: earlier seeds claim space, later ones fill gaps.

```
  seed -> -> -> -> ->  stop (too close to line below)
  seed -> -> -> -> -> -> -> ->
        <- <- seed (walks backwards too)
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and border | A4, margin 10-25 mm | no |
| seed | different field and seed layout | any integer | no |
| field.scale | size of the swirls in mm | 50-200 | yes |
| field.turbulence | how far the angle swings | 0.5-2 | yes |
| field.octaves | layers of noise detail | 1-3 | no |
| field.drift | slides the field sideways | any, small steps | yes, animates the combing |
| lines.separation | minimum distance between lines in mm | 1.5-4 | yes, but lines rearrange |
| lines.density | spacing of seed points (higher means fewer, longer streams) | 0.3-1 | no |
| lines.step | integration step in mm | 0.5-1.2 | no |
| lines.maxLength | longest line in mm | 100-400 | yes |
| lines.minLength | shortest kept line in mm | 5-20 | no |
| lines.simplify | vertex tolerance in mm | 0.03-0.2 | no |

## Plotting notes

- Every line is open, so the plotter lifts the pen once per stream; a few hundred lines is quick. Use `linesort` to order them.
- Set `separation` at least 1.5 times your pen width, otherwise adjacent streams bleed into each other.
- Very small `minLength` values leave tiny stubs in the gaps; they look like noise but cost real plotting time.
- Because later lines are limited by earlier ones, a seed change can shift large areas. Try a few seeds before plotting.
- Slight drift keyframes produce believable motion: lines slide and occasionally split. They do not interpolate individual streams, so treat the animation as a series of stills.

## Variations

- Raise `turbulence` to 2.5 and shrink `scale` to 40 for dense eddies.
- Make `separation` 6 with `step` 1.5 for bold, graphic ribbons suitable for a thick marker.
- Draw it twice with different seeds in two pen colours, offset by half a separation.
- Replace the angle function with a radial or sine term to get fields that circle a point; the spacing logic stays the same.
- Clip with a stencil or circle afterwards for a portrait-like composition.
