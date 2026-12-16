"""Garden stones, desert stones and the stone fence gate, built from scratch.

`generate-party-core.py` calls `build_garden_stone`, `party-pass-nature.py`
calls `build_desert_stone` and `party-pass-structures.py` calls
`build_stone_fence_gate_leaf` for the seven models redesigned on 2026-12-16.

A rock here is a convex body cut by a handful of planes, with every edge
rounded to one radius: the planes shrink by the radius and a ball of that
radius rolls over what is left. Each face stays flat, each edge is an exact
arc, and every vertex carries the normal of the ball that made it, so the
planes shade flat and the edges shade round at any radius. Where a rock
meets the ground it is cut off square: it stands in the ground, with no
rounded foot and no base.

Every stone mesh has one material and vertex colours in `Color`. The gate
leaf keeps the three primitives `FenceGate.tsx` draws, one flat material
each. Units are game units, Z up, with the default camera at -X, +Y.
Nothing is random: every plane, chip and patch is listed below.
"""

import math

import bpy
from mathutils import Matrix, Vector

from autumn_props import Model, albedo, mix, surface, unique

WELD = 1e-5


# ------------------------------------------------------------ convex bodies
def direction(azimuth, elevation):
    """A unit vector from degrees: azimuth from +X toward +Y, elevation up."""
    a, e = math.radians(azimuth), math.radians(elevation)
    return Vector((math.cos(e) * math.cos(a), math.cos(e) * math.sin(a), math.sin(e)))


def clip(points, normal, offset, blend=None):
    """The part of a convex polygon with normal . p <= offset.

    Points are positions, or tuples led by a position when `blend(a, b, t)`
    is given to make the point where an edge crosses the plane.
    """
    place = (lambda point: point[0]) if blend else (lambda point: point)
    kept = []
    for index, a in enumerate(points):
        b = points[(index + 1) % len(points)]
        da = normal.dot(place(a)) - offset
        db = normal.dot(place(b)) - offset
        if da <= 0:
            kept.append(a)
        if (da < 0 < db) or (db < 0 < da):
            t = da / (da - db)
            kept.append(blend(a, b, t) if blend else a + (b - a) * t)
    return kept


class Welder:
    """Gives points closer than WELD one index, in the order they arrive."""

    def __init__(self):
        self.points = []

    def index(self, point):
        for index, known in enumerate(self.points):
            if (known - point).length_squared < WELD * WELD:
                return index
        self.points.append(point.copy())
        return len(self.points) - 1


def polyhedron(planes):
    """The body inside every plane (normal, offset): its corners, and one
    loop of corner indices per plane, or None where a plane cuts nothing."""
    welder = Welder()
    loops = []
    for index, (normal, offset) in enumerate(planes):
        u = normal.orthogonal().normalized()
        v = normal.cross(u)
        centre = normal * offset
        points = [centre + (u + v) * 9, centre + (v - u) * 9, centre - (u + v) * 9, centre + (u - v) * 9]
        for other, (other_normal, other_offset) in enumerate(planes):
            if other != index and len(points) >= 3:
                points = clip(points, other_normal, other_offset)
        loop = []
        for point in points:
            corner = welder.index(point)
            if corner not in loop:
                loop.append(corner)
        loops.append(loop if len(loop) >= 3 else None)
    return welder.points, loops


