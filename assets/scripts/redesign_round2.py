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
    BARK,
    BARK_RIDGES,
    END_PALE,
    END_RING,
    LEAF_ROLES,
    SPLIT_FRESH,
    SPLIT_HEART,
    UP,
    Model,
    albedo,
    mix,
    moss_cushion,
    smooth,
    surface,
    tone,
)
from touchup_garden import mushroom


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


def twisted(model, points, radius, colour, segments=6, closed=False, turns=1.0, flatten=1.0):
    """A rod of twisted withies along a line: a tube whose light and dark
    strands wind round it. Returns the faces."""
    points = [Vector(point) for point in points]
    count = len(points)
    rings = []
    for index, point in enumerate(points):
        before = points[(index - 1) % count] if closed else points[max(0, index - 1)]
        after = points[(index + 1) % count] if closed else points[min(count - 1, index + 1)]
        tangent = (after - before).normalized()
        side = tangent.cross(UP)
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
