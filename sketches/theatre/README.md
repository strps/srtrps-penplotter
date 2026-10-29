# Theatre.js sketches

Real-time sketches with animation curves: TypeScript + React + Vite, animated with
[Theatre.js](https://www.theatrejs.com/). Every sketch parameter can be keyframed and
eased in the studio's curve editor, and the preview is exactly what gets plotted.

```
theatre/
└── src/
    ├── tools/          # reusable helpers
    │   ├── geometry.ts    # points, convex hull, hidden-line removal (segments vs convex shapes)
    │   ├── hatching.ts    # hatch / cross-hatch for convex polygons
    │   ├── paper.ts       # page sizes, margins, drawing area (mm)
    │   ├── sketch.ts      # Sketch / Drawing types
    │   ├── render.ts      # canvas preview
    │   ├── optimize.ts    # join lines + order them for less pen-up travel (export only)
    │   ├── svg.ts         # plotter SVG + download
    │   ├── converter.ts   # client for the svg2gcode API
    │   └── theatre.ts     # Theatre.js project
    ├── art/            # one folder per sketch
    │   └── hex_grid/
    └── sketches.ts     # registry: add new sketches here
```

Same rule as `vsketch/`: if two sketches need it, it goes in `tools/`.

## Setup and run

```bash
cd sketches/theatre
pnpm install
pnpm dev            # http://localhost:5173
```

## Animating

- Click **Hex grid → Params** in the outline (top left) to show every prop in the
  props panel (right).
- Right-click a prop → *Sequence* to animate it. The timeline appears at the bottom
  once a prop is sequenced and Params is selected in the outline. Select two keyframes to edit the
  easing curve between them.
- The icons in the studio's top corners pin or unpin the outline (left) and props
  panel (right). An unpinned panel shows while you hover that edge.
- Space or the toolbar's **Play** button plays the sequence.
- **Studio** in the toolbar (or `Alt+\`) hides or shows the whole studio.

Animations are saved in the browser's localStorage. To keep them in git, use the
project's **Export** button in the studio and save the file as `src/theatre-state.json`;
it is loaded automatically when it exists.

## Plotting

- **Save SVG** downloads the current frame (lines joined and sorted), named after the
  sequence time.
- **Send to G-code** posts that SVG to the converter and downloads the G-code. Start it
  first with `cd svg2gcode && cargo run` (port 3005). Set `VITE_CONVERTER_URL` in
  `.env.local` to use another address.

## New sketch

1. Create `src/art/my_sketch/index.ts` exporting `defineSketch({ id, title, props, draw })`.
   `props` are Theatre.js props (`types.number`, `types.compound`, …); `draw(values)`
   returns `{ width, height, lines }` in mm.
2. Add it to `SKETCHES` in `src/sketches.ts`; a picker appears when there's more than one.

Keep `draw` fast (it runs every animation frame): hide lines with `subtract()` against
convex `occluder()`s rather than general polygon booleans.