def rounded_body(planes, colours, radius, segments=2, edge_light=0.0):
    """Polygons of the planes' body with every edge rounded to `radius`.

    Returns a list of polygons, each a list of (position, normal, colour).
    `colours` gives one colour per plane; an edge blends its two planes and
    is `edge_light` lighter along its middle, like a worn arris.
    """
    corners, loops = polyhedron([(normal, offset - radius) for normal, offset in planes])
    normals = [normal for normal, _offset in planes]
    polygons = []

    def point(corner, normal, colour):
        return (corners[corner] + normal * radius, normal, colour)

    def arc(a, b):
        """Normals and colours from plane a to plane b, ends included."""
        steps = []
        for step in range(segments + 1):
            t = step / segments
            # The same arc from either end: always swept from the lower index.
            low, high, s = (a, b, t) if a < b else (b, a, 1 - t)
            normal = normals[low].slerp(normals[high], s)
            colour = mix(colours[low], colours[high], s) * (1 + edge_light * math.sin(math.pi * s))
            steps.append((normal, colour))
        return steps

    # Flat faces.
    for plane, loop in enumerate(loops):
        if loop:
            polygons.append([point(corner, normals[plane], colours[plane]) for corner in loop])
    # The neighbour across each directed edge.
    across = {}
    for plane, loop in enumerate(loops):
        for index, corner in enumerate(loop or []):
            across[(loop[(index + 1) % len(loop)], corner)] = plane
    # Edge strips, once per edge.
    for plane, loop in enumerate(loops):
        for index, corner in enumerate(loop or []):
            following = loop[(index + 1) % len(loop)]
            other = across.get((corner, following))
            if other is None or other < plane:
                continue
            steps = arc(plane, other)
            for (n0, c0), (n1, c1) in zip(steps, steps[1:]):
                polygons.append([
                    point(corner, n0, c0), point(following, n0, c0),
                    point(following, n1, c1), point(corner, n1, c1),
                ])
    # Corner patches: a fan over the planes that meet in each corner.
    for corner in range(len(corners)):
        ring = []
        start = next((plane for plane, loop in enumerate(loops) if loop and corner in loop), None)
        plane = start
        while plane is not None:
            ring.append(plane)
            loop = loops[plane]
            following = loop[(loop.index(corner) + 1) % len(loop)]
            plane = across.get((corner, following))
            if plane == start or len(ring) > 12:
                break
        if len(ring) < 3:
            continue
        middle = sum((normals[plane] for plane in ring), Vector()).normalized()
        middle_colour = sum((colours[plane] for plane in ring), Vector()) / len(ring)
        for index, plane in enumerate(ring):
            steps = arc(plane, ring[(index + 1) % len(ring)])
            for (n0, c0), (n1, c1) in zip(steps, steps[1:]):
                polygons.append([
                    point(corner, middle, middle_colour), point(corner, n0, c0), point(corner, n1, c1),
                ])
    # Fronts face out.
    for polygon in polygons:
        a, b, c = polygon[0][0], polygon[1][0], polygon[2][0]
        facing = (b - a).cross(c - a)
        if facing.dot(polygon[0][1] + polygon[1][1] + polygon[2][1]) < 0:
            polygon.reverse()
    return polygons


def place(polygons, matrix):
    """The polygons moved by `matrix`, normals turned with them."""
    turn = matrix.to_3x3().inverted().transposed()
    return [
        [(matrix @ position, (turn @ normal).normalized(), colour) for position, normal, colour in polygon]
        for polygon in polygons
    ]


def blend_point(a, b, t):
    return (
        a[0] + (b[0] - a[0]) * t,
        (a[1] + (b[1] - a[1]) * t).normalized(),
        a[2] + (b[2] - a[2]) * t,
    )


def stand(polygons, floor=0.0):
    """Cuts the polygons off at the ground."""
    down = Vector((0.0, 0.0, -1.0))
    cut = [clip(polygon, down, -floor, blend=blend_point) for polygon in polygons]
    return [polygon for polygon in cut if len(polygon) >= 3]


def add_polygons(model, polygons):
    """Adds (position, normal, colour) polygons to the model as one welded
    skin with the given normals. Returns the faces."""
    welder = Welder()
    verts = []
    faces = []
    for polygon in polygons:
        loop = []
        for position, normal, colour in polygon:
            index = welder.index(position)
            if index == len(verts):
                vert = model.bm.verts.new(position)
                model.normals[vert] = normal
                verts.append(vert)
            if not loop or all(index != known for known, _colour in loop):
                loop.append((index, colour))
        if len(loop) < 3:
            continue
        a, b, c = (verts[index].co for index, _colour in loop[:3])
        if len(loop) == 3 and (b - a).cross(c - a).length < 1e-9:
            continue
        face = model.bm.faces.new([verts[index] for index, _colour in loop])
        face.material_index = 0
        face.smooth = True
        for corner, (_index, colour) in zip(face.loops, loop):
            corner[model.colour] = (*colour, 1.0)
        faces.append(face)
    return faces


# --------------------------------------------------------------------- rocks
# A rock goes this far into the ground before its body closes, so its sides
# reach the ground whole.
ROCK_ROOT = 0.2


