"""Twelve garden models redesigned on 2026-12-16, built from scratch.

The pass scripts call the builders here: `party-pass-nature.py` for the two
dead trees, `party-pass-autumn.py` for the maple, `party-pass-harvest.py`
for the mushroom basket, `generate-winter.py` for the berry shrub, and the
others as listed at each section.

They use the pieces of `autumn_props.py` (the folded leaf, the grass blade,
bark with ridges, end grain, moss cushions, bevelled boxes and tubes), so
they read as one family with the autumn props redesigned before them.

Every mesh has one material and vertex colours in `Color`. Units are game
units, Z up, with the default camera at -X, +Y. Nothing is random at run
time: every placement comes from `Random(seed)` or a list below.
"""

import math
from random import Random

import bpy
from mathutils import Vector

import party_style
from autumn_props import (
    ACORN_CAP_COLOUR,
    ACORN_CAP_LIGHT,
    ACORN_NUT_COLOUR,
    ACORN_NUT_LIGHT,
    BARK,
    BARK_RIDGES,
    END_PALE,
    END_RING,
    GRASS_GOLD,
    GRASS_HAY,
    GRASS_PALE,
    LEAF_ROLES,
    SPLIT_FRESH,
    SPLIT_HEART,
    UP,
    Model,
    albedo,
    beam,
    mix,
    moss_cushion,
    smooth,
    surface,
    tone,
)
from touchup_garden import mushroom, vertex_colour


# ---------------------------------------------------------------- materials
def vertex_coloured(material, roughness, double_sided=False):
    """The material takes its colour from the mesh's `Color` attribute."""
    shader = party_style.principled(material)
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
    for node in [node for node in nodes if node.type in ("TEX_IMAGE", "MIX", "MIX_RGB", "MAPPING", "TEX_COORD")]:
        nodes.remove(node)
    base.default_value = (1.0, 1.0, 1.0, 1.0)
    material.diffuse_color = (1.0, 1.0, 1.0, 1.0)
    surface(material, roughness)
    material.use_backface_culling = not double_sided


def only_material(objects, material):
    """Gives every object the one material, and drops the ones left unused."""
    for obj in objects:
        old = [slot.material for slot in obj.material_slots]
        obj.data.materials.clear()
        obj.data.materials.append(material)
        for other in old:
            if other is not None and other != material and other.users == 0:
                bpy.data.materials.remove(other)


def at_origin(obj):
    """The mesh is written in world space, so its object sits at the origin."""
    obj.location = (0.0, 0.0, 0.0)
    obj.rotation_euler = (0.0, 0.0, 0.0)
    obj.rotation_quaternion = (1.0, 0.0, 0.0, 0.0)
    obj.scale = (1.0, 1.0, 1.0)
    return obj


# --------------------------------------------------------------------- bark
def frames(points):
    """A frame (tangent, normal, binormal) at every point of a line, carried
    along it without twist. On an upright line the normal is +X."""
    tangents = []
    for index in range(len(points)):
        a = points[max(0, index - 1)]
        b = points[min(len(points) - 1, index + 1)]
        tangents.append((b - a).normalized())
    reference = Vector((1.0, 0.0, 0.0)) if abs(tangents[0].x) < 0.8 else Vector((0.0, 1.0, 0.0))
    normal = reference
    result = []
    for tangent in tangents:
        normal = (normal - tangent * normal.dot(tangent)).normalized()
        result.append((tangent, normal, tangent.cross(normal).normalized()))
    return result


def bark_skin(model, points, radius_at, segments, seed, bark=BARK, wander=0.07, ridge=0.004, pole=None):
    """Bark over a line of points: one welded skin, so it shades round.

    `radius_at(index, angle)` is the radius of ring `index` at `angle` round
    it. Ridges stand `ridge` proud of the grooves beside them and wander in
    tone along the limb, as on the firewood. `pole` closes the far end in
    one point, for a twig's tip. Returns the faces and the rings of vertices.
    """
    bm = model.bm
    rng = Random(seed)
    points = [Vector(point) for point in points]
    made = []
    tones = []
    for index, (point, (_tangent, normal, binormal)) in enumerate(zip(points, frames(points))):
        ring = []
        row = []
        for column in range(segments):
            angle = math.tau * column / segments
            reach = radius_at(index, angle) + (ridge if column % 2 == 0 else -ridge)
            ring.append(bm.verts.new(point + (normal * math.cos(angle) + binormal * math.sin(angle)) * reach))
            row.append(BARK_RIDGES[column % 2] + rng.uniform(-wander, wander))
        made.append(ring)
        tones.append(row)
    faces = []
    for index in range(len(made) - 1):
        for column in range(segments):
            after = (column + 1) % segments
            corners = ((index, column), (index, after), (index + 1, after), (index + 1, column))
            face = bm.faces.new([made[row][at] for row, at in corners])
            face.smooth = True
            for loop, (row, at) in zip(face.loops, corners):
                loop[model.colour] = (*[min(1.0, c) for c in bark * tones[row][at]], 1.0)
            faces.append(face)
    if pole is not None:
        tip = bm.verts.new(pole)
        last = len(made) - 1
        for column in range(segments):
            after = (column + 1) % segments
            face = bm.faces.new((made[last][column], made[last][after], tip))
            face.smooth = True
            shades = (tones[last][column], tones[last][after], 1.0)
            for loop, shade in zip(face.loops, shades):
                loop[model.colour] = (*[min(1.0, c) for c in bark * shade], 1.0)
            faces.append(face)
    return faces, made


def ring_face(model, lower, upper, colours):
    """Quads (or a fan, when `upper` is one point) between two rings of
    positions, each face with its own corners. `colours` is one colour, or
    one for the lower ring and one for the upper."""
    bm = model.bm
    low, high = colours if isinstance(colours, tuple) else (colours, colours)
    faces = []
    count = len(lower)
    for index in range(count):
        after = (index + 1) % count
        if len(upper) == 1:
            points = [lower[index], lower[after], upper[0]]
            shades = [low, low, high]
        else:
            points = [lower[index], lower[after], upper[after], upper[index]]
            shades = [low, low, high, high]
        if (points[0] - points[1]).length < 1e-7:
            continue
        face = bm.faces.new([bm.verts.new(point) for point in points])
        face.smooth = True
        for loop, shade in zip(face.loops, shades):
            loop[model.colour] = (*[min(1.0, c) for c in shade], 1.0)
        faces.append(face)
    return faces


def face_out(faces, direction_at):
    """Turns each face to front `direction_at(face centre)`."""
    for face in faces:
        face.normal_update()
        if face.normal.dot(direction_at(face.calc_center_median())) < 0:
            face.normal_flip()


def cut_end(model, rim, out, bark=BARK, bevel=0.014, bands=None):
    """A sawn end inside the ring of positions `rim`: a bevelled bark edge,
    then pale end grain with caramel rings round the heart.

    `bands` are (share of the radius, colour) from the bark in.
    """
    bands = bands or [(0.72, END_PALE), (0.6, END_RING), (0.3, END_PALE * 0.98)]
    out = Vector(out).normalized()
    centre = sum(rim, Vector()) / len(rim)
    rings = [list(rim), [centre + (point - centre) * 0.93 + out * bevel for point in rim]]
    colours = [bark * 0.78]
    for share, colour in bands:
        rings.append([centre + (point - centre) * share + out * bevel for point in rim])
        colours.append(colour)
    faces = []
    for lower, upper, colour in zip(rings, rings[1:], colours):
        faces += ring_face(model, lower, upper, colour)
    faces += ring_face(model, rings[-1], [centre + out * bevel], END_RING * 0.95)
    face_out(faces, lambda _centre: out)
    return faces


def broken_end(model, rim, out, radius, teeth, seed, bark=BARK):
    """A limb snapped off: the bark runs on into uneven teeth and the pale
    wood inside is torn into a hollow.

    `teeth` are the heights of the teeth, as shares of `radius`, spread
    round the rim.
    """
    rng = Random(seed)
    out = Vector(out).normalized()
    centre = sum(rim, Vector()) / len(rim)
    count = len(rim)
    crest = []
    for index, point in enumerate(rim):
        at = index / count * len(teeth)
        low = int(at) % len(teeth)
        height = mix(teeth[low], teeth[(low + 1) % len(teeth)], smooth(at - int(at)))
        crest.append(centre + (point - centre) * 0.92 + out * radius * height)
    lip = []
    for point in crest:
        rise = (point - centre).dot(out)
        lip.append(centre + (point - centre - out * rise) * 0.7 + out * (rise - radius * 0.08))
    faces = ring_face(model, rim, crest, (bark * 0.9, bark * 1.02))
    faces += ring_face(model, crest, lip, (SPLIT_FRESH * 0.96, SPLIT_FRESH))
    face_out(faces, lambda place: place - centre - out * (place - centre).dot(out) + out * 0.02)
    heart = centre + out * radius * (min(teeth) - 0.12)
    inner = ring_face(model, lip, [heart], (SPLIT_FRESH * rng.uniform(0.94, 1.0), SPLIT_HEART * 0.9))
    face_out(inner, lambda _place: out)
    return faces + inner


# =============================================================== dead trees
# The stump: a low sawn stump on spreading roots. The tree broke over as it
# was felled, so a ridge of splinters stands along the far edge of the cut.
STUMP_SEGMENTS = 32
STUMP_TOP = 0.36
STUMP_TILT = (0.07, -0.05)  # The cut rises toward +X and falls toward +Y.
STUMP_LEVELS = [0.0, 0.025, 0.07, 0.125, 0.19, 0.27, 0.335]
# Roots: (direction in degrees from +X, reach beyond the trunk, half width in radians).
STUMP_ROOTS = [
    (123.75, 0.14, 0.36),
    (202.5, 0.17, 0.34),
    (264.375, 0.115, 0.36),
    (326.25, 0.16, 0.34),
    (45.0, 0.125, 0.36),
]
STUMP_ROOT_TOP = 0.225
STUMP_REACH = 0.43
STUMP_HIGH = 0.65
# The ridge of splinters along the far rim: (direction in degrees, height).
# Uneven teeth round one tall one, so it never reads as a pair of ears.
STUMP_RIDGE = [
    (-102, 0.0), (-88, 0.09), (-76, 0.04), (-63, 0.195), (-41, 0.235), (-29, 0.1),
    (-15, 0.15), (-3, 0.13), (9, 0.045), (21, 0.0),
]
STUMP_RIDGE_SPLIT = 5  # The first mesh ends and the second starts at this station.


def stump_trunk(angle, z):
    """Radius of the stump's trunk, without its roots."""
    wobble = 1 + 0.05 * math.sin(3 * angle + 0.4) + 0.03 * math.sin(5 * angle)
    return (0.192 + 0.05 * math.exp(-z / 0.09)) * wobble


def stump_radius(angle, z):
    radius = stump_trunk(angle, z)
    # A root is a round knee: it keeps its reach low down, ends in a blunt
    # toe and is as wide as two or three bark ridges.
    rise = max(0.0, 1 - (z / STUMP_ROOT_TOP) ** 1.2) ** (1 / 1.2)
    for direction, reach, width in STUMP_ROOTS:
        away = (angle - math.radians(direction) + math.pi) % math.tau - math.pi
        radius += reach * math.exp(-((away / width) ** 4)) * rise
    # The foot tucks under a little, so a root is round where it enters the ground.
    return radius * (0.94 if z < 0.01 else 1.0)


def stump_cut(x, y):
    """Height of the sawn face."""
    return STUMP_TOP + STUMP_TILT[0] * x + STUMP_TILT[1] * y


def splinter_ridge(model, stations, seed):
    """A jagged wall of splinters along the stump's rim: bark outside, torn
    pale wood inside and on top. `stations` are (degrees, height)."""
    rng = Random(seed)
    rings = []
    for degrees, height in stations:
        angle = math.radians(degrees)
        outward = Vector((math.cos(angle), math.sin(angle), 0.0))
        rim = stump_trunk(angle, STUMP_TOP)
        thick = 0.05 + 0.1 * height + rng.uniform(0.0, 0.012)
        lean = 0.012 + 0.07 * height + rng.uniform(-0.006, 0.006)

        def place(reach, lift):
            point = outward * reach
            point.z = stump_cut(point.x, point.y) + lift
            return point

        rings.append([
            place(rim - thick, -0.04),
            place(rim - 0.004, -0.04),
            place(rim - 0.004 - lean * 0.35, height * 0.55),
            place(rim - 0.012 - lean, height + 0.012),
            place(rim - 0.046 - lean, height),
            place(rim - thick - lean * 0.2, height * 0.4),
        ])
    bands, caps, _made = model.rings(rings, cap_start=True, cap_end=True)
    faces = [face for band in bands for face in band] + caps
    middle = sum((point for ring in rings for point in ring), Vector()) / (len(rings) * 6)
    inside = Vector((middle.x, middle.y, 0.0)).normalized()
    fresh = SPLIT_FRESH * 1.02
    for face in faces:
        face.normal_update()
        bark_side = face.normal.dot(inside) > 0.35 and face.normal.z < 0.5
        for loop in face.loops:
            lift = loop.vert.co.z - stump_cut(loop.vert.co.x, loop.vert.co.y)
            share = smooth(lift / 0.2)
            colour = BARK * mix(0.86, 1.0, share) if bark_side else mix(SPLIT_HEART * 0.96, fresh, share)
            loop[model.colour] = (*[min(1.0, c) for c in colour], 1.0)
    return faces


FUNGUS_CAP = tone("conker", 0.86)
FUNGUS_BAND = albedo("nut_caramel")
# Warm enough to stay cream under the shade veil, where plain cream turns lilac.
FUNGUS_RIM = mix(albedo("cream"), albedo("end_grain"), 0.4)
FUNGUS_UNDER = mix(albedo("cream"), albedo("end_grain"), 0.6) * 0.95


def bracket(model, foot, outward, radius, thick, seed):
    """A bracket fungus: a shelf growing level out of the bark at `foot`."""
    rng = Random(seed)
    outward = Vector((outward.x, outward.y, 0.0)).normalized()
    root = Vector(foot) - outward * radius * 0.28
    faces = model.blob(
        root, (radius, radius * rng.uniform(1.12, 1.3), thick), FUNGUS_CAP, segments=10, rings=5,
        matrix=outward.to_track_quat("X", "Z").to_matrix(),
        shape=lambda direction: 1.0 + 0.07 * math.sin(4 * math.atan2(direction.y, direction.x) + seed),
    )

    def shade(co):
        offset = co - root
        if offset.z < -thick * 0.25:
            return FUNGUS_UNDER
        share = Vector((offset.x, offset.y, 0.0)).length / (radius * 1.1)
        if share > 0.9:
            return FUNGUS_RIM
        return mix(FUNGUS_CAP, FUNGUS_BAND, smooth((share - 0.3) / 0.45))

    model.paint_verts(faces, shade)
    return faces


