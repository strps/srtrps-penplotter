import hexGridTowers from './art/hex_grid_towers'
import topo from './art/topo'
import flow from './art/flow'
import stainedGlass from './art/stained_glass'
import concentric from './art/concentric'
import circlePack from './art/circle_pack'
import delaunayLandscape from './art/delaunay_landscape'
import noiseSphere from './art/noise_sphere'
import voronoiIsolines from './art/voronoi_isolines'
import pulseRings from './art/pulse_rings'
import noiseIslands from './art/noise_islands'
import soundTerrain from './art/sound_terrain'
import spectrumVoronoi from './art/spectrum_voronoi'
import pointGrid from './art/point_grid'
import type { AnySketch } from './tools/sketch'

// each sketch has its own props type; Theatre and static sketches mix freely
export const SKETCHES: AnySketch[] = [hexGridTowers, topo, flow, stainedGlass, concentric, circlePack, voronoiIsolines, delaunayLandscape, noiseSphere, pulseRings, noiseIslands, soundTerrain, spectrumVoronoi, pointGrid]