def rock_planes(centre, radii, cuts, chips=(), boxy=1.5):
    """Planes of a rock: each cut (azimuth, elevation, reach) touches the
    rounded box `radii` about `centre`, scaled by its reach. `boxy` runs
    from 1, a box, to 2, an ellipsoid: the boxier, the broader the top and
    sides and the narrower the slopes between them. A floor under the
    ground closes the body. Each chip (azimuth, elevation, depth) then cuts
    that deep into the corner or edge that sticks out furthest its way.
    """
    centre = Vector(centre)
    planes = []
    for azimuth, elevation, reach in cuts:
        normal = direction(azimuth, elevation)
        support = sum(abs(radii[axis] * normal[axis]) ** boxy for axis in range(3)) ** (1 / boxy)
        planes.append((normal, normal.dot(centre) + support * reach))
    planes.append((Vector((0.0, 0.0, -1.0)), ROCK_ROOT))
    corners, loops = polyhedron(planes)
    used = unique(corner for loop in loops if loop for corner in loop)
    for azimuth, elevation, depth in chips:
        normal = direction(azimuth, elevation)
        planes.append((normal, max(normal.dot(corners[corner]) for corner in used) - depth))
    return planes


# -------------------------------------------------------------- garden stones
# The stone role, a lighter worn tone for tops and a deeper, cooler one for
# a few sides: three close tones, like the blocks of the water well.
STONE = albedo("stone")
STONE_TONES = [STONE, STONE * 1.07, Vector((STONE.x * 0.86, STONE.y * 0.88, STONE.z * 0.97))]


def lean(position, azimuth, tilt):
    """Stands a rock at `position`, turned to `azimuth` and tipped `tilt`
    degrees back toward where it came from."""
    return (
        Matrix.Translation(position)
        @ Matrix.Rotation(math.radians(azimuth), 4, "Z")
        @ Matrix.Rotation(math.radians(-tilt), 4, "Y")
    )


# Each stone: its rocks, with the centre and radii of the rounded box the
# planes touch, the edge radius, the planes as (azimuth, elevation, reach,
# tone) and chips as (azimuth, elevation, depth, tone).
GARDEN_STONES = {
    "Stone Small": {
        "rocks": [{
            "centre": (0.0, 0.0, 0.02),
            "radii": (0.2, 0.19, 0.2),
            "radius": 0.035,
            "boxy": 1.45,
            "cuts": [
                (200, 85, 1.0, 1),
                (150, 44, 1.0, 1),
                (290, 50, 1.02, 0),
                (35, 56, 1.03, 1),
                (8, 10, 1.0, 2),
                (68, 12, 0.98, 0),
                (122, 8, 1.0, 0),
                (185, 12, 0.97, 2),
                (243, 9, 1.0, 0),
                (302, 12, 0.98, 2),
            ],
            "chips": [(95, 40, 0.02, 1), (232, 45, 0.02, 1)],
        }],
    },
    "Stone Medium": {
        "rocks": [{
            "centre": (0.03, 0.0, 0.03),
            "radii": (0.3, 0.28, 0.3),
            "radius": 0.045,
            "boxy": 1.5,
            "cuts": [
                (20, 80, 1.0, 1),
                (170, 38, 0.98, 1),
                (255, 46, 1.0, 0),
                (75, 50, 1.02, 1),
                (320, 42, 1.03, 0),
                (0, 8, 1.0, 2),
                (50, 12, 0.98, 0),
                (100, 6, 1.0, 0),
                (150, 10, 0.99, 2),
                (205, 13, 0.98, 0),
                (258, 7, 1.0, 2),
                (312, 11, 0.98, 0),
            ],
            "chips": [(128, 42, 0.028, 1), (228, 36, 0.03, 1)],
        }],
    },
    "Stone Large": {
        "rocks": [
            {
                "centre": (0.1, 0.0, 0.1),
                "radii": (0.27, 0.29, 0.54),
                "radius": 0.055,
                "boxy": 1.5,
                "cuts": [
                    (150, 66, 1.0, 1),
                    (335, 46, 0.93, 1),
                    (60, 42, 1.0, 0),
                    (232, 50, 0.98, 1),
                    (262, 22, 0.92, 0),
                    (15, 6, 1.0, 2),
                    (72, 16, 0.98, 0),
                    (128, 3, 1.0, 0),
                    (182, 10, 0.98, 2),
                    (225, -3, 1.0, 0),
                    (305, 8, 0.98, 2),
                    (340, 5, 1.0, 0),
                ],
                "chips": [(100, 50, 0.035, 1), (195, 26, 0.03, 1)],
            },
            {
                "centre": (0.0, 0.0, 0.0),
                "radii": (0.095, 0.16, 0.21),
                "radius": 0.04,
                "boxy": 1.45,
                "matrix": lean((-0.235, 0.125, 0.1), 160, 20),
                "cuts": [
                    (35, 64, 0.97, 1),
                    (0, 4, 1.0, 0),
                    (180, 6, 1.0, 2),
                    (85, 10, 1.0, 0),
                    (272, 8, 0.98, 0),
                    (300, 42, 1.0, 1),
                    (140, 24, 1.06, 2),
                    (225, 20, 1.06, 2),
                ],
            },
        ],
    },
}