def build_dead_tree_stump(trunk, splinters, shards, stub, material):
    vertex_coloured(material, 0.6)
    only_material((trunk, splinters, shards, stub), material)
    segments = STUMP_SEGMENTS
    # ---- trunk: bark on spreading roots, sawn off level.
    model = Model()
    points = [Vector((0.0, 0.0, z)) for z in STUMP_LEVELS] + [Vector((0.0, 0.0, STUMP_TOP))]

    def radius_at(index, angle):
        return stump_radius(angle, points[index].z)

    _faces, made = bark_skin(model, points, radius_at, segments, seed=3)
    # The top ring follows the tilted cut.
    for vert in made[-1]:
        vert.co.z = stump_cut(vert.co.x, vert.co.y)
    rim = [vert.co.copy() for vert in made[-1]]
    cut_end(
        model, rim, (-STUMP_TILT[0], -STUMP_TILT[1], 1.0),
        bands=[
            (0.78, END_PALE), (0.69, END_RING), (0.52, END_PALE * 0.98), (0.44, END_RING),
            (0.2, END_PALE * 0.96),
        ],
    )
    # Bracket fungi up the side the camera sees, and one round the back.
    for index, (degrees, z, radius, thick) in enumerate([
        (152, 0.165, 0.1, 0.034), (178, 0.255, 0.082, 0.03), (126, 0.27, 0.07, 0.028),
        (20, 0.2, 0.085, 0.03),
    ]):
        angle = math.radians(degrees)
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        bracket(model, out * stump_radius(angle, z) + UP * z, out, radius, thick, seed=index + 1)
    # Moss: on two roots, and over the near edge of the cut.
    for degrees, z, radii, tilt, turn in [
        (STUMP_ROOTS[1][0] + 8, 0.1, (0.085, 0.07, 0.03), 1.1, 0.7),
        (STUMP_ROOTS[2][0] + 30, 0.12, (0.07, 0.085, 0.028), 0.8, 1.3),
    ]:
        angle = math.radians(degrees)
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        normal = (out + UP * tilt).normalized()
        moss_cushion(
            model, out * (stump_radius(angle, z) - 0.012) + UP * z, radii,
            matrix=normal.to_track_quat("Z", "Y").to_matrix(), normal=normal, turn=turn,
        )
    edge = math.radians(95)
    out = Vector((math.cos(edge), math.sin(edge), 0.0))
    place = out * (stump_trunk(edge, STUMP_TOP) * 0.9)
    place.z = stump_cut(place.x, place.y) + 0.004
    normal = (out * 0.5 + UP).normalized()
    moss_cushion(
        model, place, (0.075, 0.1, 0.03), matrix=normal.to_track_quat("Z", "Y").to_matrix(),
        normal=normal, turn=2.1,
    )
    model.settle()
    total = model.commit(at_origin(trunk))

    # ---- the ridge of splinters along the far rim, in two meshes.
    split = STUMP_RIDGE_SPLIT
    for obj, stations, seed in ((splinters, STUMP_RIDGE[: split + 1], 21), (shards, STUMP_RIDGE[split:], 22)):
        model = Model()
        splinter_ridge(model, stations, seed)
        total += model.commit(at_origin(obj))

    # ---- a sawn branch stub, low on the far side.
    model = Model()
    angle = math.radians(-128)
    outward = Vector((math.cos(angle), math.sin(angle), 0.0))
    start = outward * (stump_trunk(angle, 0.2) - 0.06) + UP * 0.2
    aim = (outward + UP * 0.55).normalized()
    line = [start, start + aim * 0.075, start + aim * 0.15]
    _faces, made = bark_skin(model, line, lambda index, _angle: (0.068, 0.058, 0.054)[index], 12, seed=9, ridge=0.0)
    cut_end(model, [vert.co.copy() for vert in made[-1]], aim, bevel=0.01, bands=[(0.42, END_PALE)])
    total += model.commit(at_origin(stub))

    parts = (trunk, splinters, shards, stub)
    low = min(v.co.z for obj in parts for v in obj.data.vertices)
    reach = max(math.hypot(v.co.x, v.co.y) for obj in parts for v in obj.data.vertices)
    high = max(v.co.z for obj in parts for v in obj.data.vertices)
    if reach > STUMP_REACH or high > STUMP_HIGH or low < -1e-6:
        raise RuntimeError(f"DeadTreeStump: reaches {reach:.3f}, stands {high:.3f}, from {low:.4f}")
    return total


# The tall dead tree: a leaning trunk on roots, snapped off at the top, with
# two limbs that fork out of it and fork again into bare twigs.
TALL_TRUNK = ((0.0, 0.0, 0.0), (0.03, 0.0, 0.95), (0.13, 0.03, 1.615))
TALL_LEVELS = [0.0, 0.012, 0.035, 0.065, 0.1, 0.16, 0.26, 0.4, 0.55, 0.7, 0.85, 1.0]
TALL_SEGMENTS = 18
# (share of the trunk line, radius)
TALL_TAPER = [(0.0, 0.2), (0.08, 0.165), (0.3, 0.146), (0.55, 0.124), (0.8, 0.1), (1.0, 0.086)]
TALL_ROOTS = [(110, 0.135, 0.4), (190, 0.16, 0.38), (270, 0.11, 0.42), (340, 0.15, 0.38), (40, 0.105, 0.4)]
TALL_ROOT_TOP = 0.3
TALL_REACH = 0.51  # At the entity's 0.92: 0.47, inside the tile.
TALL_HIGH = 1.82
# Limbs: name -> (parent, share of the parent's line it starts at, control,
# end, radius at each end, how it ends). A twig tapers to a rounded tip.
TALL_LIMBS = {
    "LeftBranch": ("Trunk", 0.455, (-0.2, 0.06, 0.96), (-0.37, 0.09, 1.16), (0.098, 0.066), "open"),
    "LeftSubBranch": ("LeftBranch", 0.7, (-0.41, 0.01, 1.26), (-0.45, -0.06, 1.48), (0.06, 0.027), "twig"),
    "LeftTip": ("LeftBranch", 1.0, (-0.37, 0.15, 1.38), (-0.29, 0.2, 1.62), (0.066, 0.027), "twig"),
    "RightBranch": ("Trunk", 0.615, (0.26, 0.1, 1.2), (0.4, 0.16, 1.31), (0.088, 0.062), "open"),
    "RightSubBranch": ("RightBranch", 0.72, (0.43, 0.13, 1.47), (0.44, 0.12, 1.66), (0.056, 0.027), "twig"),
    "RightTip": ("RightBranch", 1.0, (0.44, 0.24, 1.37), (0.44, 0.31, 1.44), (0.062, 0.046), "broken"),
}
# Snapped twigs on the trunk: (share of the trunk line, degrees, length, radius).
TALL_STUBS = [(0.3, 215, 0.1, 0.045), (0.5, 40, 0.085, 0.04), (0.8, 240, 0.09, 0.036)]


def curve(start, control, end, t):
    start, control, end = Vector(start), Vector(control), Vector(end)
    return start * (1 - t) ** 2 + control * 2 * t * (1 - t) + end * t * t


def along(table, t):
    """A value from a table of (share, value), blended between its rows."""
    for (t0, v0), (t1, v1) in zip(table, table[1:]):
        if t <= t1:
            return mix(v0, v1, (t - t0) / (t1 - t0))
    return table[-1][1]


def tall_line(name, t):
    """A point on the middle line of the trunk or of a limb."""
    if name == "Trunk":
        return curve(*TALL_TRUNK, t)
    parent, share, control, end, _radii, _finish = TALL_LIMBS[name]
    return curve(tall_line(parent, share), control, end, t)


def tall_radius(share, angle):
    """Radius of the trunk at a share of its line, roots and all."""
    z = tall_line("Trunk", share).z
    radius = along(TALL_TAPER, share)
    rise = max(0.0, 1 - (z / TALL_ROOT_TOP) ** 1.2) ** (1 / 1.2)
    for direction, reach, width in TALL_ROOTS:
        away = (angle - math.radians(direction) + math.pi) % math.tau - math.pi
        radius += reach * math.exp(-((away / width) ** 4)) * rise
    wobble = 1 + 0.04 * math.sin(3 * angle + 0.4 + z * 2.0) + 0.025 * math.sin(5 * angle + z)
    return radius * wobble


def twig_skin(model, points, wide, narrow, seed, finish, segments=8):
    """Bark over a limb's line. It starts a little wider than it runs on, so
    it grows out of its parent without a step. A "twig" ends in a rounded
    tip, a "broken" limb in a snapped end, an "open" one inside a child."""
    points = list(points)
    steps = len(points) - 1
    heading = (points[-1] - points[-2]).normalized()

    def radius_at(index, _angle):
        t = index / steps
        return mix(wide, narrow, t) * (1 + 0.32 * (1 - t) ** 3)

    pole = points[-1] + heading * narrow * 0.9 if finish == "twig" else None
    if finish == "twig":
        # The last ring pulls in, so the tip is round and not a cone.
        points.append(points[-1] + heading * narrow * 0.55)
        steps_all = steps + 1

        def radius_at(index, _angle, inner=radius_at):  # noqa: F811
            return narrow * 0.7 if index == steps_all else inner(index, _angle)

    _faces, made = bark_skin(model, points, radius_at, segments, seed, ridge=0.002, pole=pole)
    if finish == "broken":
        rim = [vert.co.copy() for vert in made[-1]]
        broken_end(model, rim, heading, narrow, [0.4, 1.9, 0.2, 1.2], seed)


def limb(model, name, seed, steps=6):
    """One limb of the tall tree, from inside its parent to its end."""
    _parent, _share, _control, _end, (wide, narrow), finish = TALL_LIMBS[name]
    twig_skin(model, [tall_line(name, step / steps) for step in range(steps + 1)], wide, narrow, seed, finish)


def build_dead_tree_tall(objects, material):
    """`objects` maps "Trunk" and each limb's name to its object."""
    vertex_coloured(material, 0.6)
    only_material(objects.values(), material)
    total = 0
    # ---- trunk
    model = Model()
    points = [tall_line("Trunk", t) for t in TALL_LEVELS]

    def radius_at(index, angle):
        return tall_radius(TALL_LEVELS[index], angle) * (0.94 if index == 0 else 1.0)

    _faces, made = bark_skin(model, points, radius_at, TALL_SEGMENTS, seed=5)
    # The ground ring lies flat, whatever the lean.
    for vert in made[0]:
        vert.co.z = 0.0
    heading = (points[-1] - points[-2]).normalized()
    rim = [vert.co.copy() for vert in made[-1]]
    broken_end(model, rim, heading, TALL_TAPER[-1][1], [1.1, 0.35, 2.3, 0.8, 0.2, 1.5, 0.45], seed=6)
    # Snapped twigs.
    for index, (share, degrees, length, radius) in enumerate(TALL_STUBS):
        angle = math.radians(degrees)
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        aim = (out + UP * 0.7).normalized()
        start = tall_line("Trunk", share) + out * (tall_radius(share, angle) - 0.05)
        line = [start, start + aim * (0.05 + length * 0.5), start + aim * (0.05 + length)]
        _faces, stub = bark_skin(
            model, line, lambda at, _angle, radius=radius: radius * (1.25, 1.0, 0.9)[at], 8,
            seed=40 + index, ridge=0.0,
        )
        broken_end(model, [vert.co.copy() for vert in stub[-1]], aim, radius, [0.4, 1.3, 0.2, 0.9], 50 + index)
    # Two bracket fungi and a moss cushion low on the trunk.
    for index, (share, degrees, radius, thick) in enumerate([(0.2, 150, 0.085, 0.03), (0.27, 178, 0.07, 0.028)]):
        angle = math.radians(degrees)
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        bracket(model, tall_line("Trunk", share) + out * tall_radius(share, angle), out, radius, thick, seed=index + 6)
    for degrees, share, radii, turn in [
        (TALL_ROOTS[0][0] + 4, 0.085, (0.08, 0.07, 0.03), 0.4),
        (TALL_ROOTS[3][0] - 8, 0.07, (0.07, 0.08, 0.028), 1.9),
    ]:
        angle = math.radians(degrees)
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        normal = (out + UP * 1.0).normalized()
        foot = tall_line("Trunk", share)
        moss_cushion(
            model, Vector((foot.x, foot.y, foot.z)) + out * (tall_radius(share, angle) - 0.012), radii,
            matrix=normal.to_track_quat("Z", "Y").to_matrix(), normal=normal, turn=turn,
        )
    model.settle()
    total += model.commit(at_origin(objects["Trunk"]))
    # ---- limbs
    for index, name in enumerate(TALL_LIMBS):
        model = Model()
        limb(model, name, seed=60 + index)
        total += model.commit(at_origin(objects[name]))
    parts = list(objects.values())
    low = min(v.co.z for obj in parts for v in obj.data.vertices)
    reach = max(max(abs(v.co.x), abs(v.co.y)) for obj in parts for v in obj.data.vertices)
    high = max(v.co.z for obj in parts for v in obj.data.vertices)
    if reach > TALL_REACH or high > TALL_HIGH or low < -1e-6:
        raise RuntimeError(f"DeadTreeTall: reaches {reach:.3f}, stands {high:.3f}, from {low:.4f}")
    return total


# ----------------------------------------------------------- seasonal maple
# A short trunk that forks low into three boughs and a leader. The crown is
# layered: a wide flat pad of leaves round the end of each bough and its
# twig, at five heights. The pads are not welded together. The game reads
# each as a place to grow leaf bunches (scene/foliageClusters.ts) and takes
# anything of fewer than 24 vertices for a loose leaf of the nearest pad,
# so a pad keeps more than that and a leaf fewer.
MAPLE_REACH = 0.445  # Half the 0.9 hitbox, less a hair.
MAPLE_HIGH = 1.8
MAPLE_TRUNK = ((0.0, 0.0, 0.0), (0.035, -0.02, 0.3), (0.0, 0.0, 0.6))
MAPLE_LEVELS = [0.0, 0.035, 0.09, 0.18, 0.34, 0.55, 0.76, 0.92, 1.0]
MAPLE_SEGMENTS = 12
# (share of the trunk line, radius): it swells again into the fork.
MAPLE_TAPER = [(0.0, 0.112), (0.12, 0.098), (0.45, 0.086), (0.8, 0.09), (1.0, 0.098)]
MAPLE_ROOTS = [(95, 0.06, 0.44), (215, 0.07, 0.42), (335, 0.062, 0.44)]
MAPLE_ROOT_TOP = 0.2


def polar(degrees, reach, z):
    angle = math.radians(degrees)
    return (math.cos(angle) * reach, math.sin(angle) * reach, z)


