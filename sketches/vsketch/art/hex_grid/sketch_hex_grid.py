import math
from dataclasses import dataclass

import vsketch
from shapely.geometry import LineString, MultiLineString, Polygon
from shapely.ops import unary_union

from plottools import setup_page
from plottools.hatching import cross_hatch, hatch, spacing_for_tone


@dataclass
class Face:
    """A visible side face of a prism, in screen space."""

    shape: Polygon
    normal: float  # outward normal direction on the floor, degrees
    slope: float  # screen angle of its bottom edge, degrees


@dataclass
class Cell:
    """One hexagon of the board: axial coords, centre and 6 vertices (mm)."""

    q: int
    r: int
    cx: float
    cy: float
    vertices: list[tuple[float, float]]


def hex_board(rings: int, radius: float, squash: float, pointy: bool) -> list[Cell]:
    """Cells forming a big hexagon `rings` cells out from the centre one, at (0, 0).

    `radius` is the cell circumradius before squashing; `squash` scales y so the
    board reads as an isometric floor (1/sqrt(3) is true isometric).
    """
    offset = 30 if pointy else 0
    unit = [
        (radius * math.cos(math.radians(60 * i + offset)),
         radius * math.sin(math.radians(60 * i + offset)) * squash)
        for i in range(6)
    ]

    cells = []
    for q in range(-rings, rings + 1):
        for r in range(max(-rings, -q - rings), min(rings, -q + rings) + 1):
            if pointy:
                x, y = math.sqrt(3) * radius * (q + r / 2), 1.5 * radius * r
            else:
                x, y = 1.5 * radius * q, math.sqrt(3) * radius * (r + q / 2)
            y *= squash
            cells.append(Cell(q, r, x, y, [(x + vx, y + vy) for vx, vy in unit]))
    return cells


def prism(cell: Cell, scale: float, height: float, pointy: bool = False
          ) -> tuple[Polygon, MultiLineString, list[Face]]:
    """Hexagonal prism standing on `cell`, shrunk by `scale`, extruded up by `height`.

    Returns its silhouette, its visible edges (back edges already removed) and
    its visible side faces.
    """
    base = [(cell.cx + (x - cell.cx) * scale, cell.cy + (y - cell.cy) * scale)
            for x, y in cell.vertices]
    top = [(x, y - height) for x, y in base]

    edges = [(top[i], top[(i + 1) % 6]) for i in range(6)]
    faces = []
    for i in range(6):
        j = (i + 1) % 6
        # side face i..j faces the viewer when its midpoint is below the centre
        if (base[i][1] + base[j][1]) / 2 > cell.cy + 1e-9:
            edges += [(base[i], base[j]), (base[i], top[i]), (base[j], top[j])]
            if height > 1e-9:
                normal = 60 * i + 30 + (30 if pointy else 0)
                slope = math.degrees(math.atan2(base[j][1] - base[i][1], base[j][0] - base[i][0]))
                faces.append(Face(Polygon([base[i], base[j], top[j], top[i]]), normal, slope))

    silhouette = Polygon(base + top).convex_hull
    return silhouette, MultiLineString(edges), faces