def garden_rock(spec):
    cuts = [cut[:3] for cut in spec["cuts"]]
    chips = [chip[:3] for chip in spec.get("chips", ())]
    planes = rock_planes(spec["centre"], spec["radii"], cuts, chips, boxy=spec["boxy"])
    tones = [cut[3] for cut in spec["cuts"]] + [0] + [chip[3] for chip in spec.get("chips", ())]
    polygons = rounded_body(
        planes, [STONE_TONES[index] for index in tones], spec["radius"],
        segments=spec.get("segments", 2), edge_light=0.05,
    )
    if "matrix" in spec:
        polygons = place(polygons, spec["matrix"])
    return stand(polygons)


def to_object_space(model, scale):
    """Moves a model built in game units into an object the game draws at
    `scale`: positions shrink by it and the authored normals turn so they
    come out as built once the game scales the mesh."""
    for vert in model.bm.verts:
        vert.co = Vector((vert.co.x / scale[0], vert.co.y / scale[1], vert.co.z / scale[2]))
    for vert, normal in list(model.normals.items()):
        model.normals[vert] = Vector((normal.x * scale[0], normal.y * scale[1], normal.z * scale[2])).normalized()


def report(name, model):
    low, high = model.bounds()
    print(
        f"  {name} in game units: {high.x - low.x:.3f} x {high.y - low.y:.3f} x {high.z:.3f} high, "
        f"x {low.x:.3f}..{high.x:.3f} y {low.y:.3f}..{high.y:.3f} z from {low.z:.4f}"
    )


def vertex_coloured(material, roughness):
    """The material takes its colour from the mesh's `Color` attribute."""
    shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
    base = shader.inputs["Base Color"]
    nodes, links = material.node_tree.nodes, material.node_tree.links
    source = next((node for node in nodes if node.type == "VERTEX_COLOR"), None)
    if source is None:
        source = nodes.new("ShaderNodeVertexColor")
        source.location = (shader.location.x - 240, shader.location.y)
    source.layer_name = "Color"
    for link in list(base.links):
        if link.from_node != source:
            links.remove(link)
    if not base.links:
        links.new(source.outputs["Color"], base)
    base.default_value = (1.0, 1.0, 1.0, 1.0)
    material.diffuse_color = (1.0, 1.0, 1.0, 1.0)
    surface(material, roughness)
    material.use_backface_culling = True


def build_garden_stone(obj):
    """Rebuilds a garden stone. The game draws the object at its own scale,
    so the mesh is written in the object's space."""
    spec = GARDEN_STONES[obj.name]
    vertex_coloured(obj.material_slots[0].material, 0.6)
    model = Model()
    polygons = []
    for rock in spec["rocks"]:
        polygons += garden_rock(rock)
    add_polygons(model, polygons)
    report(obj.name, model)
    to_object_space(model, obj.scale)
    return model.commit(obj)


# -------------------------------------------------------------- desert stones
# Layered sandstone: hard beds stacked on a slight tilt, each set back from
# the one below so a worn ledge shows, with a softer bed weathered back into
# a groove between them. Warm bands run through the beds along the bedding.
SANDSTONE = {
    "rust": mix(albedo("terracotta"), albedo("path"), 0.35),
    "ochre": albedo("path"),
    "pale": mix(albedo("path"), albedo("cream"), 0.3),
    "groove": mix(albedo("terrain_soil"), albedo("terracotta"), 0.3),
}
WHITE = Vector((1.0, 1.0, 1.0))