# name -> (parent, share of the parent's line it starts at, control, end,
# radius at each end). Every limb ends in a rounded tip inside a mass.
MAPLE_LIMBS = {
    "North": ("Trunk", 0.86, polar(100, 0.2, 0.72), polar(100, 0.18, 1.08), (0.06, 0.026)),
    "West": ("Trunk", 0.82, polar(220, 0.215, 0.68), polar(222, 0.18, 1.02), (0.062, 0.026)),
    "East": ("Trunk", 0.9, polar(340, 0.2, 0.76), polar(338, 0.18, 1.15), (0.058, 0.026)),
    "Leader": ("Trunk", 0.96, (0.04, 0.05, 0.95), (0.02, 0.0, 1.31), (0.066, 0.027)),
    "Top": ("Leader", 0.6, (-0.08, 0.06, 1.34), (-0.05, 0.06, 1.52), (0.034, 0.019)),
    "NorthTwig": ("North", 0.5, polar(80, 0.3, 0.92), polar(72, 0.29, 1.07), (0.032, 0.018)),
    "WestTwig": ("West", 0.55, polar(246, 0.3, 0.88), polar(252, 0.29, 1.02), (0.032, 0.018)),
    "EastTwig": ("East", 0.5, polar(316, 0.3, 0.96), polar(310, 0.28, 1.14), (0.03, 0.018)),
    "LeaderTwig": ("Leader", 0.5, (0.16, -0.08, 1.2), (0.16, -0.1, 1.31), (0.03, 0.018)),
    "WestSpur": ("West", 0.78, polar(205, 0.13, 1.0), polar(196, 0.1, 1.1), (0.026, 0.016)),
    "EastSpur": ("East", 0.72, polar(4, 0.25, 1.07), polar(12, 0.27, 1.19), (0.026, 0.016)),
}
# Stage -> the pads of leaves: (bough it sits on, offset of its middle from
# the bough's end, radii). A pad covers the ends of its bough and twig. The
# crown thins by shrinking each pad in place. The last leaves are three
# tufts, each over the two tips of a low bough, under six bare tips.
MAPLE_MASSES = {
    "Full": [
        ("North", (0.035, 0.035, 0.0), (0.25, 0.25, 0.17)),
        ("West", (-0.02, -0.035, 0.0), (0.255, 0.255, 0.175)),
        ("East", (0.02, -0.035, 0.0), (0.245, 0.245, 0.17)),
        ("Leader", (0.04, -0.03, 0.0), (0.29, 0.29, 0.17)),
        ("Top", (0.0, 0.0, 0.0), (0.2, 0.2, 0.14)),
    ],
    "Thinning": [
        ("North", (0.035, 0.035, 0.0), (0.205, 0.205, 0.14)),
        ("West", (-0.02, -0.035, 0.0), (0.21, 0.21, 0.145)),
        ("East", (0.02, -0.035, 0.0), (0.2, 0.2, 0.14)),
        ("Leader", (0.04, -0.03, 0.0), (0.235, 0.235, 0.14)),
        ("Top", (0.0, 0.0, 0.0), (0.165, 0.165, 0.115)),
    ],
    "Sparse": [
        ("North", (0.06, 0.05, 0.0), (0.115, 0.115, 0.085)),
        ("West", (0.02, 0.045, 0.04), (0.1, 0.1, 0.08)),
        ("East", (0.048, 0.062, 0.03), (0.105, 0.105, 0.08)),
    ],
}
# Stage -> segments and rings of a pad, the loose leaves at its outline and
# how high on it they may sit (-1 underneath, 1 on top). A full pad has
# them round its rim. A last tuft is more leaves than pad. The game
# measures a pad together with the loose leaves nearest to it.
MAPLE_MASS_DETAIL = {
    "Full": (14, 7, 4, (-0.05, 0.5)),
    "Thinning": (12, 6, 3, (-0.05, 0.5)),
    "Sparse": (10, 5, 7, (-0.35, 0.95)),
}
MAPLE_LEAF = 0.15
# A five-point leaf, root to tip: (along, half width) of each point down one
# side. Points and notches alternate.
MAPLE_LEAF_SIDE = [(0.13, 0.4), (0.3, 0.2), (0.6, 0.52), (0.58, 0.16)]


def maple_line(name, t):
    """A point on the middle line of the trunk or of a limb."""
    if name == "Trunk":
        return curve(*MAPLE_TRUNK, t)
    parent, share, control, end, _radii = MAPLE_LIMBS[name]
    return curve(maple_line(parent, share), control, end, t)


def maple_radius(share, angle):
    """Radius of the trunk at a share of its line, with its root flare."""
    z = maple_line("Trunk", share).z
    radius = along(MAPLE_TAPER, share)
    rise = max(0.0, 1 - (z / MAPLE_ROOT_TOP) ** 1.2) ** (1 / 1.2)
    for direction, reach, width in MAPLE_ROOTS:
        away = (angle - math.radians(direction) + math.pi) % math.tau - math.pi
        radius += reach * math.exp(-((away / width) ** 4)) * rise
    return radius * (1 + 0.035 * math.sin(3 * angle + 0.9 + z * 3.0))


def maple_mass_shape(turn):
    """A pad is a dome, flat underneath, that swells a little in three places."""
    def shape(direction):
        under = max(0.0, -direction.z)
        swell = math.sin(3 * math.atan2(direction.y, direction.x) + turn) * (1 - direction.z * direction.z)
        return (1 - 0.45 * under * under) * (1 + 0.045 * swell)
    return shape


def maple_leaf(model, root, heading, out, length):
    """A five-point leaf with a front and a back. The game colours it by
    its height, so it carries no colour of its own."""
    bm = model.bm
    across = out.cross(heading).normalized()
    rim = [(0.0, 0.0)]
    rim += [(t, -side) for t, side in MAPLE_LEAF_SIDE]
    rim += [(1.0, 0.0)]
    rim += [(t, side) for t, side in reversed(MAPLE_LEAF_SIDE)]
    # One closed skin: front and back share the rim, so the game can thin
    # the leaf out with distance like any solid.
    verts = []
    for t, side in rim:
        lift = 0.05 * (abs(side) + (0.5 if t == 1.0 else 0.0)) - 0.03
        verts.append(bm.verts.new(root + (heading * t + across * side + out * lift) * length))
        model.normals[verts[-1]] = out
    faces = []
    for facing in (1.0, -1.0):
        rib = bm.verts.new(root + (heading * 0.44 + out * (0.03 + 0.055 * facing)) * length)
        model.normals[rib] = out * facing
        for index in range(len(verts)):
            pair = (verts[index], verts[(index + 1) % len(verts)])
            faces.append(bm.faces.new((rib, *(pair if facing > 0 else reversed(pair)))))
    return model.paint(faces, Vector((1.0, 1.0, 1.0)))


def maple_stage(model, stage):
    """The pads of one stage and the leaves at their outline."""
    segments, rings, loose, band = MAPLE_MASS_DETAIL[stage]
    masses = []
    for index, (name, offset, radii) in enumerate(MAPLE_MASSES[stage]):
        centre = maple_line(name, 1.0) + Vector(offset)
        shape = maple_mass_shape(index * 1.7)
        model.blob(centre, radii, Vector((1.0, 1.0, 1.0)), segments=segments, rings=rings, shape=shape)
        masses.append((centre, Vector(radii), shape))

    def inside(point, skip, grow=1.0):
        for index, (centre, radii, _shape) in enumerate(masses):
            offset = point - centre
            if index != skip and Vector((offset.x / radii.x, offset.y / radii.y, offset.z / radii.z)).length < grow:
                return True
        return False

    rng = Random(len(stage) * 7 + 3)
    for index, (centre, radii, shape) in enumerate(masses):
        placed = 0
        tries = 0
        while placed < loose and tries < 200:
            tries += 1
            azimuth = rng.uniform(0.0, math.tau)
            rise = rng.uniform(*band)
            direction = Vector((math.cos(azimuth) * math.sqrt(1 - rise * rise), math.sin(azimuth) * math.sqrt(1 - rise * rise), rise))
            reach = shape(direction)
            point = centre + Vector((direction.x * radii.x, direction.y * radii.y, direction.z * radii.z)) * reach
            out = Vector((direction.x / radii.x, direction.y / radii.y, direction.z / radii.z)).normalized()
            down = (-UP - out * (-UP).dot(out)).normalized()
            turn = rng.uniform(-0.9, 0.9)
            heading = (down * math.cos(turn) + out.cross(down) * math.sin(turn)).normalized()
            # The tip lifts off the pad, so the points stand in its outline.
            lifted = (heading * math.cos(0.5) + out * math.sin(0.5)).normalized()
            face = (out * math.cos(0.5) - heading * math.sin(0.5)).normalized()
            length = MAPLE_LEAF * rng.uniform(0.9, 1.1)
            tip = point + lifted * length
            if inside(point, index, 1.12) or inside(tip, index, 1.05):
                continue
            if max(abs(tip.x), abs(tip.y)) + 0.52 * length > MAPLE_REACH or tip.z + 0.1 > MAPLE_HIGH:
                continue
            maple_leaf(model, point - out * 0.012, lifted, face, length)
            placed += 1


def build_seasonal_maple(wood, stages, wood_material):
    """`stages` maps "Full", "Thinning" and "Sparse" to their objects."""
    vertex_coloured(wood_material, 0.6)
    total = 0
    model = Model()
    points = [maple_line("Trunk", t) for t in MAPLE_LEVELS]
    top = points[-1] + UP * 0.05
    _faces, made = bark_skin(
        model, points, lambda index, angle: maple_radius(MAPLE_LEVELS[index], angle) * (0.94 if index == 0 else 1.0),
        MAPLE_SEGMENTS, seed=21, ridge=0.003, pole=top,
    )
    for vert in made[0]:
        vert.co.z = 0.0
    for index, (name, (_parent, _share, _control, _end, (wide, narrow))) in enumerate(MAPLE_LIMBS.items()):
        twig = name == "Top" or name.endswith(("Twig", "Spur"))
        steps = 3 if twig else 5
        twig_skin(
            model, [maple_line(name, step / steps) for step in range(steps + 1)], wide, narrow,
            seed=70 + index, finish="twig", segments=5 if twig else 8,
        )
    model.settle()
    total += model.commit(at_origin(wood))
    for stage, obj in stages.items():
        model = Model()
        maple_stage(model, stage)
        total += model.commit(at_origin(obj))
        # The game writes the season's colours itself.
        for attribute in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attribute)
    parts = [wood, *stages.values()]
    low = min(v.co.z for part in parts for v in part.data.vertices)
    reach = max(max(abs(v.co.x), abs(v.co.y)) for part in parts for v in part.data.vertices)
    high = max(v.co.z for part in parts for v in part.data.vertices)
    if reach > MAPLE_REACH or high > MAPLE_HIGH or low < -1e-6:
        raise RuntimeError(f"SeasonalMaple: reaches {reach:.3f}, stands {high:.3f}, from {low:.4f}")
    return total


# -------------------------------------------------- woodland mushroom basket
# A low round wicker basket, full: a bed of autumn leaves with picked
# mushrooms lying on it in a heap, under a hoop handle.
BASKET_STAKES = 16
BASKET_ROWS = 5
BASKET_FOOT = 0.24  # Radius at the ground.
BASKET_RIM = 0.315  # Radius of the wall at the rim.
BASKET_WALL = (0.03, 0.2)  # The weave starts and ends at these heights.
BASKET_WEAVE = 0.016  # A weaver stands this far out where it passes a stake.
BASKET_BORDER = 0.024
BASKET_BED = 0.165  # The leaves lie this high at the wall.
BASKET_HANDLE = 0.62  # Top of the hoop, where the game picks the basket.
BASKET_REACH = 0.44
BASKET_HIGH = 0.65
WICKER = mix(albedo("hay"), albedo("nut_caramel"), 0.4)
WICKER_STAKE = mix(albedo("nut_caramel"), albedo("timber_dark"), 0.55) * 0.8
BASKET_BED_COLOUR = mix(albedo("autumn_amber"), albedo("leaf_pile"), 0.5) * 0.92
WICKER_BORDER = mix(albedo("nut_caramel"), albedo("timber_light"), 0.5)
# Mushrooms: foot of the stem, the way the stem points, stem length, cap
# radius, cap form (touchup_garden.CAPS), cap colour, segments. With the
# camera at -X, +Y, a stem that points away from it shows the gills.
BASKET_MUSHROOMS = [
    ((0.1, -0.06, 0.2), (-0.75, 0.25, 0.42), 0.2, 0.125, "dome", "conker", 20),
    ((0.04, -0.07, 0.195), (0.5, -0.55, 0.65), 0.16, 0.115, "open", "nut_caramel", 20),
    ((0.08, 0.1, 0.2), (0.5, 0.45, 0.6), 0.14, 0.1, "dome", "nut_caramel", 16),
    ((-0.16, 0.12, 0.17), (-0.15, 0.1, 1.0), 0.09, 0.07, "young", "cream", 12),
    ((-0.17, -0.1, 0.18), (-0.4, -0.3, 0.85), 0.08, 0.065, "young", "conker", 12),
    ((-0.03, 0.2, 0.2), (0.3, 0.75, 0.45), 0.1, 0.075, "open", "cream", 14),
]
# Leaves of the bed: degrees round the basket, how far out the root lies,
# length, role, how far the tip droops (over the rim when it reaches it).
BASKET_LEAVES = [
    (8, 0.09, 0.19, 0, 0.0), (38, 0.19, 0.18, 2, -0.07), (66, 0.1, 0.18, 1, 0.0), (98, 0.2, 0.17, 3, -0.07),
    (127, 0.08, 0.19, 0, 0.0), (158, 0.14, 0.17, 2, 0.0), (188, 0.2, 0.17, 1, -0.07), (216, 0.09, 0.19, 3, 0.0),
    (247, 0.15, 0.16, 0, 0.0), (276, 0.2, 0.18, 2, -0.07), (305, 0.09, 0.18, 1, 0.0), (334, 0.15, 0.16, 3, 0.0),
]


def basket_radius(z):
    """Radius of the wall at a height: it flares out to the rim."""
    low, high = BASKET_WALL
    t = min(1.0, max(0.0, (z - low) / (high - low)))
    return BASKET_FOOT + 0.012 + (BASKET_RIM - BASKET_FOOT - 0.012) * (1 - (1 - t) ** 1.6)


def basket_weave(model):
    """The woven wall. Each weaver runs out past every other stake and in
    behind the ones between, one stake on from the row below."""
    columns = BASKET_STAKES * 2
    low, high = BASKET_WALL
    step = (high - low) / BASKET_ROWS
    rings = [
        [Vector((math.cos(math.tau * c / columns) * (BASKET_FOOT - 0.012), math.sin(math.tau * c / columns) * (BASKET_FOOT - 0.012), 0.0)) for c in range(columns)],
        [Vector((math.cos(math.tau * c / columns) * (BASKET_FOOT + 0.01), math.sin(math.tau * c / columns) * (BASKET_FOOT + 0.01), 0.014)) for c in range(columns)],
    ]
    tones = [[0.8] * columns, [0.98] * columns]
    for row in range(BASKET_ROWS + 1):
        z = low + step * row
        radius = basket_radius(z) - 0.005
        rings.append([Vector((math.cos(math.tau * c / columns) * radius, math.sin(math.tau * c / columns) * radius, z)) for c in range(columns)])
        tones.append([0.62] * columns)
        if row == BASKET_ROWS:
            break
        z += step / 2
        ring = []
        tone_row = []
        for c in range(columns):
            stake, between = divmod(c, 2)
            out = 0.0 if between else (BASKET_WEAVE if (stake + row) % 2 == 0 else BASKET_WEAVE * 0.4)
            radius = basket_radius(z) + out
            ring.append(Vector((math.cos(math.tau * c / columns) * radius, math.sin(math.tau * c / columns) * radius, z)))
            # A stake shows where the weaver passes behind it.
            tone_row.append(0.86 if between else (1.14 if (stake + row) % 2 == 0 else None))
        rings.append(ring)
        tones.append(tone_row)
    bands, _caps, made = model.rings(rings)
    for ring, row in zip(made, tones):
        for index, (vert, shade) in enumerate(zip(ring, row)):
            colour = WICKER_STAKE if shade is None else WICKER * shade * (0.96 + 0.07 * ((index * 7) % 5) / 4)
            for loop in vert.link_loops:
                loop[model.colour] = (*[min(1.0, c) for c in colour], 1.0)
    return [face for band in bands for face in band]


def twisted(model, points, radius, colour, segments=6, closed=False, turns=1.0, flatten=1.0, across=None):
    """A rod of twisted withies along a line: a tube whose light and dark
    strands wind round it. `across` is the normal of the plane the line lies
    in, for a line that also runs straight up. Returns the faces."""
    points = [Vector(point) for point in points]
    count = len(points)
    rings = []
    for index, point in enumerate(points):
        before = points[(index - 1) % count] if closed else points[max(0, index - 1)]
        after = points[(index + 1) % count] if closed else points[min(count - 1, index + 1)]
        tangent = (after - before).normalized()
        side = tangent.cross(UP) if across is None else Vector(across)
        side = side.normalized() if side.length > 1e-6 else Vector((1.0, 0.0, 0.0))
        up = side.cross(tangent).normalized()
        rings.append([
            point + (side * math.cos(math.tau * s / segments) + up * math.sin(math.tau * s / segments) * flatten) * radius
            for s in range(segments)
        ])
    bands, _caps, made = model.rings(rings, closed=closed, cap_start=not closed, cap_end=not closed)
    faces = [face for band in bands for face in band]
    model.paint(faces, colour)
    for index, ring in enumerate(made):
        for s, vert in enumerate(ring):
            strand = (s + index * turns) % 2
            shade = 1.08 if strand < 1 else 0.78
            for loop in vert.link_loops:
                if loop.face in _caps:
                    continue
                loop[model.colour] = (*[min(1.0, c) for c in colour * shade], 1.0)
    return faces + list(_caps)


