# Noise sphere

A planet-sized lump of rock drawn as a wire cage. A sphere (or a torus, if you prefer a doughnut) is covered in a latitude and longitude grid, every vertex is pushed in or out by 3D noise, and the whole body is turned through a few angles before being photographed by a virtual camera. Only the front of the object is drawn, hidden lines are removed, and the faces that turn away from a lamp are hatched. The result looks like a mineral specimen or an asteroid from a science-fiction book.

<!-- photo: plotted result goes here -->

## How it works

1. **Grid.** For a sphere, each vertex has a longitude `u` and a latitude running pole to pole. For a torus both angles wrap around. The `shape.segments` and `shape.rings` props set the resolution. Every grid quad is split into two triangles, but the splitting diagonal is never drawn, so the viewer sees quads.
2. **Displacement.** The unit direction of each vertex is fed to `tools/noise.noise3`, with `noise.time` as the extra dimension. The vertex moves along its direction by `noise.amount` times that noise. Using the direction, not the final position, means the noise field is smooth over the whole sphere with no seam where the longitude wraps.
3. **Rotation.** `gl-matrix` builds a model matrix from the `rotation` props. Because rotation is applied before the camera, the shape turns inside a fixed lamp and fixed view, so the shading changes as you keyframe it, as it would with a real object.
4. **Projection.** `tools/projection.camera` and `project` map every vertex to the page. `fitToArea` scales it with a reference made from six points around the maximum extent, which does not depend on rotation, so the object does not appear to breathe while it spins.
5. **Back faces.** `tools/projection.isFrontFacing` looks at the 2D winding of each projected triangle and drops the ones turned away from the camera. This is exact for a closed convex shape and a good approximation for a noisy one.
6. **Hidden lines.** The remaining triangles go to `hiddenLineRender`. It processes them front to back, cuts each edge and hatch line against nearer triangles with `tools/geometry.subtract`, and uses a static `flatbush` index of triangle bounding boxes to find the nearer ones quickly. Shared edges belong to one triangle only, so they are drawn once.
7. **Shading.** The triangle normal and the lamp direction give a Lambert tone. Only dark faces are hatched, with spacing from `tools/hatching.spacingForTone`.

```
   pole           grid quad
    *             a ---- b
  / | \           |    / |   the diagonal
 *--*--*          |  /   |   is not drawn
  \ | /           c ---- d
    *
```

## Parameters

| prop | effect | good range | keyframe? |
| --- | --- | --- | --- |
| page.size / landscape / margin | paper format and clear border | A4, 10 to 20 mm | no |
| seed | a different noise field | any integer | no |
| shape.kind | sphere or torus | sphere | no |
| shape.segments / rings | grid resolution; higher is smoother and slower | 24 to 40 / 14 to 26 | no |
| shape.tube | torus tube thickness relative to its ring | 0.3 to 0.5 | yes |
| noise.amount | how far vertices move, as a fraction of the radius | 0.05 to 0.3 | yes |
| noise.frequency | size of the bumps; higher means more, smaller bumps | 0.6 to 2.5 | yes |
| noise.time | morphs the bumps | 0 to 100 | yes, the main animation |
| rotation.x / y / z | orientation of the body | any | yes |
| view.yaw / pitch / distance / fov | camera | distance 300 to 600 | yes |
| shading.hatch | hatch the dark faces | on | no |
| shading.azimuth / elevation / angle | lamp direction and hatch angle | any | yes |

## Plotting notes

- A 0.3 to 0.5 mm pen works well. The cage lines are the main structure, and the hatching adds weight on one side, so a fine liner and a slightly broader pen for a second pass would also look good.
- The file contains many short, separate segments because every grid edge and every hatch line is cut by hidden-line removal. Merge and sort them with `vpype linemerge linesort` before plotting.
- At the defaults the draw takes only a few milliseconds, so keyframing the rotation and noise time stays smooth in the browser.
- Very high `noise.amount` makes the surface fold over itself. Back-face culling can then leave small errors, where a fold hides a face the sketch thinks is visible. Keep the amount moderate for clean results.

## Variations

- Switch `shape.kind` to `torus` and animate `noise.time` for a twisting, wobbling ring.
- Lower `shape.segments` to 12 and `shape.rings` to 8 for a chunky, faceted crystal.
- Set `shading.hatch` off and raise the resolution for a pure wireframe globe.
- Animate `rotation.y` over a full turn: the lamp stays put, so the hatch sweeps across the surface as the body spins.