# The scale the game draws each desert stone at (DesertStone.tsx), as
# Blender x, y, z. The meshes are written so they come out in game units.
DESERT_SCALES = {
    "DesertStoneSmall": (0.165, 0.165, 0.165),
    "DesertStoneMedium": (0.236, 0.205, 0.269),
    "DesertStoneLarge": (0.263, 0.291, 0.426),
}

# Each stone: the bedding's dip as (azimuth, degrees), and its beds from the
# ground up. A bed has its middle (x, y), radii, the heights of its bottom
# and top at its middle, its edge radius, side cuts as (azimuth, elevation,
# reach), chips, and bands as (colour, height where the next band starts).
# Every bed but the first has an `inset`: how far the groove under it lies
# back from its outline.
DESERT_STONES = {
    "DesertStoneSmall": {
        "dip": (70, 4),
        "beds": [
            {
                "middle": (0.0, 0.0), "radii": (0.2, 0.135), "low": 0.0, "high": 0.135, "radius": 0.035,
                "cuts": [(10, 8, 1.0), (62, 5, 0.92), (105, 10, 1.0), (160, 6, 0.95), (215, 9, 1.0), (270, 4, 0.97), (320, 12, 0.93)],
                "chips": [(140, 40, 0.02)],
                "bands": [("ochre", 0.085), ("pale", None)],
            },
            {
                "middle": (0.03, -0.012), "radii": (0.155, 0.105), "low": 0.135, "high": 0.24, "radius": 0.035, "inset": 0.02,
                "cuts": [(25, 7, 1.0), (85, 10, 0.95), (150, 5, 1.0), (200, 9, 0.92), (260, 6, 1.0), (318, 10, 0.96)],
                "chips": [(230, 45, 0.02), (120, 50, 0.04)],
                "bands": [("rust", None)],
            },
        ],
    },
    "DesertStoneMedium": {
        "dip": (200, 4),
        "beds": [
            {
                "middle": (0.0, 0.0), "radii": (0.31, 0.2), "low": 0.0, "high": 0.18, "radius": 0.045,
                "cuts": [(0, 6, 1.0), (42, 10, 0.93), (88, 5, 1.0), (140, 9, 0.94), (185, 4, 1.0), (232, 8, 0.92), (275, 6, 1.0), (322, 11, 0.95)],
                "chips": [(120, 40, 0.03), (300, 42, 0.025)],
                "bands": [("rust", 0.1), ("pale", None)],
            },
            {
                "middle": (-0.04, 0.015), "radii": (0.25, 0.16), "low": 0.18, "high": 0.36, "radius": 0.045, "inset": 0.02,
                "cuts": [(15, 8, 1.0), (68, 4, 0.95), (118, 10, 1.0), (172, 6, 0.93), (228, 9, 1.0), (290, 5, 0.96), (335, 9, 0.94)],
                "chips": [(40, 45, 0.03), (160, 48, 0.055)],
                "bands": [("ochre", 0.285), ("rust", None)],
            },
        ],
    },
    "DesertStoneLarge": {
        "dip": (320, 5),
        "beds": [
            {
                "middle": (0.0, 0.0), "radii": (0.36, 0.24), "low": 0.0, "high": 0.22, "radius": 0.05,
                "cuts": [(8, 5, 1.0), (50, 9, 0.93), (98, 4, 1.0), (148, 8, 0.95), (195, 5, 1.0), (240, 10, 0.92), (285, 5, 1.0), (328, 6, 0.95)],
                "chips": [(135, 38, 0.035), (240, 40, 0.03)],
                "bands": [("ochre", 0.13), ("pale", None)],
            },
            {
                "middle": (0.03, -0.01), "radii": (0.31, 0.205), "low": 0.22, "high": 0.44, "radius": 0.05, "inset": 0.02,
                "cuts": [(20, 7, 1.0), (75, 3, 0.95), (125, 9, 1.0), (180, 5, 0.94), (232, 8, 1.0), (290, 4, 0.96), (340, 8, 0.93)],
                "chips": [(160, 42, 0.035)],
                "bands": [("rust", None)],
            },
            {
                "middle": (-0.02, 0.005), "radii": (0.25, 0.17), "low": 0.44, "high": 0.63, "radius": 0.045, "inset": 0.02,
                "cuts": [(0, 9, 1.0), (55, 5, 0.94), (110, 10, 1.0), (165, 6, 0.95), (222, 11, 1.0), (280, 6, 0.93), (325, 8, 1.0)],
                "chips": [(30, 45, 0.03), (150, 50, 0.06)],
                "bands": [("pale", 0.5), ("ochre", None)],
            },
        ],
    },
}