def build_woodland_mushroom_basket(obj, material):
    surface(material, 0.55)
    model = Model()
    basket_weave(model)
    columns = BASKET_STAKES * 2
    # The border: a thick twisted rim on top of the wall.
    rim_z = BASKET_WALL[1] + BASKET_BORDER * 0.6
    twisted(
        model,
        [(math.cos(math.tau * c / columns) * BASKET_RIM, math.sin(math.tau * c / columns) * BASKET_RIM, rim_z) for c in range(columns)],
        BASKET_BORDER, WICKER_BORDER, closed=True, flatten=0.85,
    )
    # Inside: the wall down to the bed of leaves, and the bed.
    model.lathe(
        (0.0, 0.0, 0.0),
        [(BASKET_RIM - 0.012, rim_z), (basket_radius(BASKET_BED) - 0.02, BASKET_BED), (0.16, BASKET_BED + 0.02), (0.0, BASKET_BED + 0.03)],
        lambda radius, _height: WICKER * 0.7 if radius > 0.27 else BASKET_BED_COLOUR, segments=columns // 2,
    )
    for degrees, start, length, role, droop in BASKET_LEAVES:
        angle = math.radians(degrees)
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        root = out * start + UP * (BASKET_BED + 0.035)
        over = start + length > BASKET_RIM
        # A leaf that reaches the rim lies over the border and hangs down.
        heading = out + UP * (0.3 if over else 0.05)
        model.leaf(root, heading, UP, length, LEAF_ROLES[role], half_width=0.42, arch=droop if over else 0.02)
    for foot, axis, height, radius, form, colour, segments in BASKET_MUSHROOMS:
        mushroom(model, foot, height, radius, form, colour, axis, segments, stem_axis=axis)
    # The hoop: from the border on one side over the middle to the other.
    hoop = []
    steps = 22
    foot_z = BASKET_WALL[1] - 0.06
    for step in range(steps + 1):
        angle = math.pi * step / steps
        hoop.append((
            -math.cos(angle) * (BASKET_RIM + 0.004),
            0.0,
            foot_z + math.sin(angle) ** 0.85 * (BASKET_HANDLE - 0.02 - foot_z),
        ))
    twisted(model, hoop, 0.02, WICKER_BORDER * 0.95, segments=6, turns=1.0)
    model.settle()
    low, high = model.bounds()
    reach = max(abs(low.x), abs(low.y), high.x, high.y)
    if reach > BASKET_REACH or high.z > BASKET_HIGH:
        raise RuntimeError(f"WoodlandMushroomBasket: reaches {reach:.3f}, stands {high.z:.3f}")
    return model.commit(at_origin(obj))


# -------------------------------------------------------- winter berry shrub
# A bare winterberry: thin stems that rise from one spot in the ground, bow
# out and fork into twigs, with small orange berries in tight clusters along
# the twigs and a little snow lying in the forks.
SHRUB_REACH = 0.44
SHRUB_HIGH = 0.76
# Stems: degrees round the shrub, how far out the tip ends, its height, and
# the twigs on it as (share of the stem, side, length).
SHRUB_STEMS = [
    (15, 0.33, 0.68, [(0.5, 1, 0.19), (0.72, -1, 0.17)]),
    (68, 0.25, 0.54, [(0.45, -1, 0.18), (0.7, 1, 0.15)]),
    (118, 0.35, 0.62, [(0.42, 1, 0.2), (0.62, -1, 0.18), (0.82, 1, 0.13)]),
    (170, 0.2, 0.72, [(0.5, -1, 0.19), (0.74, 1, 0.16)]),
    (222, 0.34, 0.56, [(0.44, 1, 0.19), (0.68, -1, 0.17)]),
    (275, 0.23, 0.66, [(0.48, -1, 0.2), (0.7, 1, 0.16), (0.86, -1, 0.12)]),
    (325, 0.35, 0.5, [(0.46, 1, 0.18), (0.7, -1, 0.16)]),
]
SHRUB_FOOT = 0.065  # The stems stand this far from the middle in the ground.
SHRUB_STEM_RADII = (0.023, 0.012)
SHRUB_TWIG_RADII = (0.013, 0.009)
SHRUB_BERRY = 0.027
SHRUB_TWIG = mix(BARK, albedo("conker"), 0.35)
BERRY = albedo("carrot_orange")
BERRY_RIPE = mix(albedo("carrot_orange"), albedo("holiday_red"), 0.3)
BERRY_PALE = mix(albedo("carrot_orange"), albedo("pumpkin_light"), 0.35)
BERRY_EYE = albedo("timber_deep") * 0.8
SNOW_TUFT = mix(albedo("snow"), Vector((1.0, 1.0, 1.0)), 0.35)


def shrub_stem(index, t):
    degrees, reach, height, _twigs = SHRUB_STEMS[index]
    out = Vector(polar(degrees, 1.0, 0.0))
    return curve(out * SHRUB_FOOT, out * (SHRUB_FOOT + reach * 0.3) + UP * height * 0.55, out * reach + UP * height, t)


def shrub_twig(index, twig, t):
    degrees, _reach, _height, twigs = SHRUB_STEMS[index]
    share, side, length = twigs[twig]
    start = shrub_stem(index, share)
    heading = (shrub_stem(index, share + 0.05) - shrub_stem(index, share - 0.05)).normalized()
    out = Vector(polar(degrees, 1.0, 0.0))
    across = UP.cross(out) * side
    aim = (heading * 0.55 + across * 0.75 + out * 0.3 + UP * 0.25).normalized()
    # It leaves the stem sideways and turns up toward its tip.
    return curve(start, start + aim * length * 0.55, start + aim * length * 0.8 + UP * length * 0.45, t)


def berries(model, line, radius_at, shares, seed):
    """Berries hugging a twig at the given shares of its line, each turned
    a step round it from the last."""
    rng = Random(seed)
    turn = rng.uniform(0.0, math.tau)
    for share in shares:
        point = line(share)
        heading = (line(min(1.0, share + 0.04)) - line(max(0.0, share - 0.04))).normalized()
        side = heading.cross(UP)
        side = side.normalized() if side.length > 1e-4 else Vector((1.0, 0.0, 0.0))
        up = side.cross(heading)
        turn += 2.2 + rng.uniform(-0.3, 0.3)
        out = (side * math.cos(turn) + up * math.sin(turn) + UP * 0.25).normalized()
        size = SHRUB_BERRY * rng.uniform(0.86, 1.1)
        centre = point + out * (radius_at(share) + size * 0.72)
        colour = (BERRY, BERRY, BERRY_RIPE, BERRY_PALE)[rng.randrange(4)]
        faces = model.blob(
            centre, (size, size, size), colour, segments=6, rings=4,
            matrix=out.to_track_quat("Z", "Y").to_matrix(),
        )
        # The dark eye of the berry, on the side away from the twig.
        eye = max({vert for face in faces for vert in face.verts}, key=lambda vert: (vert.co - centre).dot(out))
        for loop in eye.link_loops:
            loop[model.colour] = (*BERRY_EYE, 1.0)


def build_winter_berry_shrub(wood, gloss):
    """`wood` takes the stems, twigs and snow, `gloss` the berries."""
    twigs = Model()
    fruit = Model()
    stem_wide, stem_thin = SHRUB_STEM_RADII
    twig_wide, twig_thin = SHRUB_TWIG_RADII
    for index, (_degrees, _reach, _height, forks) in enumerate(SHRUB_STEMS):
        steps = 6
        points = [shrub_stem(index, step / steps) for step in range(steps + 1)]
        heading = (points[-1] - points[-2]).normalized()

        def stem_radius(share):
            return mix(stem_wide, stem_thin, share) * (1 + 0.3 * (1 - share) ** 6)

        bark_skin(
            twigs, points, lambda at, _angle: stem_radius(at / steps), 5, seed=300 + index,
            bark=mix(BARK, SHRUB_TWIG, 0.4), ridge=0.0, pole=points[-1] + heading * stem_thin * 1.2,
        )
        berries(fruit, lambda share, index=index: shrub_stem(index, share), stem_radius, (0.84, 0.92, 0.99), seed=400 + index)
        for twig, (share, _side, _length) in enumerate(forks):
            steps = 4
            points = [shrub_twig(index, twig, step / steps) for step in range(steps + 1)]
            heading = (points[-1] - points[-2]).normalized()
            # It starts inside the stem.
            points[0] = points[0] - (points[1] - points[0]).normalized() * 0.004

            def twig_radius(share):
                return mix(twig_wide, twig_thin, share)

            bark_skin(
                twigs, points, lambda at, _angle: twig_radius(at / steps), 4, seed=500 + index * 4 + twig,
                bark=SHRUB_TWIG, ridge=0.0, pole=points[-1] + heading * twig_thin * 1.2,
            )
            berries(
                fruit, lambda share, index=index, twig=twig: shrub_twig(index, twig, share), twig_radius,
                (0.5, 0.67, 0.83, 0.98), seed=600 + index * 4 + twig,
            )
            # Snow lies in every other fork, on top of where the twig leaves.
            if (index + twig) % 2 == 0:
                fork = shrub_stem(index, share)
                along = (points[2] - points[0]).normalized()
                twigs.blob(
                    fork + along * 0.022 + UP * 0.02, (0.036, 0.03, 0.017), SNOW_TUFT, segments=6, rings=3,
                    matrix=Vector((along.x, along.y, 0.0)).normalized().to_track_quat("X", "Z").to_matrix(),
                )
    twigs.settle()
    low_w, high_w = twigs.bounds()
    low_f, high_f = fruit.bounds()
    reach = max(abs(v) for v in (low_w.x, low_w.y, high_w.x, high_w.y, low_f.x, low_f.y, high_f.x, high_f.y))
    high = max(high_w.z, high_f.z)
    if reach > SHRUB_REACH or high > SHRUB_HIGH:
        raise RuntimeError(f"WinterBerryShrub: reaches {reach:.3f}, stands {high:.3f}")
    return twigs.commit(wood) + fruit.commit(gloss)


# ------------------------------------------------------------------ hay bale
# Built by party-pass-terrain.py. The straw runs along Y, so the two short
# sides show its cut ends and the two ties go round the bale across it.
BALE_HALF = (0.185, 0.375)  # Half the width and half the length of the pressed straw.
BALE_HIGH = 0.35
BALE_SQUARE = 5.0  # Exponent of the section: the higher, the squarer.
BALE_TIE = 0.19  # A tie goes round the bale this far either side of the middle.
BALE_PINCH = 0.05  # The share by which a tie pulls the straw in.
BALE_STATIONS = [0.0, 0.09, 0.165, 0.19, 0.215, 0.29, 0.355, 0.375]
BALE_COLUMNS = 20
BALE_BULGE = 0.01  # Each end bulges this far in its middle.
BALE_MARK = 0.004  # A straw drawn on a face lies this far off it.
BALE_TWINE = 0.009
BALE_REACH = (0.27, 0.45)  # No straw lies further out, across and along.
BALE_TOP = 0.39
# The straw gold of the autumn grass tuft, so the two read as one material.
STRAW = GRASS_HAY
STRAW_SHADE = GRASS_GOLD * 0.84
STRAW_PALE = GRASS_PALE * 1.06
STRAW_CUT = mix(GRASS_PALE, GRASS_HAY, 0.25) * 1.12
STRAW_GAP = GRASS_GOLD * 0.72
TWINE = mix(albedo("nut_caramel"), albedo("timber_dark"), 0.5)


def bale_swell(y):
    """The share of its full section the bale has at `y`: pulled in under
    each tie and rounded off at the ends."""
    tie = (abs(y) - BALE_TIE) / 0.03
    end = max(0.0, (abs(y) - (BALE_HALF[1] - 0.03)) / 0.03)
    return 1.0 - BALE_PINCH * math.exp(-tie * tie) - 0.075 * end ** 2.5


def bale_skin(y, turn, grow=0.0):
    """A point on the bale at `y`, `turn` round its section from +X over the
    top, `grow` out of the straw."""
    cosine, sine = math.cos(turn), math.sin(turn)
    power = 2.0 / BALE_SQUARE
    across = math.copysign(abs(cosine) ** power, cosine)
    rise = math.copysign(abs(sine) ** power, sine)
    swell = bale_swell(y)
    half = BALE_HIGH / 2
    crown = 0.008 * max(0.0, rise) * (1 - across * across)
    return Vector((
        (BALE_HALF[0] * swell + grow) * across,
        y,
        (half * (1 + rise) + crown) * swell + grow * rise,
    ))


def bale_turn(share):
    """The turn at which the section is `share` of its half width from the
    middle (or, counted from +X, that share of its half height up)."""
    return math.acos(math.copysign(abs(share) ** (BALE_SQUARE / 2.0), share))


def bale_top(x, y, lift=0.0):
    """The point of the top face over (x, y), `lift` above the straw."""
    return bale_skin(y, bale_turn(max(-1.0, min(1.0, x / (BALE_HALF[0] * bale_swell(y))))), lift)


def bale_side(across, y, z, lift=0.0):
    """The point of a long side (`across` is 1 for +X) at height `z`."""
    turn = math.pi / 2 - bale_turn(max(-1.0, min(1.0, z / (BALE_HIGH / 2) - 1)))
    return bale_skin(y, turn if across > 0 else math.pi - turn, lift)


def bale_body(model, rng):
    """The pressed straw: a block with soft edges, pulled in under the ties."""
    stations = [-y for y in reversed(BALE_STATIONS[1:])] + BALE_STATIONS
    streaks = [rng.uniform(0.95, 1.04) for _ in range(BALE_COLUMNS)]
    rings, tints = [], []
    for y in stations:
        tie = (abs(y) - BALE_TIE) / 0.03
        ring = [bale_skin(y, math.tau * column / BALE_COLUMNS) for column in range(BALE_COLUMNS)]
        rings.append(ring)
        tints.append([
            STRAW * streak * mix(0.86, 1.0, smooth(min(1.0, point.z / 0.07))) * (1 - 0.14 * math.exp(-tie * tie))
            for point, streak in zip(ring, streaks)
        ])
    # Each end closes to a point that bulges a little.
    for end, side in ((0, -1), (-1, 1)):
        y = side * (BALE_HALF[1] + BALE_BULGE)
        pole, tint = [Vector((0.0, y, BALE_HIGH / 2 * bale_swell(y)))], [STRAW_GAP]
        tints[end] = [mix(colour, STRAW_GAP, 0.5) for colour in tints[end]]
        if end == 0:
            rings.insert(0, pole)
            tints.insert(0, tint)
        else:
            rings.append(pole)
            tints.append(tint)
    bands, _caps, made = model.rings(rings)
    model.paint([face for band in bands for face in band], STRAW)
    for ring, tint in zip(made, tints):
        for vert, shade in zip(ring, tint):
            for loop in vert.link_loops:
                loop[model.colour] = (*[min(1.0, c) for c in shade], 1.0)