class HexGridSketch(vsketch.SketchClass):
    page_size = vsketch.Param("a4", choices=["a3", "a4", "a5", "letter"])
    landscape = vsketch.Param(False)
    margin = vsketch.Param(15.0)  # mm

    rings = vsketch.Param(5, 0)  # cells from the centre to the board edge
    squash = vsketch.Param(0.577, 0.1, 1.0, decimals=3)  # 0.577 = isometric
    pointy = vsketch.Param(False)
    show_grid = vsketch.Param(True)

    # prism height (in cell radii) = base + amp * sin(...) along the floor
    h_base = vsketch.Param(1.0, 0.0, decimals=2)
    h_amp = vsketch.Param(0.8, 0.0, decimals=2)
    h_freq = vsketch.Param(1.0, 0.0, decimals=2)  # cycles from centre to board edge
    h_phase = vsketch.Param(0.0, decimals=1)  # degrees
    h_angle = vsketch.Param(0.0, decimals=1)  # wave direction, degrees
    h_radial = vsketch.Param(True)  # ripple out from the centre, else a linear wave through it

    # prism width (fraction of the cell), same controls
    w_base = vsketch.Param(0.6, 0.0, 1.0, decimals=2)
    w_amp = vsketch.Param(0.25, 0.0, 1.0, decimals=2)
    w_freq = vsketch.Param(1.0, 0.0, decimals=2)
    w_phase = vsketch.Param(90.0, decimals=1)
    w_angle = vsketch.Param(90.0, decimals=1)
    w_radial = vsketch.Param(True)

    # side shading: faces turned away from the light get denser hatching
    hatch_pattern = vsketch.Param("contour", choices=["none", "lines", "cross", "vertical", "contour"])
    hatch_angle = vsketch.Param(45.0, decimals=1)  # degrees, for lines / cross
    hatch_min = vsketch.Param(0.4, 0.1, decimals=2)  # mm spacing in full shadow
    hatch_max = vsketch.Param(3.0, 0.1, decimals=2)  # mm spacing at the lightest hatched tone
    light_angle = vsketch.Param(150.0, decimals=1)  # light direction on the floor, degrees
    light_cutoff = vsketch.Param(0.15, 0.0, 1.0, decimals=2)  # faces lighter than this stay blank

    def shade(self, face: Face, visible) -> list:
        """Hatch lines for the `visible` part of `face`, density from the light."""
        lit = max(0.0, math.cos(math.radians(face.normal - self.light_angle)))
        tone = 1.0 - lit
        if self.hatch_pattern == "none" or tone < self.light_cutoff or visible.is_empty:
            return []
        spacing = spacing_for_tone(tone, self.hatch_min, self.hatch_max)
        if self.hatch_pattern == "cross":
            return cross_hatch(visible, spacing, self.hatch_angle)
        angle = {"lines": self.hatch_angle, "vertical": 90.0, "contour": face.slope}[self.hatch_pattern]
        return hatch(visible, spacing, angle)

    def wave(self, prefix: str, x: float, y: float) -> float:
        """Sine wave named by `prefix` params, at floor position (x, y) in board radii."""
        p = lambda name: getattr(self, f"{prefix}_{name}")
        if p("radial"):
            t = math.hypot(x, y)
        else:
            a = math.radians(p("angle"))
            t = x * math.cos(a) + y * math.sin(a)
        return p("base") + p("amp") * math.sin(2 * math.pi * p("freq") * t + math.radians(p("phase")))

    def draw(self, vsk: vsketch.Vsketch) -> None:
        area = setup_page(vsk, self.page_size, self.landscape, self.margin)

        # lay out at unit radius, then scale and centre everything to fit the area
        cells = hex_board(self.rings, 1.0, self.squash, self.pointy)
        # floor positions (undo the squash), normalised so the board edge is at 1
        floor_pos = [(c.cx, c.cy / self.squash) for c in cells]
        extent = max(math.hypot(x, y) for x, y in floor_pos) or 1.0
        heights, widths = [], []
        for x, y in floor_pos:
            x, y = x / extent, y / extent
            heights.append(max(0.0, self.wave("h", x, y)))
            widths.append(min(1.0, max(0.05, self.wave("w", x, y))))
        prisms = [prism(c, w, h, self.pointy) for c, w, h in zip(cells, widths, heights)]
        floor = unary_union([Polygon(c.vertices) for c in cells])
        min_x, min_y, max_x, max_y = unary_union([floor] + [s for s, _, _ in prisms]).bounds
        fit = min(area.width / (max_x - min_x), area.height / (max_y - min_y))

        cells = hex_board(self.rings, fit, self.squash, self.pointy)
        ox = area.cx - (min_x + max_x) / 2 * fit
        oy = area.cy - (min_y + max_y) / 2 * fit
        vsk.translate(ox, oy)

        # front to back: each prism is hidden by everything drawn before it
        order = sorted(range(len(cells)), key=lambda i: -cells[i].cy)
        occluder = Polygon()
        for i in order:
            silhouette, edges, faces = prism(cells[i], widths[i], heights[i] * fit, self.pointy)
            vsk.geometry(edges.difference(occluder))
            for face in faces:
                for line in self.shade(face, face.shape.difference(occluder)):
                    vsk.polygon(line)
            occluder = occluder.union(silhouette)

        if self.show_grid:
            # the floor is behind every prism; shared borders drawn once
            seen = set()
            borders = []
            for cell in cells:
                v = cell.vertices
                for a, b in zip(v, v[1:] + v[:1]):
                    key = frozenset((round(p[0], 3), round(p[1], 3)) for p in (a, b))
                    if key not in seen:
                        seen.add(key)
                        borders.append(LineString([a, b]))
            vsk.geometry(MultiLineString(borders).difference(occluder))

    def finalize(self, vsk: vsketch.Vsketch) -> None:
        vsk.vpype("linemerge linesimplify reloop linesort")


if __name__ == "__main__":
    HexGridSketch.display()