def bed_planes(bed, up):
    """The planes of one bed: its sides, its top and bottom along the
    bedding, then its chips."""
    low = bed["low"] if bed["low"] > 0 else -ROCK_ROOT
    middle = Vector((*bed["middle"], (low + bed["high"]) / 2))
    radii = (*bed["radii"], 1.0)
    planes = []
    for azimuth, elevation, reach in bed["cuts"]:
        normal = direction(azimuth, elevation)
        support = sum(abs(radii[axis] * normal[axis]) ** 1.5 for axis in range(2)) ** (1 / 1.5)
        planes.append((normal, normal.dot(middle) + support * reach))
    sides = len(planes)
    planes.append((up, up.dot(Vector((*bed["middle"], bed["high"])))))
    planes.append((-up, -up.dot(Vector((*bed["middle"], low)))))
    corners, loops = polyhedron(planes)
    used = unique(corner for loop in loops if loop for corner in loop)
    for azimuth, elevation, depth in bed.get("chips", ()):
        normal = direction(azimuth, elevation)
        planes.append((normal, max(normal.dot(corners[corner]) for corner in used) - depth))
    return planes, sides


def banded(polygons, up, bands):
    """Paints the polygons in bands along `up`: each band (colour, height
    where the next one starts) multiplies the light the polygons carry."""
    painted = []
    start = None
    for colour, end in bands:
        part = polygons
        if start is not None:
            part = [clip(polygon, -up, -start, blend=blend_point) for polygon in part]
        if end is not None:
            part = [clip(polygon, up, end, blend=blend_point) for polygon in part]
        tint = SANDSTONE[colour]
        for polygon in part:
            if len(polygon) >= 3:
                painted.append([
                    (position, normal, Vector((light.x * tint.x, light.y * tint.y, light.z * tint.z)))
                    for position, normal, light in polygon
                ])
        start = end
    return painted


def groove_wall(bed, below, up, colour):
    """The soft bed under a hard one, weathered back: a wall inside the
    joint, drawn in from the hard bed's outline by its `inset` and from the
    rounded shoulder of the bed below, so it shows only in the joint."""
    planes = []
    for source, inset in ((bed, bed["inset"]), (below, below["radius"] + 0.005)):
        drawn = dict(source)
        drawn["radii"] = tuple(radius - inset for radius in source["radii"])
        drawn["low"], drawn["high"] = bed["low"] - 0.05, bed["low"] + 0.03
        drawn["chips"] = ()
        made, sides = bed_planes(drawn, up)
        planes = made[:sides] + planes + (made[sides:] if source is bed else [])
    sides = len(planes) - 2
    corners, loops = polyhedron(planes)
    normals = {}
    for side in range(sides):
        for corner in loops[side] or []:
            normals[corner] = normals.get(corner, Vector()) + planes[side][0]
    return [
        [(corners[corner], normals[corner].normalized(), colour) for corner in loops[side]]
        for side in range(sides) if loops[side]
    ]


def build_desert_stone(prefix, body, crevices):
    """Rebuilds a desert stone: the hard beds in the body, the grooves
    between them in the crevices."""
    spec = DESERT_STONES[prefix]
    scale = DESERT_SCALES[prefix]
    up = direction(spec["dip"][0], 90 - spec["dip"][1])
    vertex_coloured(body.material_slots[0].material, 0.6)
    vertex_coloured(crevices.material_slots[0].material, 0.6)
    rock, grooves = Model(), Model()
    for below, bed in zip([None] + spec["beds"], spec["beds"]):
        planes, _sides = bed_planes(bed, up)
        polygons = rounded_body(planes, [WHITE] * len(planes), bed["radius"], edge_light=0.05)
        add_polygons(rock, stand(banded(polygons, up, bed["bands"])))
        if "inset" in bed:
            add_polygons(grooves, groove_wall(bed, below, up, SANDSTONE["groove"]))
    report(prefix, rock)
    to_object_space(rock, scale)
    to_object_space(grooves, scale)
    return rock.commit(body) + grooves.commit(crevices)