def straw_mark(model, at, start, end, width, colour, out):
    """One straw that shows in the pressed face: a thin stroke from `start`
    to `end` along the bale, lying on `at(y, across)`. Fronts `out`."""
    stations = [(0.0, 0.3), (0.5, 1.0), (1.0, 0.3)]
    rows = [
        [at(mix(start, end, share), -width * wide / 2), at(mix(start, end, share), width * wide / 2)]
        for share, wide in stations
    ]
    made = [[model.bm.verts.new(point) for point in row] for row in rows]
    faces = [model.bm.faces.new((a[0], a[1], b[1], b[0])) for a, b in zip(made, made[1:])]
    model.paint(faces, colour)
    face_out(faces, lambda _at: out)


def bale_marks(model, rng):
    """Straws in the top and in the two long sides: darker where one lies
    deeper, paler where one caught the sun."""
    fields = [((-0.15, 0.15), 1.0), ((0.228, 0.35), 0.5), ((-0.35, -0.228), 0.5)]

    def tone_of():
        pick = rng.random()
        if pick < 0.5:
            return mix(STRAW, STRAW_SHADE, rng.uniform(0.75, 1.0))
        return mix(STRAW, STRAW_PALE, rng.uniform(0.6, 1.0))

    def strokes(count, at, out):
        for (low, high), share in fields:
            for index in range(round(count * share)):
                across = mix(-0.82, 0.82, (index + rng.uniform(0.15, 0.85)) / round(count * share))
                length = min(high - low, rng.uniform(0.07, 0.19))
                start = rng.uniform(low, high - length)
                straw_mark(
                    model, lambda y, offset, across=across: at(across, y, offset),
                    start, start + length, rng.uniform(0.012, 0.02), tone_of(), out,
                )

    half_x, half_z = BALE_HALF[0], BALE_HIGH / 2
    strokes(12, lambda across, y, offset: bale_top(across * half_x + offset, y, BALE_MARK), UP)
    for side in (-1, 1):
        strokes(
            8, lambda across, y, offset, side=side: bale_side(side, y, half_z * (1.08 + across * 0.82) + offset, BALE_MARK),
            Vector((side, 0.0, 0.0)),
        )


def straw(model, points, colour, width=0.018, cut=None):
    """One straw through `points`: a flat stalk with three sides. `cut` is
    the colour of its far end, and then the near end stays open."""
    faces = model.tube(
        points, width / 2, colour, segments=3, flatten=0.6,
        caps="flat" if cut is None else ("open", "flat"),
    )
    if cut is not None:
        model.paint(faces[-1:], cut)
    # Its normals lean off the vertical: the snow overlay grows along them,
    # and on a stalk this thin it would stand up as a white shard.
    for face in faces:
        face.normal_update()
    for vert in {vert for face in faces for vert in face.verts}:
        vert.normal_update()
        model.normals[vert] = Vector((vert.normal.x, vert.normal.y, min(vert.normal.z, 0.3))).normalized()
    return faces


def straw_ends(model, side, rng):
    """The cut ends of the straw on one short side: pale dots where the
    knife went through, and some straws that stand out further."""
    half_x = BALE_HALF[0] * bale_swell(BALE_HALF[1])
    half_z = BALE_HIGH / 2 * bale_swell(BALE_HALF[1])
    out = Vector((0.0, side, 0.0))
    spots = []
    for row in range(6):
        for column in range(7):
            x = (column - 3 + (0.5 if row % 2 else 0.0)) * 0.048 + rng.uniform(-0.015, 0.015)
            z = (row - 2.5) * 0.05 + rng.uniform(-0.015, 0.015)
            # How far out from the middle of the face, 1 at its rim.
            share = (abs(x / half_x) ** BALE_SQUARE + abs(z / half_z) ** BALE_SQUARE) ** (1 / BALE_SQUARE)
            if share < 0.84 and rng.random() > 0.12:
                spots.append((x, z, share))
    for index, (x, z, share) in enumerate(spots):
        y = side * (BALE_HALF[1] + BALE_BULGE * (1 - share))
        centre = Vector((x, y, half_z + z))
        if index % 4 == 1:
            axis = Vector((rng.uniform(-0.25, 0.25), side, rng.uniform(-0.2, 0.25))).normalized()
            straw(
                model, [centre - out * 0.01, centre + axis * rng.uniform(0.02, 0.05)],
                mix(STRAW, STRAW_SHADE, rng.uniform(0.2, 1.0)),
                width=rng.uniform(0.02, 0.028), cut=mix(STRAW_CUT, STRAW_PALE, rng.uniform(0.0, 0.5)),
            )
            continue
        radius = rng.uniform(0.009, 0.02)
        turn = rng.uniform(0.0, math.tau)
        face = model.bm.faces.new([
            model.bm.verts.new(centre + out * BALE_MARK + Vector((
                math.cos(turn + math.tau * corner / 5) * radius, 0.0, math.sin(turn + math.tau * corner / 5) * radius,
            )))
            for corner in range(5)
        ])
        model.paint([face], mix(STRAW_CUT, STRAW_PALE, rng.uniform(0.0, 0.7)))
        face_out([face], lambda _at: out)


def bale_loose_straw(model, rng):
    """Straws that came loose: hanging over the ends and the long edges,
    and dropped in the grass round the foot. Each starts inside the bale."""
    tones = [STRAW_PALE, STRAW_PALE, STRAW * 1.04, STRAW_SHADE]
    half_x, half_y = BALE_HALF
    shares = (0.0, 0.35, 0.7, 1.0)

    def tone_of():
        return tones[rng.randrange(len(tones))] * rng.uniform(0.95, 1.03)

    # Over each end, off the top and off the two long sides.
    for side in (-1, 1):
        for _ in range(3):
            x = rng.uniform(-0.13, 0.13)
            start = bale_top(x, side * rng.uniform(0.26, 0.31), -0.005)
            edge = bale_top(x + rng.uniform(-0.02, 0.02), side * (half_y + 0.01), 0.02)
            over = rng.uniform(0.03, 0.055)
            end = edge + Vector((rng.uniform(-0.015, 0.015), side * over, -over * rng.uniform(0.3, 1.0)))
            straw(model, [curve(start, edge, end, t) for t in shares], tone_of())
        for across in (-1, 1):
            z = rng.uniform(0.1, 0.25)
            start = bale_side(across, side * rng.uniform(0.25, 0.3), z, -0.005)
            edge = bale_side(across, side * (half_y + 0.01), z + rng.uniform(-0.01, 0.02), 0.02)
            end = edge + Vector((across * rng.uniform(-0.01, 0.02), side * rng.uniform(0.03, 0.05), rng.uniform(-0.03, 0.02)))
            straw(model, [curve(start, edge, end, t) for t in shares], tone_of())
    # Over the long edges: they bend where they leave the top and hang.
    for across, y in ((-1, -0.08), (-1, 0.1), (-1, 0.29), (1, -0.27), (1, 0.06)):
        y += rng.uniform(-0.02, 0.02)
        drift = rng.uniform(-0.05, 0.05)
        start = bale_top(across * rng.uniform(0.04, 0.09), y, -0.005)
        edge = bale_top(across * half_x * bale_swell(y), y + drift * 0.7, 0.0) + Vector((across * 0.012, 0.0, 0.016))
        end = bale_side(across, y + drift, BALE_HIGH - rng.uniform(0.07, 0.11), 0.012)
        straw(model, [curve(start, edge, end, t) for t in (0.0, 0.3, 0.55, 0.8, 1.0)], tone_of())
    # Under the foot: (x, y, heading, length). They lie on the ground and
    # show a little past the bale, so on a stack they lie between two bales.
    for x, y, heading, length in (
        (-0.15, -0.27, 2.6, 0.12), (-0.13, -0.02, 3.5, 0.13), (-0.14, 0.14, 2.7, 0.12), (-0.12, 0.3, 3.4, 0.13),
        (0.14, -0.2, 0.4, 0.12), (0.12, 0.07, -0.4, 0.13), (0.14, 0.26, 0.5, 0.11),
        (-0.08, -0.33, -1.9, 0.11), (0.07, -0.34, -1.2, 0.1), (-0.04, 0.33, 1.3, 0.11), (0.1, 0.34, 2.0, 0.1),
    ):
        along = Vector((math.cos(heading), math.sin(heading), 0.0))
        bend = Vector((-along.y, along.x, 0.0)) * rng.uniform(-0.012, 0.012)
        root = Vector((x, y, 0.008))
        straw(model, [
            root, root + along * length * 0.5 + bend + UP * 0.002, root + along * length + UP * rng.uniform(0.0, 0.01),
        ], tone_of())


def bale_tie(model, side, rng):
    """One tie of twisted twine over the bale, knotted on top."""
    y = side * BALE_TIE
    steps = 18
    start, end = math.radians(-54.0), math.radians(234.0)
    points = [
        bale_skin(y, mix(start, end, step / steps), BALE_TWINE * 0.55)
        for step in range(steps + 1)
    ]
    faces = twisted(model, points, BALE_TWINE, TWINE, segments=4, turns=0.5, across=(0.0, 1.0, 0.0))
    model.paint(faces[-2:], TWINE)  # The two cut ends, down by the ground.
    knot = bale_top(side * 0.055, y, BALE_TWINE * 1.2)
    model.blob(knot, (0.017, 0.015, 0.012), TWINE * 1.12, segments=6, rings=4)
    for heading in (rng.uniform(0.5, 1.0), rng.uniform(2.2, 2.9)):
        out = Vector((math.cos(heading), math.sin(heading) * side, 0.0))
        model.tube(
            [knot, knot + out * 0.028 + UP * 0.012, knot + out * 0.05 + UP * 0.004],
            0.005, TWINE * 1.12, segments=3, caps="flat",
        )


def build_bale_hay(obj, material):
    vertex_coloured(material, 0.8)
    rng = Random(61)
    model = Model()
    bale_body(model, rng)
    bale_marks(model, rng)
    for side in (-1, 1):
        straw_ends(model, side, rng)
        bale_tie(model, side, rng)
    bale_loose_straw(model, rng)
    model.rest()
    low, high = model.bounds()
    if max(-low.x, high.x) > BALE_REACH[0] or max(-low.y, high.y) > BALE_REACH[1] or high.z > BALE_TOP:
        raise RuntimeError(f"BaleHey: {low} to {high}")
    return model.commit(obj)


# --------------------------------------------------------------- water well
# Built by party-pass-structures.py, which keeps the stone ring and the
# water. The frame keeps the shared plank material and the rope its own: the
# `Color` of each mesh multiplies the material's colour, as on the stool, so
# every tone below is a share of the default plank (or of the rope).
TIMBER = albedo("timber_dark")


def over_timber(colour, value=1.0):
    """The tint that shows `colour` on the default plank material."""
    return Vector([value * c / base for c, base in zip(colour, TIMBER)])


PLANK = Vector((1.0, 1.0, 1.0))
PLANK_LIGHT = over_timber(albedo("timber_light"))
PLANK_DEEP = over_timber(albedo("timber_deep"))
PLANK_END = over_timber(mix(albedo("timber_dark"), albedo("end_grain"), 0.7))
WELL_RIDGE = 1.36  # Top of the roof boards where the two slopes meet.
WELL_PITCH = math.radians(30.0)
WELL_EAVE = 0.6  # The boards end this far from the middle.
# Half the length of the roof along its ridge. The garden camera looks in
# under the gable, and a longer roof would hide the bucket.
WELL_GABLE = 0.4
WELL_BOARDS = 5  # Boards on each slope.
WELL_BOARD = 0.042  # Thickness of a roof board.
WELL_SEAM = 0.014
WELL_POST = 0.52  # The two posts stand this far either side of the well.
WELL_PLATE = 0.89  # The middle of the beam each post carries.
WELL_AXLE = 0.76
WELL_BUCKET = (0.37, 0.56)  # Foot and rim of the bucket: it dips into the water at 0.39.
WELL_BUCKET_RADII = (0.082, 0.106)
WELL_STAVES = 10
WELL_REACH = (0.612, 0.445)
WELL_TOP = 1.405
BOARD_TONES = [(0.0, 1.0), (0.4, 0.9), (0.15, 0.86), (0.55, 0.94), (0.25, 0.8)]  # (share of light timber, value)
STAVE_VALUES = (1.0, 0.84, 0.94, 0.8, 0.9)


def timber(model, start, end, width, depth, tone, ends=PLANK_END, radius=0.016, roll=0.0):
    """A bevelled timber. Its two cut ends show paler end grain, unless
    `ends` is None because they sit inside other timber."""
    faces = beam(model, start, end, width, depth, tone, radius=radius, roll=roll)
    if ends is not None:
        axis = (Vector(end) - Vector(start)).normalized()
        for face in faces:
            face.normal_update()
            if abs(face.normal.dot(axis)) > 0.9:
                model.paint([face], ends)
    return faces


def round_timber(model, start, length, axis, radius, tone, segments=10):
    """A round log along `axis`: growth rings show on both cut ends."""
    edge = radius * 0.2

    def shade(at, _height):
        if at > radius * 0.9:
            return tone
        return PLANK_END * (0.72 if at > radius * 0.55 else 1.0)

    profile = [
        (0.0, 0.0), (radius * 0.45, 0.0), (radius * 0.8, 0.0), (radius, edge),
        (radius, length - edge), (radius * 0.8, length), (radius * 0.45, length), (0.0, length),
    ]
    return model.lathe(start, profile, shade, segments=segments, axis=axis)


def well_slope(side, across, down, out=0.0):
    """A point of one roof slope (`side` is 1 for +X): `across` from the
    -Y gable, `down` the slope from the ridge, `out` above the boards."""
    cosine, sine = math.cos(WELL_PITCH), math.sin(WELL_PITCH)
    return Vector((
        side * (down * cosine + out * sine),
        across - WELL_GABLE,
        WELL_RIDGE - down * sine + out * cosine,
    ))


def well_roof(model, rng):
    """Boards from the ridge down to the eave on a thin deck, a barge board
    at each gable and a round ridge log over the joint."""
    run = WELL_EAVE / math.cos(WELL_PITCH)
    length = 2 * WELL_GABLE
    inset = 0.02  # The barge boards cover this much at each gable.
    width = (length - 2 * inset - (WELL_BOARDS - 1) * WELL_SEAM) / WELL_BOARDS
    for side in (-1, 1):
        # The deck shows in the seams, a tone deeper.
        timber(
            model, well_slope(side, length / 2, 0.012, -WELL_BOARD - 0.011),
            well_slope(side, length / 2, run - 0.03, -WELL_BOARD - 0.011),
            length - 0.03, 0.024, PLANK * 0.5, ends=None, radius=0.008,
        )
        for index in range(WELL_BOARDS):
            light, value = BOARD_TONES[(index + (2 if side > 0 else 0)) % len(BOARD_TONES)]
            across = inset + width / 2 + index * (width + WELL_SEAM)
            thick = WELL_BOARD + rng.uniform(-0.004, 0.006)
            timber(
                model, well_slope(side, across, 0.004, thick / 2 - WELL_BOARD),
                well_slope(side, across, run + rng.uniform(-0.014, 0.01), thick / 2 - WELL_BOARD),
                width, thick, mix(PLANK, PLANK_LIGHT, light) * value * rng.uniform(0.97, 1.03),
            )
        for across in (-0.012, length + 0.012):
            timber(
                model, well_slope(side, across, 0.0, -0.032), well_slope(side, across, run + 0.008, -0.032),
                0.05, 0.094, mix(PLANK, PLANK_DEEP, 0.35),
            )
    reach = WELL_GABLE + 0.04
    round_timber(model, (0.0, -reach, WELL_RIDGE - 0.002), 2 * reach, (0.0, 1.0, 0.0), 0.043, mix(PLANK, PLANK_DEEP, 0.3), segments=8)


