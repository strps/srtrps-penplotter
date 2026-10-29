import hexGrid from './art/hex_grid'
import topo from './art/topo'
import flow from './art/flow'
import stainedGlass from './art/stained_glass'
import concentric from './art/concentric'
import circlePack from './art/circle_pack'
import voronoiIsolines from './art/voronoi_isolines'
import type { Sketch } from './tools/sketch'

// each sketch has its own props type
export const SKETCHES: Sketch<any>[] = [hexGrid, topo, flow, stainedGlass, concentric, circlePack, voronoiIsolines]