# ------------------------------------------------------------ stone fence gate
# A ledged and braced plank gate between the stone posts: five boards with
# an arched top, two ledges and a brace that stand proud on both faces, steel
# straps at the hinge and a bolt at the latch. Authored from the hinge at
# the origin along +X, as the game swings the leaf about it.
GATE_LEAF_SLOTS = [
    "Material.Planks",
    "Material.StoneFenceGate.Ledges",
    "Material.FenceGate.Hardware",
]
GATE_BOARDS = [0.5, 0.545, 0.565, 0.545, 0.5]  # Top of each board.
GATE_BOARD_GAP = 0.008
GATE_BOARD_HALF = 0.025
GATE_CLEARANCE = 0.05  # Under the boards, so the leaf swings over the ground.
GATE_LEDGES = (0.16, 0.42)
GATE_LEDGE_HEIGHT = 0.075
GATE_LEDGE_HALF = 0.045


def build_stone_fence_gate_leaf(obj, leaf_end, post_half):
    """Rebuilds the gate leaf, which ends `leaf_end` from the hinge. The
    posts are `post_half` wide about the hinge and the latch."""
    for name in GATE_LEAF_SLOTS:
        if bpy.data.materials.get(name) is None:
            bpy.data.materials.new(name).use_nodes = True
    model = Model()

    def part(faces, slot):
        for face in faces:
            face.material_index = slot

    start = post_half + 0.02
    width = (leaf_end - start - GATE_BOARD_GAP * (len(GATE_BOARDS) - 1)) / len(GATE_BOARDS)
    for index, top in enumerate(GATE_BOARDS):
        low = start + index * (width + GATE_BOARD_GAP)
        part(model.box(
            (low, -GATE_BOARD_HALF, GATE_CLEARANCE), (low + width, GATE_BOARD_HALF, top), 0.018, WHITE, segments=1,
        ), 0)
    # The ledges run from the hinge, inside the post, to just short of the
    # last board's edge.
    for level in GATE_LEDGES:
        part(model.box(
            (0.0, -GATE_LEDGE_HALF, level - GATE_LEDGE_HEIGHT / 2),
            (leaf_end - 0.015, GATE_LEDGE_HALF, level + GATE_LEDGE_HEIGHT / 2), 0.02, WHITE, segments=1,
        ), 1)
    # The brace rises from the hinge side; it is a little thinner than the
    # ledges, so its ends hide in them.
    low = Vector((start + 0.03, 0.0, GATE_LEDGES[0]))
    high = Vector((leaf_end - 0.045, 0.0, GATE_LEDGES[1]))
    along = high - low
    part(model.box(
        (-along.length / 2, -GATE_LEDGE_HALF + 0.004, -0.03), (along.length / 2, GATE_LEDGE_HALF - 0.004, 0.03),
        0.018, WHITE, segments=1,
        matrix=Matrix.Translation((low + high) / 2) @ Matrix.Rotation(-math.atan2(along.z, along.x), 4, "Y"),
    ), 1)
    # Thin steel straps round the ledges by the hinge, and a slide bolt at
    # the latch: small accents, so the leaf stays a wooden one.
    proud = 0.007
    for level in GATE_LEDGES:
        part(model.box(
            (post_half + 0.012, -GATE_LEDGE_HALF - proud, level - 0.024),
            (post_half + 0.15, GATE_LEDGE_HALF + proud, level + 0.024), 0.008, WHITE, segments=1,
        ), 2)
    bolt = (GATE_LEDGES[0] + GATE_LEDGES[1]) / 2 + 0.01
    part(model.box(
        (leaf_end - 0.12, -GATE_BOARD_HALF - 0.016, bolt - 0.02),
        (leaf_end, GATE_BOARD_HALF + 0.016, bolt + 0.02), 0.012, WHITE, segments=1,
    ), 2)

    slots = [face.material_index for face in model.bm.faces]
    triangles = model.commit(obj)
    mesh = obj.data
    mesh.materials.clear()
    for name in GATE_LEAF_SLOTS:
        mesh.materials.append(bpy.data.materials[name])
    mesh.polygons.foreach_set("material_index", slots)
    mesh.color_attributes.remove(mesh.color_attributes["Color"])
    mesh.update()
    return triangles