def well_frame(model):
    """Two posts, a beam on each with knee braces, and a truss under each
    gable: tie beam, king post and the ridge beam between them."""
    plate = WELL_PLATE
    tie = plate + 0.075
    under_ridge = WELL_RIDGE - 0.105
    for side in (-1, 1):
        x = side * WELL_POST
        timber(model, (x, 0.0, 0.0), (x, 0.0, plate - 0.04), 0.13, 0.13, PLANK, ends=None, radius=0.02)
        timber(model, (x, -WELL_GABLE, plate), (x, WELL_GABLE, plate), 0.11, 0.08, PLANK * 0.92)
        for end in (-1, 1):
            timber(
                model, (x, end * 0.05, plate - 0.27), (x, end * 0.275, plate - 0.035), 0.06, 0.06,
                mix(PLANK, PLANK_LIGHT, 0.5) * 0.92, ends=None, radius=0.012,
            )
    for end in (-1, 1):
        y = end * (WELL_GABLE - 0.05)
        timber(model, (-WELL_POST + 0.045, y, tie), (WELL_POST - 0.045, y, tie), 0.08, 0.07, PLANK * 0.92, ends=None)
        timber(model, (0.0, y, tie + 0.035), (0.0, y, under_ridge - 0.04), 0.07, 0.07, PLANK, ends=None, radius=0.012)
    timber(model, (0.0, -WELL_GABLE - 0.03, under_ridge), (0.0, WELL_GABLE + 0.03, under_ridge), 0.08, 0.08, PLANK * 0.92)


def well_windlass(model, cord):
    """The axle through both posts, and the rope wound round its middle."""
    reach = WELL_REACH[0] - 0.007
    round_timber(model, (-reach, 0.0, WELL_AXLE), 2 * reach, (1.0, 0.0, 0.0), 0.04, mix(PLANK, PLANK_DEEP, 0.45))
    turns, pitch = 6, 0.028
    profile = [(0.038, 0.0)]
    for turn in range(turns):
        profile += [(0.058, (turn + 0.5) * pitch), (0.049, (turn + 1) * pitch)]
    profile[-1] = (0.038, turns * pitch)
    cord.lathe(
        (-turns * pitch / 2, 0.0, WELL_AXLE), profile,
        lambda _radius, along: PLANK * (1.0 if int(along / pitch * 2) % 2 == 0 else 0.8),
        segments=10, axis=(1.0, 0.0, 0.0),
    )


def well_bucket(model, cord):
    """A stave bucket on the rope: two dark hoops, two staves that stand up
    as ears, and a rope bail knotted to the rope from the axle."""
    foot, rim = WELL_BUCKET
    floor = foot + 0.03
    wall = 0.016

    def radius_at(z):
        return mix(WELL_BUCKET_RADII[0], WELL_BUCKET_RADII[1], (z - foot) / (rim - foot))

    def corner(index, z, inside=0.0):
        angle = math.tau * index / WELL_STAVES
        return Vector((math.cos(angle), math.sin(angle), 0.0)) * (radius_at(z) - inside) + UP * z

    ears = []
    for index in range(WELL_STAVES):
        middle = math.tau * (index + 0.5) / WELL_STAVES
        ear = abs(math.cos(middle)) < 0.2
        top = rim + (0.04 if ear else 0.0)
        tone = PLANK_LIGHT * STAVE_VALUES[(index * 3) % len(STAVE_VALUES)]
        a, b = index, index + 1
        quads = [
            ([corner(a, foot), corner(b, foot), corner(b, top), corner(a, top)], tone),
            ([corner(a, top), corner(b, top), corner(b, top, wall), corner(a, top, wall)], mix(tone, PLANK_END, 0.6)),
            ([corner(a, top, wall), corner(b, top, wall), corner(b, floor, wall), corner(a, floor, wall)], tone * 0.5),
        ]
        if ear:
            ears.append((corner(a, top - 0.012, wall / 2) + corner(b, top - 0.012, wall / 2)) / 2)
            for at in (a, b):
                quads.append(([corner(at, rim), corner(at, top), corner(at, top, wall), corner(at, rim, wall)], tone * 0.9))
        out = Vector((math.cos(middle), math.sin(middle), 0.0))
        for points, shade in quads:
            face = model.bm.faces.new([model.bm.verts.new(point) for point in points])
            model.paint([face], shade)
            centre = face.calc_center_median()
            inside = (Vector((centre.x, centre.y, 0.0)).length < radius_at(centre.z) - wall * 0.75)
            face.normal_update()
            flat = abs(face.normal.z) > 0.7
            want = UP if flat else (-out if inside else out)
            if len(points) == 4 and not flat and abs(face.normal.dot(out)) < 0.5:
                # The side of an ear faces round the bucket, away from the ear.
                want = centre - (corner(a, centre.z) + corner(b, centre.z)) / 2
            if face.normal.dot(want) < 0:
                face.normal_flip()
    model.rings(
        [[Vector((0.0, 0.0, floor))], [corner(index, floor, wall) for index in range(WELL_STAVES)]],
        colours=[PLANK_LIGHT * 0.42],
    )
    hoop = mix(PLANK_DEEP, PLANK, 0.1) * 0.8
    for share in (0.2, 0.72):
        z = mix(foot, rim, share)
        model.rings([
            [corner(index, z + rise, -grow) for index in range(WELL_STAVES)]
            for rise, grow in ((-0.017, 0.0), (-0.011, 0.008), (0.011, 0.008), (0.017, 0.0))
        ], colours=[hoop, hoop, hoop])
    # The rope: down from the coil to a knot, and from the knot to each ear.
    knot = Vector((0.0, 0.0, rim + 0.075))
    twisted(
        cord, [Vector((0.0, 0.0, WELL_AXLE - 0.045)), (knot + Vector((0.0, 0.0, WELL_AXLE - 0.045))) / 2, knot],
        0.014, PLANK * 0.92, segments=5, turns=1.0, across=(0.0, 1.0, 0.0),
    )
    cord.blob(knot, (0.023, 0.023, 0.02), PLANK * 0.86, segments=6, rings=4)
    for ear in ears:
        faces = twisted(cord, [knot, (knot + ear) / 2, ear], 0.011, PLANK * 0.92, segments=4, turns=1.0, across=(1.0, 0.0, 0.0))
        cord.paint(faces[-2:], PLANK * 0.8)


def build_water_well(frame, rope):
    """`frame` takes all the timber and the bucket, `rope` the rope."""
    rng = Random(47)
    wood, cord = Model(), Model()
    well_frame(wood)
    well_roof(wood, rng)
    well_windlass(wood, cord)
    well_bucket(wood, cord)
    low, high = wood.bounds()
    if max(-low.x, high.x) > WELL_REACH[0] or max(-low.y, high.y) > WELL_REACH[1] or high.z > WELL_TOP or low.z < -1e-6:
        raise RuntimeError(f"WaterWell: {low} to {high}")
    triangles = wood.commit(frame) + cord.commit(rope)
    for obj in (frame, rope):
        vertex_colour(obj.data.materials[0], tint_name=f"WaterWell {'timber' if obj == frame else 'rope'}")
    return triangles


# --------------------------------------------------------------- cat pillow
# Built by party-pass-props.py. The entity gives both meshes its own flat
# materials, red fabric and cream piping, so neither carries colours. The
# cat lies 0.387 above the ground here (0.24 at the game's 0.62): just
# under the top of the pillow, which plumps up round the dent it lies in.
PILLOW_HALF = (0.695, 0.515)  # With the piping 0.894 x 0.671 in the game: inside 0.9.
PILLOW_SQUARE = 4.0  # Exponent of the outline: the higher, the squarer.
PILLOW_SEAM = 0.15  # Height of the seam the piping runs along.
PILLOW_PLUMP = 0.275  # The filling lifts the top this far above the seam.
PILLOW_DENT = (0.1, 0.36)  # Depth in the middle, and how far out it reaches.
PILLOW_PINCH = 0.4  # The share of its thickness the pillow loses at a corner.
PILLOW_PIPING = 0.024
PILLOW_SEGMENTS = 40
PILLOW_TOP = 0.403  # The hitbox is 0.25 high in the game.
PILLOW_RINGS_OVER = (0.985, 0.95, 0.9, 0.82, 0.72, 0.6, 0.47, 0.34, 0.2, 0.08)
PILLOW_RINGS_UNDER = (0.985, 0.95, 0.88, 0.75, 0.5)
# The paw print: (x, y, half width, half height, turn) of the pad and toes.
# The toes point to -Y, away from the garden camera on a pillow not turned.
PILLOW_PAW = [
    (0.0, 0.075, 0.15, 0.108, math.pi),
    (0.175, -0.05, 0.05, 0.064, math.pi + 0.5), (0.062, -0.145, 0.05, 0.066, math.pi + 0.15),
    (-0.062, -0.145, 0.05, 0.066, math.pi - 0.15), (-0.175, -0.05, 0.05, 0.064, math.pi - 0.5),
]
PILLOW_STITCHES = 28
PILLOW_STITCH_RING = 0.7  # The quilting seam runs this share of the way out.


def pillow_swell(x, y):
    """How far out (0 in the middle, 1 at the seam) a point lies, and how
    plump the pillow is there against the same distance out on a side."""
    a, b = abs(x / PILLOW_HALF[0]), abs(y / PILLOW_HALF[1])
    out = (a ** PILLOW_SQUARE + b ** PILLOW_SQUARE) ** (1 / PILLOW_SQUARE)
    if out < 1e-9:
        return 0.0, 1.0
    # 1 toward a corner, 0 toward the middle of a side; it only counts
    # near the seam, so the top stays one smooth dome.
    corner = 2 * (a / out) ** 2 * (b / out) ** 2
    out = min(1.0, out)
    return out, 1 - PILLOW_PINCH * corner * corner * out ** 3


def pillow_top(x, y, lift=0.0):
    out, plump = pillow_swell(x, y)
    dome = PILLOW_PLUMP * math.sqrt(max(0.0, 1 - out ** 4)) * plump
    depth, wide = PILLOW_DENT
    return Vector((x, y, PILLOW_SEAM + dome - depth * math.exp(-((out / wide) ** 2)) + lift))


def pillow_under(x, y):
    out, plump = pillow_swell(x, y)
    return Vector((x, y, PILLOW_SEAM * (1 - math.sqrt(max(0.0, 1 - out ** 4)) * plump)))


def pillow_outline(turn, share=1.0, grow=0.0):
    cosine, sine = math.cos(turn), math.sin(turn)
    power = 2.0 / PILLOW_SQUARE
    return (
        (PILLOW_HALF[0] * share + grow) * math.copysign(abs(cosine) ** power, cosine),
        (PILLOW_HALF[1] * share + grow) * math.copysign(abs(sine) ** power, sine),
    )


def build_cat_pillow(cushion, seam):
    """`cushion` takes the pillow, `seam` everything sewn on in cream: the
    piping, a ring of quilting stitches and the paw print in the dent."""
    white = Vector((1.0, 1.0, 1.0))
    turns = [math.tau * index / PILLOW_SEGMENTS for index in range(PILLOW_SEGMENTS)]
    fabric = Model()
    rings = [[Vector((0.0, 0.0, 0.0))]]
    rings += [[pillow_under(*pillow_outline(turn, share)) for turn in turns] for share in reversed(PILLOW_RINGS_UNDER)]
    rings.append([Vector((*pillow_outline(turn), PILLOW_SEAM)) for turn in turns])
    rings += [[pillow_top(*pillow_outline(turn, share)) for turn in turns] for share in PILLOW_RINGS_OVER]
    rings.append([pillow_top(0.0, 0.0)])
    fabric.rings(rings, colours=white)

    sewn = Model()
    twisted(
        sewn, [Vector((*pillow_outline(turn, grow=0.004), PILLOW_SEAM)) for turn in turns],
        PILLOW_PIPING, white, segments=6, closed=True,
    )
    # Quilting stitches: short dashes round the dent, each lying on the fabric.
    for index in range(PILLOW_STITCHES):
        turn = math.tau * (index + 0.5) / PILLOW_STITCHES
        half = math.tau / PILLOW_STITCHES * 0.3
        row = []
        for at in (turn - half, turn, turn + half):
            row.append([
                pillow_top(*pillow_outline(at, share), 0.006)
                for share in (PILLOW_STITCH_RING - 0.013, PILLOW_STITCH_RING + 0.013)
            ])
        made = [[sewn.bm.verts.new(point) for point in pair] for pair in row]
        faces = [sewn.bm.faces.new((a[0], a[1], b[1], b[0])) for a, b in zip(made, made[1:])]
        sewn.paint(faces, white)
        face_out(faces, lambda _at: UP)
    # The paw print: each pad a low cushion of its own.
    for x, y, wide, high, turn in PILLOW_PAW:
        cosine, sine = math.cos(turn), math.sin(turn)
        rim = []
        for corner in range(12):
            angle = math.tau * corner / 12
            # The big pad is broader at its foot than at the toes.
            u = wide * math.cos(angle) * (1 - (0.2 * math.sin(angle) if wide > 0.1 else 0.0))
            v = high * math.sin(angle)
            rim.append(pillow_top(x + u * cosine - v * sine, y + u * sine + v * cosine, 0.005))
        inner = [pillow_top(mix(x, point.x, 0.6), mix(y, point.y, 0.6), 0.016) for point in rim]
        bands, _caps, _made = sewn.rings([rim, inner, [pillow_top(x, y, 0.018)]], colours=white)
        face_out([face for band in bands for face in band], lambda _at: UP)

    low, high = fabric.bounds()
    sewn_low, sewn_high = sewn.bounds()
    if high.z > PILLOW_TOP or sewn_high.z > PILLOW_TOP or low.z < -1e-6 or sewn_high.x > 0.726 or sewn_high.y > 0.546:
        raise RuntimeError(f"CatPillow: {low} to {high}, piping to {sewn_high}")
    triangles = fabric.commit(cushion) + sewn.commit(seam)
    for obj in (cushion, seam):
        for attribute in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attribute)
    return triangles


# ---------------------------------------------------------- hazel light arch
# Built by party-pass-structures.py. A gateway from edge to edge of one tile
# that the gardener walks through, so everything stays within 0.11 of the
# Y-Z plane and the lamps hang above 1.16. Three hazel rods rise from each
# foot, bend over and run on past the top, where the six lie packed in two
# layers and cord ties them.
ARCH_HALF = 0.42  # The feet stand this far from the middle.
ARCH_SPRING = 0.98  # The rods start to bend here.
ARCH_RISE = 0.474
ARCH_SQUARE = 2.6  # Exponent of the bend: the higher, the squarer the arch.
ARCH_ROD = (0.026, 0.019)  # Radius at the foot and at the tip.
ARCH_LANE = 0.034  # Rods lie this far apart across the arch.
ARCH_LAYER = 0.046  # The outer layer of rods lies this far outside the inner.
ARCH_THIN = 0.11
ARCH_TOP = 1.55
ARCH_LAMPS = [(-0.21, 1.28), (0.0, 1.275), (0.21, 1.28)]  # Where each shade's lip hangs.
# From each foot: (lane across, layer, degrees round the bend where it ends, tone).
ARCH_RODS = {
    -1: [(-1, 0, 120, 1.0), (1, 0, 104, 0.84), (0, 1, 130, 0.92)],
    1: [(0, 0, 112, 0.9), (-1, 1, 124, 1.0), (1, 1, 101, 0.82)],
}
ARCH_TIES = [(0.3, 2), (0.82, 2), (1 + math.radians(64.0), 2)]  # (place on a side, turns of cord)
# Colour the structures pass calls "rope".
ROPE = Vector(party_style.screen_to_albedo("#e2b46a"))
HAZEL_LEAF = [albedo("crop_leaf"), albedo("crop_leaf"), albedo("canopy"), mix(albedo("crop_leaf_light"), albedo("autumn_gold"), 0.6)]
CATKIN = mix(albedo("crop_leaf_light"), albedo("hay"), 0.75)


def arch_line(side, place):
    """The middle line of the arch from the foot on `side`: `place` runs 0
    to 1 up the leg and then on in radians round the bend, past the top at
    1 + pi/2. Returns the point and the direction out of the arch there."""
    def at(value):
        if value <= 1.0:
            return Vector((0.0, side * ARCH_HALF, value * ARCH_SPRING))
        turn = value - 1.0
        cosine, sine = math.cos(turn), math.sin(turn)
        power = 2.0 / ARCH_SQUARE
        past = max(0.0, turn - math.pi / 2)
        return Vector((
            0.0,
            side * ARCH_HALF * math.copysign(abs(cosine) ** power, cosine),
            ARCH_SPRING + ARCH_RISE * max(0.0, sine) ** power + 0.16 * past * past,
        ))

    point = at(place)
    tangent = (at(place + 0.01) - at(max(0.0, place - 0.01))).normalized()
    return point, Vector((0.0, tangent.z, -tangent.y)) * side


def arch_rod_point(side, place, lane, layer):
    point, out = arch_line(side, place)
    return point + Vector((lane * ARCH_LANE, 0.0, 0.0)) + out * layer * ARCH_LAYER


def arch_tie(cord, side, place, turns):
    """Cord wound round the rods at `place`: each turn one closed loop."""
    point, out = arch_line(side, place)
    ahead, _ = arch_line(side, place + 0.02)
    along = (ahead - point).normalized()
    # The cord beds into the rods: the feet and the top are at the edge of
    # the tile and of the height the game allows.
    centre = point + out * ARCH_LAYER / 2
    for turn in range(turns):
        middle = centre + along * (turn - (turns - 1) / 2) * 0.024
        loop = [
            middle
            + Vector((1.0, 0.0, 0.0)) * math.cos(math.tau * step / 12) * (ARCH_LANE + ARCH_ROD[0])
            + out * math.sin(math.tau * step / 12) * (ARCH_LAYER / 2 + ARCH_ROD[0])
            for step in range(12)
        ]
        twisted(cord, loop, 0.011, ROPE, segments=5, closed=True, turns=0.5, across=along)


def arch_lamp(shades, bulbs, cord, y, lip):
    """A terracotta shade with a rolled rim on a string, and its bulb."""
    white = Vector((1.0, 1.0, 1.0))
    shades.lathe((0.0, y, lip), [
        (0.0, 0.068), (0.016, 0.068), (0.03, 0.06), (0.064, 0.036), (0.088, 0.01), (0.092, 0.0),
        (0.08, 0.005), (0.056, 0.028), (0.02, 0.05), (0.0, 0.052),
    ], white, segments=12)
    shades.lathe((0.0, y, lip + 0.004), [
        (0.094, -0.012), (0.104, -0.006), (0.104, 0.006), (0.094, 0.012), (0.084, 0.006), (0.084, -0.006), (0.094, -0.012),
    ], white, segments=12)
    # The bulb hangs well below the lip, or the shade hides it from the camera.
    bulbs.lathe((0.0, y, lip - 0.04), [
        (0.0, -0.068), (0.037, -0.056), (0.06, -0.026), (0.066, 0.004), (0.055, 0.036), (0.033, 0.058), (0.0, 0.064),
    ], white, segments=10)
    # The string comes down from the rods straight above the shade.
    turn = math.acos(min(1.0, abs(y) / ARCH_HALF) ** (ARCH_SQUARE / 2.0))
    hang, _ = arch_line(1 if y > 0 else -1, 1.0 + turn)
    faces = twisted(
        cord, [Vector((0.0, y, hang.z)), Vector((0.0, y, lip + 0.064))], 0.012, ROPE, segments=5, turns=1.0,
        across=(0.0, 1.0, 0.0),
    )
    cord.paint(faces[-2:], ROPE * 0.8)


def catkin(cord, root, length, lean):
    """One hazel catkin hanging from `root`."""
    points = [root + Vector((lean[0] * t * t, lean[1] * t * t, -length * t)) for t in (0.0, 0.3, 0.65, 1.0)]
    cord.tube(points[:2], 0.004, albedo("crop_leaf") * 0.8, segments=3, caps="flat")
    faces = twisted(cord, points[1:], 0.014, CATKIN, segments=5, turns=1.0, across=(1.0, 0.0, 0.0))
    cord.paint(faces[-2:], CATKIN * 0.85)


def build_hazel_light_arch(poles, shades, cords, bulbs):
    rng = Random(83)
    wood, clay, cord, glass = Model(), Model(), Model(), Model()
    tips = []
    for side, rods in ARCH_RODS.items():
        for lane, layer, end, tone in rods:
            places = [0.0, 0.34, 0.68, 1.0]
            last = 1.0 + math.radians(end)
            steps = round(math.radians(end) / math.radians(9.0))
            places += [1.0 + (last - 1.0) * step / steps for step in range(1, steps + 1)]
            points = [arch_rod_point(side, place, lane, layer) for place in places]
            radii = [mix(ARCH_ROD[0], ARCH_ROD[1], smooth(max(0.0, (place - 1.6) / (last - 1.6)))) for place in places]
            faces = wood.tube(points, radii, PLANK * tone, segments=6, caps="flat")
            wood.paint(faces[-1:], PLANK_END * 0.92)
            tips.append((points[-1], (points[-1] - points[-2]).normalized(), side))
        for place, turns in ARCH_TIES:
            arch_tie(cord, side, place, turns)
    arch_tie(cord, -1, 1.0 + math.pi / 2, 3)
    for y, lip in ARCH_LAMPS:
        arch_lamp(clay, glass, cord, y, lip)

    def leaves(root, heading, count, length):
        for index in range(count):
            swing = (index - (count - 1) / 2) * 1.1 + rng.uniform(-0.2, 0.2)
            along = Vector((
                rng.uniform(-0.25, 0.25),
                heading.y * math.cos(swing) - heading.z * math.sin(swing),
                heading.y * math.sin(swing) + heading.z * math.cos(swing),
            ))
            face = Vector((1.0 if index % 2 == 0 else -1.0, 0.0, 0.25))
            cord.leaf(
                root, along, face, length * rng.uniform(0.85, 1.1), HAZEL_LEAF[rng.randrange(len(HAZEL_LEAF))],
                half_width=0.42, fold=0.5, arch=-0.12, value=rng.uniform(0.92, 1.05),
            )

    # Leaves at four of the six tips, and catkins under the other two.
    for index, (tip, heading, side) in enumerate(tips):
        if index % 3 == 1:
            for lean in (-1, 1):
                catkin(cord, tip + Vector((lean * 0.012, 0.0, -0.01)), rng.uniform(0.07, 0.09), (lean * 0.02, -side * 0.01))
        else:
            # Drooping a little, to stay under the height the game allows.
            leaves(tip - heading * 0.01, (heading - Vector((0.0, 0.0, 0.3))).normalized(), 2, 0.1)
    # A sprig on each shoulder, where it shows against the garden: leaves
    # that reach out and catkins that hang down the outside of the arch.
    for side in (-1, 1):
        point, out = arch_line(side, 1.0 + math.radians(48.0))
        root = point + out * (ARCH_LAYER + ARCH_ROD[0] - 0.006)
        leaves(root, Vector((0.0, side * 0.94, 0.34)), 3, 0.11)
        for index, lean in enumerate((-1, 0, 1)):
            catkin(
                cord, root + Vector((lean * 0.024, side * (0.012 + 0.012 * index), -0.004)),
                rng.uniform(0.1, 0.13), (lean * 0.02, side * 0.03),
            )

    low, high = wood.bounds()
    if low.z < -1e-6 or high.z > ARCH_TOP or max(-low.y, high.y) > 0.5 or high.x - low.x > 0.125:
        raise RuntimeError(f"HazelLightArch rods: {low} to {high}")
    for model, name in ((clay, "shades"), (cord, "cords"), (glass, "bulbs")):
        part_low, part_high = model.bounds()
        if max(-part_low.x, part_high.x) > ARCH_THIN or max(-part_low.y, part_high.y) > 0.505 or part_high.z > ARCH_TOP:
            raise RuntimeError(f"HazelLightArch {name}: {part_low} to {part_high}")
    if glass.bounds()[0].z < 1.16:
        raise RuntimeError(f"HazelLightArch: a bulb hangs at {glass.bounds()[0].z:.3f}")
    triangles = wood.commit(poles) + clay.commit(shades) + cord.commit(cords) + glass.commit(bulbs)
    vertex_colour(poles.data.materials[0], tint_name="HazelLightArch timber")
    vertex_coloured(cords.data.materials[0], 0.8, double_sided=True)
    # The shades keep their flat terracotta; the game gives the bulbs its own glass.
    for obj in (shades, bulbs):
        for attribute in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attribute)
    return triangles


# -------------------------------------------------------- roof tile lantern
# Built by party-pass-lights-summer.py. Four half-round roof tiles stand on
# their wide ends in a ring, backs out, and lean together over a candle.
# The tiles stand on the axes, so the camera looks through a gap between
# two of them at the flame from every rotation of the block.
TILE_FOOT = (0.152, 0.076)  # At the ground: the tile's middle line from the candle, and its radius.
TILE_HEAD = (0.078, 0.052)  # The same at the tile's top.
TILE_THICK = 0.02
TILE_ARC = 10  # Faces round the half circle.
TILE_LIP = 0.014  # The rounded top edge.
TILE_REACH = 0.245
# One row a tile, from +X round to -Y: height, turn off its axis in degrees, tone.
TILES = [(0.385, 3.0, 1.0), (0.37, -4.0, 0.88), (0.38, 2.0, 1.1), (0.362, -2.0, 0.94)]
TERRACOTTA = albedo("terracotta")
CANDLE = [
    (0.0, 0.0), (0.047, 0.0), (0.05, 0.012), (0.05, 0.118), (0.047, 0.13),
    (0.038, 0.132), (0.03, 0.124), (0.0, 0.12),
]
FLAME = [(0.0, 0.0), (0.026, 0.012), (0.04, 0.04), (0.042, 0.066), (0.032, 0.098), (0.016, 0.126), (0.0, 0.146)]
FLAME_FOOT = 0.118


def roof_tile(model, index, high, turn, value):
    """One tapered half-round tile, a closed shell, leaning to the middle."""
    angle = index * math.pi / 2 + math.radians(turn)
    out = Vector((math.cos(angle), math.sin(angle), 0.0))
    side = Vector((-out.y, out.x, 0.0))

    def ring(z, thick):
        t = z / high
        middle = mix(TILE_FOOT[0], TILE_HEAD[0], t)
        radius = mix(TILE_FOOT[1], TILE_HEAD[1], t)

        def at(reach, turn_round, inward=0.0):
            return out * (middle + reach * math.cos(turn_round) - inward) + side * reach * math.sin(turn_round) + UP * z

        quarter = math.pi / 2
        arc = [-quarter + math.pi * step / TILE_ARC for step in range(TILE_ARC + 1)]
        return (
            [at(radius + thick / 2, turn_round) for turn_round in arc]
            # The long edges are rounded, not cut square.
            + [at(radius, quarter, thick * 0.32)]
            + [at(radius - thick / 2, turn_round) for turn_round in reversed(arc)]
            + [at(radius, -quarter, thick * 0.32)]
        )

    bands, caps, _made = model.rings(
        [ring(0.0, TILE_THICK), ring(high - TILE_LIP, TILE_THICK), ring(high, TILE_THICK * 0.5)],
        cap_start=True, cap_end=True,
    )

    def colour(co):
        t = co.z / high
        middle = mix(TILE_FOOT[0], TILE_HEAD[0], t)
        radius = mix(TILE_FOOT[1], TILE_HEAD[1], t)
        reach = math.hypot(co.dot(out) - middle, co.dot(side))
        # Fired paler toward the top, darker in the hollow, worn pale on the lip.
        shade = value * mix(0.98, 1.2, t) * (0.84 if reach < radius - TILE_THICK * 0.2 else 1.0)
        return mix(TERRACOTTA * shade, END_PALE, 0.22 if co.z > high - TILE_LIP * 0.5 else 0.0)

    model.paint_verts([face for band in bands for face in band] + caps, colour)


def build_roof_tile_lantern(tiles, core, glow):
    """`tiles` takes the four roof tiles, `core` the candle, `glow` its flame."""
    clay, wax, flame = Model(), Model(), Model()
    for index, (high, turn, value) in enumerate(TILES):
        roof_tile(clay, index, high, turn, value)
    white = Vector((1.0, 1.0, 1.0))
    wax.lathe((0.0, 0.0, 0.0), CANDLE, white, segments=12)
    # Wax that ran down the side and set.
    for turn, drop in ((0.6, 0.06), (2.5, 0.04), (4.3, 0.075)):
        way = Vector((math.cos(turn), math.sin(turn), 0.0))
        wax.tube(
            [way * 0.046 + UP * 0.128, way * 0.054 + UP * (0.128 - drop * 0.5), way * 0.054 + UP * (0.128 - drop)],
            [0.009, 0.01, 0.012], white, segments=5,
        )
    flame.lathe((0.0, 0.0, FLAME_FOOT), FLAME, white, segments=10)
    low, high = clay.bounds()
    if max(-low.x, high.x, -low.y, high.y) > TILE_REACH or low.z < -1e-6 or not 0.35 <= high.z <= 0.4:
        raise RuntimeError(f"RoofTileLantern: {low} to {high}")
    triangles = clay.commit(at_origin(tiles)) + wax.commit(at_origin(core)) + flame.commit(at_origin(glow))
    vertex_coloured(tiles.data.materials[0], 0.55)
    # The candle keeps its flat cream; the game gives the flame its own glow.
    for obj in (core, glow):
        for attribute in list(obj.data.color_attributes):
            obj.data.color_attributes.remove(attribute)
    return triangles


# --------------------------------------------------------- autumn entrances
# Built by party-pass-autumn.py. The garland and the wreath hang on the +Y
# face of their posts, toward the camera. The game sways them about the
# points in `autumnEntranceSway` (packages/js/src/autumnEntrances), so the
# ends of the rope stay exactly there.
ENTRANCE_POST = albedo("timber_light")
ENTRANCE_END = mix(albedo("timber_light"), albedo("end_grain"), 0.75)
# Hanging leaves are lit from above as much as from the side they face, so
# they keep their colours when the block is turned out of the sun.
ENTRANCE_SKY = 0.55
GARLAND_POSTS = 0.34  # The two posts stand this far from the middle.
GARLAND_POST = (0.1, 0.9)  # Width and height of a post.
GARLAND_HOOK = (0.07, 0.84)  # Y and Z of both rope ends: the sway roots.
GARLAND_SAG = 0.17
GARLAND_ROPE = 0.009
GARLAND_STATIONS = 22
# Small pumpkins hang under the fringe of leaves, where they show against
# the garden: (place along the rope from 0 to 1, radius, length of string).
GARLAND_PUMPKINS = [(0.25, 0.05, 0.075), (0.5, 0.064, 0.085), (0.75, 0.052, 0.07)]
# Acorns: (place along the rope, side of it, length of the stalk).
GARLAND_ACORNS = [(0.11, 1, 0.06), (0.365, 1, 0.1), (0.4, -1, 0.07), (0.6, -1, 0.075), (0.635, 1, 0.105), (0.89, 1, 0.065)]
GARLAND_REACH = 0.425
PUMPKIN = albedo("pumpkin")
PUMPKIN_GROOVE = albedo("pumpkin_shade") * 0.92
PUMPKIN_LIGHT = albedo("pumpkin_light")
PUMPKIN_STEM = mix(albedo("trunk"), albedo("crop_leaf"), 0.35) * 0.8


def entrance_post(model, x, width, high):
    """A square post straight into the ground, pale end grain on top."""
    faces = timber(model, (x, 0.0, 0.0), (x, 0.0, high), width, width, ENTRANCE_POST, ends=ENTRANCE_END, radius=0.03)
    sides = [face for face in faces if abs(face.normal.z) <= 0.9]
    # Weathered darker toward the ground.
    model.paint_verts(sides, lambda co: ENTRANCE_POST * mix(0.8, 1.04, smooth(co.z / high)))


def rope_round_post(model, x, width, z, turns=2):
    """Rope wound round a square post: one closed loop a turn."""
    reach = width / 2 + GARLAND_ROPE * 0.8
    for turn in range(turns):
        loop = []
        for step in range(16):
            angle = math.tau * step / 16
            cosine, sine = math.cos(angle), math.sin(angle)
            # A rounded square, as the post is.
            loop.append(Vector((
                x + reach * math.copysign(abs(cosine) ** 0.45, cosine),
                reach * math.copysign(abs(sine) ** 0.45, sine),
                z + (turn - (turns - 1) / 2) * GARLAND_ROPE * 2.1,
            )))
        twisted(model, loop, GARLAND_ROPE, ROPE, segments=5, closed=True, turns=0.5)


def small_acorn(model, top, length, radius, stalk):
    """An acorn hanging by its stalk from `top`, cap up."""
    top = Vector(top)
    tip = top - UP * (stalk + length)
    nut, _ = model.lathe(
        tip, [(0.0, 0.0), (0.3 * radius, 0.03 * length), (0.78 * radius, 0.2 * length), (radius, 0.42 * length),
              (0.95 * radius, 0.6 * length), (0.0, 0.64 * length)],
        ACORN_NUT_COLOUR, segments=7,
    )
    model.paint_verts(nut, lambda co: mix(ACORN_NUT_LIGHT, ACORN_NUT_COLOUR * 0.92, smooth((co.z - tip.z) / (length * 0.5))))
    tones = iter([ACORN_CAP_COLOUR * 0.85, ACORN_CAP_LIGHT, ACORN_CAP_COLOUR, ACORN_CAP_LIGHT])
    model.lathe(
        tip, [(1.1 * radius, 0.55 * length), (1.2 * radius, 0.68 * length), (1.02 * radius, 0.85 * length),
              (0.5 * radius, 0.96 * length), (0.0, length)],
        lambda _radius, _height: next(tones), segments=7,
    )
    model.tube([tip + UP * length * 0.97, top], 0.005, ACORN_CAP_COLOUR * 0.8, segments=3, caps="flat")


def small_pumpkin(model, hook, radius, string, turn=0.0):
    """A little pumpkin hanging by its stem on a string from `hook`."""
    hook = Vector(hook)
    top = hook - UP * string
    model.tube([hook, top], 0.004, ROPE * 0.9, segments=3, caps="flat")
    high = radius * 0.8
    centre = top - UP * (high + radius * 0.5)
    lobes = 6

    def ribbed(direction):
        angle = math.atan2(direction.y, direction.x) - turn
        return 1.0 - 0.1 * (0.5 - 0.5 * math.cos(lobes * angle))

    def shade(co):
        angle = math.atan2(co.y - centre.y, co.x - centre.x) - turn
        groove = 0.5 - 0.5 * math.cos(lobes * angle)
        height = (co.z - centre.z) / high
        return mix(mix(PUMPKIN, PUMPKIN_LIGHT, max(0.0, height) * 0.5), PUMPKIN_GROOVE, groove * 0.85)

    faces = model.blob(
        centre, (radius, radius, high), PUMPKIN, segments=lobes * 2, rings=6, shape=ribbed,
        matrix=None,
    )
    model.paint_verts(faces, shade)
    model.tube(
        [centre + UP * high * 0.86, centre + UP * (high + radius * 0.22), top],
        [radius * 0.24, radius * 0.17, radius * 0.13], PUMPKIN_STEM, segments=5, caps="flat",
    )


def garland_point(place):
    """The rope from the left hook to the right, `place` from 0 to 1."""
    return Vector((
        -GARLAND_POSTS + 2 * GARLAND_POSTS * place,
        GARLAND_HOOK[0],
        GARLAND_HOOK[1] - GARLAND_SAG * (1.0 - (2.0 * place - 1.0) ** 2),
    ))


def build_autumn_garland(support, foliage):
    rng = Random(61)
    wood, leaves = Model(), Model()
    for side in (-1, 1):
        entrance_post(wood, side * GARLAND_POSTS, *GARLAND_POST)
        rope_round_post(wood, side * GARLAND_POSTS, GARLAND_POST[0], GARLAND_HOOK[1])

    faces = twisted(
        leaves, [garland_point(step / GARLAND_STATIONS) for step in range(GARLAND_STATIONS + 1)],
        GARLAND_ROPE, ROPE, segments=5, turns=1.0, across=(0.0, 1.0, 0.0),
    )
    leaves.paint(faces[-2:], ROPE * 0.8)
    for place, radius, string in GARLAND_PUMPKINS:
        small_pumpkin(leaves, garland_point(place), radius, string, turn=place * 7.0)
    for place, side, stalk in GARLAND_ACORNS:
        small_acorn(
            leaves, garland_point(place) + Vector((0.0, side * 0.014, -GARLAND_ROPE * 0.5)), 0.082, 0.028, stalk,
        )

    # The fringe: folded leaves all along the rope, on its front and back,
    # swinging left and right of straight down.
    stations = 19
    roles = [0, 2, 1, 3, 0, 1, 2, 0, 3, 1]
    for station in range(stations):
        place = 0.05 + 0.9 * station / (stations - 1)
        for side in (1, -1):
            turn = station * 2 + (side > 0)
            swing = math.radians((28.0 if turn % 2 else -28.0) + rng.uniform(-16.0, 16.0))
            root = garland_point(place + rng.uniform(-0.012, 0.012)) + Vector((0.0, side * 0.01, -0.002))
            leaves.leaf(
                root, Vector((math.sin(swing), side * 0.16, -math.cos(swing))),
                Vector((math.sin(swing) * 0.3, side, 0.2)), rng.uniform(0.1, 0.14),
                LEAF_ROLES[roles[turn % len(roles)]],
                half_width=0.4, fold=0.8, arch=0.05, value=rng.uniform(0.9, 1.05),
                shade_out=Vector((0.0, side, ENTRANCE_SKY)),
            )
        # Shorter leaves stand up off the rope and hide it, front and back by turns.
        side = 1 if station % 2 else -1
        swing = math.radians(180.0 + (55.0 if station % 4 < 2 else -55.0) + rng.uniform(-18.0, 18.0))
        root = garland_point(place + 0.024) + Vector((0.0, side * 0.008, 0.002))
        leaves.leaf(
            root, Vector((math.sin(swing), side * 0.2, -math.cos(swing))),
            Vector((0.0, side, -0.25)), rng.uniform(0.075, 0.095),
            LEAF_ROLES[roles[(station * 3 + 1) % len(roles)]],
            half_width=0.4, fold=0.8, arch=0.05, value=rng.uniform(0.92, 1.05),
            shade_out=Vector((0.0, side, ENTRANCE_SKY)),
        )

    low, high = leaves.bounds()
    if max(-low.x, high.x, -low.y, high.y) > GARLAND_REACH or high.z > GARLAND_POST[1]:
        raise RuntimeError(f"AutumnGarland foliage: {low} to {high}")
    triangles = wood.commit(support) + leaves.commit(foliage)
    vertex_coloured(support.data.materials[0], 0.55)
    vertex_coloured(foliage.data.materials[0], 0.55, double_sided=True)
    return triangles


# The wreath: a ring of twigs covered in leaves that all run the same way
# round it, with berries and a bow. Its middle is the sway root on the face
# of the post.
WREATH_POST = (0.14, 0.94)  # Width and height of the post.
WREATH_CENTRE = Vector((0.0, 0.07, 0.73))
WREATH_RING = 0.168
WREATH_STATIONS = 22
# Rows of leaves at every station: (degrees out of the ring's direction, how
# far out of the ring the leaf starts, how far off the post, shortest and
# longest leaf, share of a station the row is turned on).
WREATH_ROWS = [
    (40.0, 0.014, 0.03, 0.115, 0.135, 0.0),
    (-36.0, -0.014, 0.036, 0.085, 0.1, 0.3),
    (4.0, 0.0, 0.05, 0.1, 0.12, 0.55),
]
# The colours run round the wreath in soft patches.
WREATH_ROLES = [0, 0, 1, 2, 2, 3, 2, 1, 0, 1, 1, 2, 3, 3, 2, 1, 0, 0, 1, 2, 3, 2]
WREATH_BERRIES = [28.0, 118.0, 162.0, 222.0, 338.0]  # Degrees round the ring, from +X.
WREATH_BERRY = 0.021
WREATH_REACH = 0.32
WREATH_TOP = 1.04
WREATH_BERRY_RED = albedo("ripe_red") * 0.92
RIBBON = mix(albedo("cream"), albedo("hay"), 0.2)
RIBBON_SHADE = mix(albedo("cream"), albedo("hay"), 0.55) * 0.84


def wreath_point(angle, reach=WREATH_RING, off=0.0):
    return WREATH_CENTRE + Vector((math.cos(angle) * reach, off, math.sin(angle) * reach))


def ribbon_tail(model, start, bend, end, width):
    """One tail of the bow: a flat band that ends in a slanted cut."""
    steps = 5
    side = Vector((1.0, 0.0, 0.0)) * width / 2
    rows = []
    for step in range(steps + 1):
        t = step / steps
        point = curve(start, bend, end, t)
        # The cut runs down toward the outside.
        drop = UP * (0.018 if step == steps else 0.0)
        lean = 1.0 if end.x > start.x else -1.0
        rows.append((
            model.bm.verts.new(point - side + (drop if lean < 0 else Vector())),
            model.bm.verts.new(point + side + (drop if lean > 0 else Vector())),
            mix(RIBBON, RIBBON_SHADE, 0.6 * (1 - t)),
        ))
    faces = []
    for (a, b, low), (c, d, high) in zip(rows, rows[1:]):
        face = model.bm.faces.new((a, b, d, c))
        face.smooth = True
        for loop, colour in zip(face.loops, (low, low, high, high)):
            loop[model.colour] = (*colour, 1.0)
        faces.append(face)
    return faces


def ribbon_bow(model, knot):
    """A plump bow: two loops pinched at the knot, and two tails."""
    for side in (-1, 1):
        def pinched(direction, side=side):
            # Narrow at the knot, full at the far end of the loop.
            return mix(0.4, 1.0, smooth((direction.x * side + 1.0) / 2.0))

        faces = model.blob(
            knot + Vector((side * 0.064, 0.0, 0.018)), (0.068, 0.024, 0.044), RIBBON, segments=8, rings=5,
            shape=pinched,
        )
        model.paint_verts(faces, lambda co, side=side: mix(RIBBON_SHADE, RIBBON, smooth(abs(co.x - knot.x) / 0.085)))
        ribbon_tail(
            model, knot + Vector((side * 0.01, 0.004, -0.01)), knot + Vector((side * 0.036, 0.014, -0.085)),
            knot + Vector((side * 0.074, 0.002, -0.18)), 0.044,
        )
    model.blob(knot, (0.025, 0.024, 0.028), RIBBON * 0.94, segments=6, rings=4)


def build_autumn_wreath_post(support, foliage):
    rng = Random(73)
    wood, leaves = Model(), Model()
    entrance_post(wood, 0.0, *WREATH_POST)

    # The ring of twigs: it shows between the leaves and from behind.
    count = 20
    twisted(
        leaves, [wreath_point(math.tau * step / count, off=0.022) for step in range(count)],
        0.02, albedo("trunk") * 0.8, segments=5, closed=True, turns=0.5, across=(0.0, 1.0, 0.0),
    )
    forward = Vector((0.0, 1.0, 0.0))
    for station in range(WREATH_STATIONS):
        for row, (spread, start, off, shortest, longest, turned) in enumerate(WREATH_ROWS):
            angle = math.tau * (station + turned) / WREATH_STATIONS
            out = Vector((math.cos(angle), 0.0, math.sin(angle)))
            round_ring = Vector((-out.z, 0.0, out.x))
            swing = math.radians(spread + rng.uniform(-12.0, 12.0))
            along = round_ring * math.cos(swing) + out * math.sin(swing) + forward * rng.uniform(0.08, 0.26)
            role = WREATH_ROLES[(station + row * 5) % len(WREATH_ROLES)]
            leaves.leaf(
                wreath_point(angle, WREATH_RING + start, off), along, forward + out * math.sin(swing) * 0.35,
                rng.uniform(shortest, longest), LEAF_ROLES[role],
                half_width=0.4, fold=0.8, arch=0.05, value=rng.uniform(0.9, 1.06),
                shade_out=forward + UP * ENTRANCE_SKY,
            )
        # A row on the back, for the view from behind the post.
        angle = math.tau * (station + 0.5) / WREATH_STATIONS
        out = Vector((math.cos(angle), 0.0, math.sin(angle)))
        if station % 2 or abs(out.x) * WREATH_RING < WREATH_POST[0] / 2 + 0.02:
            continue
        swing = math.radians(24.0 + rng.uniform(-12.0, 12.0))
        leaves.leaf(
            wreath_point(angle, WREATH_RING + 0.01, 0.01),
            Vector((-out.z, 0.0, out.x)) * math.cos(swing) + out * math.sin(swing), -forward,
            rng.uniform(0.115, 0.135), LEAF_ROLES[WREATH_ROLES[(station + 9) % len(WREATH_ROLES)]],
            half_width=0.4, fold=0.5, arch=0.03, value=rng.uniform(0.9, 1.06),
            shade_out=-forward + UP * ENTRANCE_SKY,
        )
    for index, degrees in enumerate(WREATH_BERRIES):
        angle = math.radians(degrees)
        middle = wreath_point(angle, WREATH_RING + (0.012 if index % 2 else -0.016), 0.078)
        for berry in range(3):
            turn = angle + math.tau * berry / 3 + index
            centre = middle + Vector((math.cos(turn), 0.0, math.sin(turn))) * WREATH_BERRY * 1.05
            centre.y += 0.006 * berry
            faces = leaves.blob(centre, (WREATH_BERRY,) * 3, WREATH_BERRY_RED, segments=7, rings=4)
            leaves.paint_verts(
                faces, lambda co, centre=centre: WREATH_BERRY_RED * mix(0.8, 1.12, smooth((co.z - centre.z) / WREATH_BERRY * 0.5 + 0.5)),
            )
    ribbon_bow(leaves, wreath_point(-math.pi / 2, WREATH_RING + 0.012, 0.085))

    low, high = leaves.bounds()
    if max(-low.x, high.x) > WREATH_REACH or high.y > 0.2 or high.z > WREATH_TOP:
        raise RuntimeError(f"AutumnWreathPost foliage: {low} to {high}")
    triangles = wood.commit(support) + leaves.commit(foliage)
    vertex_coloured(support.data.materials[0], 0.55)
    vertex_coloured(foliage.data.materials[0], 0.55, double_sided=True)
    return triangles
