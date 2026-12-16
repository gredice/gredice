"""Shingled roofs and straw bedding for the animal homes and the bird house.

`party-pass-homes.py` calls `gable_roof`, `lean_roof`, `slab_roof` and
`bedding` for the eight animal homes, and `generate-party-core.py` calls
`build_bird_house`, for the nine homes touched up on 2026-12-16.

A roof is a thin deck with courses of boards on it, as a shingled shed has.
Every board is a wedge: it lies on the deck at its upper end, where the
course above covers it, and stands a board's thickness proud at its lower
end, the butt. Courses break joint like brickwork, and each board has its
own length, a slight tilt and its own shade, so the roof reads as laid by
hand from the garden camera. The whole roof stays inside the plain slab it
replaces: same underside, same eaves, same height.

Shades are vertex colours in `Color` that multiply the roof material's
colour, so a roof keeps the red it shares with code
(`animalHomePalette.ts`) and one material. Bedding is tinted the same way
over the hay role. Units are game units, Z up; nothing is random beyond the
seeds listed at each call.
"""

import math
from random import Random

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

import party_style

TINT_NODE = "Home tint"

# Shades of one roof red, as cut from different boards.
BOARD_TONES = (1.0, 0.86, 0.95, 0.8, 1.06, 0.9)
# The deck shows in the joints and under the eaves, a tone deeper.
DECK_TONE = 0.7
RIDGE_TONE = 0.9
# Neighbours in a course run this far into each other, so no light shows
# through a joint from any side; their chamfers draw the line between them.
BOARD_JOINT = 0.004
END_CHAMFER = 0.6


# ------------------------------------------------------------------ colours
def tint_layer(bm):
    return bm.loops.layers.float_color.get("Color") or bm.loops.layers.float_color.new("Color")


def paint(bm, faces, tone):
    """Tints faces: one multiplier, or (r, g, b) multipliers. None leaves
    a mesh that carries no tints as it is."""
    if tone is None:
        return faces
    layer = tint_layer(bm)
    value = (tone, tone, tone, 1.0) if isinstance(tone, (int, float)) else (*tone, 1.0)
    for face in faces:
        if face.is_valid:
            for loop in face.loops:
                loop[layer] = value
    return faces


def finish_tints(bm):
    """Leaves faces no builder tinted at the material's own colour."""
    layer = bm.loops.layers.float_color.get("Color")
    if layer is None:
        return False
    for face in bm.faces:
        for loop in face.loops:
            if loop[layer][3] < 0.5:
                loop[layer] = (1.0, 1.0, 1.0, 1.0)
    return True


def tint_material(material):
    """Multiplies the material's flat colour by the `Color` attribute.

    The constant stays the base colour factor of the exported material and
    the attribute becomes COLOR_0. Safe to run again: the nodes are reused.
    """
    tree = material.node_tree
    base = party_style.principled(material).inputs["Base Color"]
    colour = next((node for node in tree.nodes if node.type == "VERTEX_COLOR"), None)
    if colour is None:
        colour = tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Color"
    mix = tree.nodes.get(TINT_NODE)
    if mix is None:
        mix = tree.nodes.new("ShaderNodeMix")
        mix.name = TINT_NODE
    mix.data_type = "RGBA"
    mix.blend_type = "MULTIPLY"
    mix.inputs[0].default_value = 1.0
    # The passes set the flat colour on the base socket before this runs,
    # also when a tint from an earlier run is still linked to it.
    mix.inputs[6].default_value = base.default_value
    tree.links.new(colour.outputs["Color"], mix.inputs[7])
    tree.links.new(mix.outputs[2], base)


def tint_object(obj):
    """Wires every material of a tinted mesh to its `Color` attribute."""
    attributes = obj.data.color_attributes
    for attribute in [item for item in attributes if item.name != "Color"]:
        attributes.remove(attribute)
    attributes.active_color_name = "Color"
    attributes.render_color_index = attributes.find("Color")
    for slot in obj.material_slots:
        tint_material(slot.material)


# ------------------------------------------------------------------- boards
def outward(bm, faces, face, direction):
    """Makes the faces of one shell agree, with `face` fronting `direction`.

    An open shell has no inside to tell by, so one known face decides.
    """
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    face.normal_update()
    if face.normal.dot(direction) < 0:
        bmesh.ops.reverse_faces(bm, faces=faces)


def board(bm, matrix, u, s, heights, radius, tone, floor=-0.004, turn=(0.0, 0.0)):
    """One chamfered board in the frame `matrix` (across, down slope, out).

    It spans `u` across and `s` down the slope, and its top rises from
    `heights[0]` at the upper end to `heights[1]` at the butt. The butt is
    chamfered by `radius` and both ends by a little less, so the joints stay
    fine lines; the upper end is cut square, since the next course covers
    it. `turn` rolls and twists it about its middle.
    """
    (u0, u1), (s0, s1), (h0, h1) = u, s, heights
    rise = (h1 - h0) / (s1 - s0)
    end = radius * END_CHAMFER
    low0, low1 = max(h0 - end, floor + 0.002), h1 - radius
    points = [
        (u0, s0, floor), (u1, s0, floor), (u1, s1, floor), (u0, s1, floor),
        (u0, s0, low0), (u1, s0, low0), (u1, s1, low1), (u0, s1, low1),
        (u0 + end, s0, h0), (u1 - end, s0, h0),
        (u1 - end, s1 - radius, h1 - rise * radius), (u0 + end, s1 - radius, h1 - rise * radius),
    ]
    middle = Vector(((u0 + u1) / 2, (s0 + s1) / 2, 0.0))
    local = Matrix.Translation(middle) @ Euler((0.0, turn[0], turn[1])).to_matrix().to_4x4() @ Matrix.Translation(-middle)
    verts = [bm.verts.new(matrix @ (local @ Vector(point))) for point in points]
    quads = [
        (3, 2, 1, 0),
        (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7),
        (4, 5, 9, 8), (5, 6, 10, 9), (6, 7, 11, 10), (7, 4, 8, 11),
        (8, 9, 10, 11),
    ]
    faces = [bm.faces.new([verts[index] for index in quad]) for quad in quads]
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    return paint(bm, faces, tone)


def course_joints(width, count, shift, rng):
    """Joint positions across one course of `count` boards, breaking joint
    with its neighbours by `shift` of a board."""
    step = width / count
    joints = [0.0]
    position = step * (shift if shift > 0 else 1.0)
    while position < width - step * 0.3:
        joints.append(position + rng.uniform(-0.1, 0.1) * step)
        position += step
    return joints + [width]


def shingles(bm, matrix, width, run, courses, split, thickness, seed, top=0.0, radius=0.018, lap=0.35, rise=0.012):
    """Courses of boards over a `width` x `run` slope, eave at s = run.

    `split` is the number of boards across a course. `top` is where the
    highest course starts, under a ridge or a trim board. A board runs
    `lap` of a course under the course above and is `rise` thick there.
    """
    rng = Random(seed)
    exposure = (run - top) / courses
    faces = []
    for course in range(courses):
        butt = run - course * exposure
        start = max(top, butt - exposure * (1 + lap))
        joints = course_joints(width, split, (0.5, 0.0, 0.3, 0.7)[course % 4], rng)
        for index, (left, right) in enumerate(zip(joints, joints[1:])):
            # Boards differ a little in length; the eave course stays in line
            # with the roof it replaces.
            cut = rng.uniform(0.0, 0.012) if course == 0 else rng.uniform(-0.012, 0.016)
            tone = BOARD_TONES[(course * 2 + index * 3 + seed) % len(BOARD_TONES)] * rng.uniform(0.97, 1.03)
            turn = (rng.uniform(-0.012, 0.012), rng.uniform(-0.01, 0.01))
            faces += board(
                bm, matrix,
                (left - (BOARD_JOINT / 2 if index else 0.0), right + (BOARD_JOINT / 2 if right < width else 0.0)),
                (start, butt - cut), (rise, thickness - 0.004), radius, tone, turn=turn,
            )
    return faces


def frame(origin, across, down):
    """Matrix of a slope: X across, Y down the slope, Z out of the roof."""
    across, down = Vector(across).normalized(), Vector(down).normalized()
    out = across.cross(down)
    if out.z < 0:
        out = -out
    matrix = Matrix.Identity(4)
    for row in range(3):
        matrix[row][0], matrix[row][1], matrix[row][2], matrix[row][3] = across[row], down[row], out[row], origin[row]
    return matrix


def chamfer_box(bm, matrix, low, high, radius, tone, open_top=False, grounded=False):
    """A box with every edge chamfered once, built in a fixed vertex order.

    `open_top` leaves out the +Z face, for a deck the boards cover: a hidden
    face that looks up would still take snow, which shows between boards.
    `grounded` cuts the box off square at -Z and leaves that face out, for
    timber that stands on the ground.
    """
    low, high = Vector(low), Vector(high)
    corners = {}
    for sx in (0, 1):
        for sy in (0, 1):
            for sz in (0, 1):
                sign = (sx, sy, sz)
                corner = Vector([high[axis] if sign[axis] else low[axis] for axis in range(3)])
                inward = [(-radius if sign[axis] else radius) for axis in range(3)]
                if grounded and not sz:
                    inward[2] = 0.0
                made = []
                for flat in range(3):
                    if grounded and not sz and flat == 2:
                        made.append(None)
                        continue
                    point = corner.copy()
                    for axis in range(3):
                        if axis != flat:
                            point[axis] += inward[axis]
                    made.append(bm.verts.new(matrix @ point))
                corners[sign] = made
    faces = []
    for axis in range(3):
        a, b = [other for other in range(3) if other != axis]
        for side in (0, 1):
            if axis == 2 and ((open_top and side == 1) or (grounded and side == 0)):
                continue
            ring = []
            for first, second in ((0, 0), (1, 0), (1, 1), (0, 1)):
                sign = [0, 0, 0]
                sign[axis], sign[a], sign[b] = side, first, second
                ring.append(corners[tuple(sign)][axis])
            faces.append(bm.faces.new(ring))
        # The four edges that run along this axis.
        for first in (0, 1):
            for second in (0, 1):
                if grounded and axis != 2 and second == 0:
                    continue
                start, end = [0, 0, 0], [0, 0, 0]
                start[a] = end[a] = first
                start[b] = end[b] = second
                end[axis] = 1
                start, end = corners[tuple(start)], corners[tuple(end)]
                faces.append(bm.faces.new((start[a], end[a], end[b], start[b])))
    faces += [bm.faces.new(made) for sign, made in corners.items() if sign[2] or not grounded]
    outward(bm, faces, faces[0], matrix.to_3x3() @ Vector((-1.0, 0.0, 0.0)))
    return paint(bm, faces, tone)


def deck_box(bm, matrix, width, run, thickness, inset=0.014, radius=0.012):
    """The deck under a slope: a slab hanging `thickness` below the frame."""
    return chamfer_box(
        bm, matrix, (inset, inset, -thickness), (width - inset, run - inset, 0.0), radius, DECK_TONE, True
    )


# -------------------------------------------------------------------- roofs
def gable_roof(bm, gable, y0, y1, courses, split, seed, deck=0.045, radius=0.018, rise=0.012):
    """Shingles on both slopes of a `Gable` from party-pass-homes.py.

    The deck keeps the gable's underside, so the walls still meet it, and
    the butts of the boards reach the top of the old roof.
    """
    cos, sin = math.cos(gable.pitch), math.sin(gable.pitch)
    thickness = gable.thickness - deck
    apex = gable.ridge - gable.drop + deck / cos
    run = (gable.half_width - thickness * sin) / cos
    faces = []
    # The deck: one folded slab under both slopes.
    reach = run - 0.014
    profile = [
        (reach * cos - deck * sin, apex - reach * sin - deck * cos),
        (reach * cos, apex - reach * sin),
        (0.0, apex),
        (-reach * cos, apex - reach * sin),
        (-(reach * cos - deck * sin), apex - reach * sin - deck * cos),
        (0.0, apex - deck / cos),
    ]
    low = [bm.verts.new((x, y0 + 0.014, z)) for x, z in profile]
    high = [bm.verts.new((x, y1 - 0.014, z)) for x, z in profile]
    slab = [bm.faces.new(low), bm.faces.new(list(reversed(high)))]
    for index in range(len(profile)):
        # The two faces under the boards stay open: see `chamfer_box`.
        if index in (1, 2):
            continue
        following = (index + 1) % len(profile)
        slab.append(bm.faces.new((low[index], low[following], high[following], high[index])))
    outward(bm, slab, slab[0], Vector((0.0, -1.0, 0.0)))
    faces += paint(bm, slab, DECK_TONE)
    for side in (1, -1):
        matrix = frame((0.0, y0 if side > 0 else y1, apex), (0.0, side, 0.0), (side * cos, 0.0, -sin))
        faces += shingles(
            bm, matrix, y1 - y0, run, courses, split, thickness, seed + (0 if side > 0 else 7),
            radius=radius, rise=rise,
        )
    return faces


def ridge(bm, faces):
    """Tints a ridge roll a shade apart from the boards beside it."""
    return paint(bm, faces, RIDGE_TONE)


def slope_roof(bm, matrix, width, run, size_z, courses, split, seed, deck, trim, radius):
    """Deck, shingles and an optional trim board along the top of a slope."""
    thickness = size_z - deck
    faces = deck_box(bm, matrix, width, run, deck)
    if trim:
        # A batten along the upper edge covers the ends of the top course.
        faces += board(bm, matrix, (0.0, width), (0.0, trim), (thickness - 0.002, thickness - 0.002), radius, RIDGE_TONE)
    faces += shingles(bm, matrix, width, run, courses, split, thickness, seed, top=trim * 0.6, radius=radius)
    return faces


def lean_roof(bm, lean, courses, split, seed, deck=0.055, trim=0.1, radius=0.02):
    """Shingles on a `Lean` from party-pass-homes.py, inside its old slab."""
    turn = Euler((lean.tilt, 0.0, 0.0)).to_matrix()
    half = lean.size / 2
    origin = lean.center + turn @ Vector((-half.x, -half.y, -half.z + deck))
    matrix = frame(origin, turn @ Vector((1.0, 0.0, 0.0)), turn @ Vector((0.0, 1.0, 0.0)))
    return slope_roof(bm, matrix, lean.size.x, lean.size.y, lean.size.z, courses, split, seed, deck, trim, radius)


def slab_roof(bm, centre, rotation, size, down, courses, split, seed, deck=0.045, radius=0.018):
    """Shingles in place of one tilted slab of a two-slab roof.

    `size` is the slab's (across slope, along ridge, thickness) and `down`
    is +1 or -1: the local X direction that runs down the slope.
    """
    turn = Euler(rotation).to_matrix()
    half = Vector(size) / 2
    origin = Vector(centre) + turn @ Vector((-down * half.x, -down * half.y, -half.z + deck))
    matrix = frame(origin, turn @ Vector((0.0, down, 0.0)), turn @ Vector((down, 0.0, 0.0)))
    return slope_roof(bm, matrix, size[1], size[0], size[2], courses, split, seed, deck, 0.0, radius)


# ------------------------------------------------------------------ bedding
def bedding(bm, centre, half, height, seed, corner=3.0, segments=16, tones=(0.8, 1.0)):
    """A trodden straw bed lying on the ground: low, soft and uneven.

    `half` is its reach in X and Y. `corner` squares the outline toward the
    stall it fills (2 is an ellipse). The middle is packed down and a tone
    deeper; the rim is loose and bright.
    """
    rng = Random(seed)
    centre = Vector(centre)
    layer = tint_layer(bm)
    rings = [(0.42, 1.0, tones[0]), (0.8, 0.82, (tones[0] + tones[1]) / 2), (1.0, 0.0, tones[1])]
    wobble = [1.0 + rng.uniform(-0.13, 0.1) for _ in range(segments)]
    lift = [rng.uniform(0.75, 1.15) for _ in range(segments)]
    shade = [rng.uniform(0.94, 1.05) for _ in range(segments)]

    def point(index, spread, rise):
        angle = math.tau * index / segments
        c, s = math.cos(angle), math.sin(angle)
        # A superellipse: rounder than a slab, squarer than a disc.
        scale = (abs(c) ** corner + abs(s) ** corner) ** (-1.0 / corner)
        reach = spread * scale * (wobble[index] if spread > 0.5 else 1.0)
        return centre + Vector((half[0] * reach * c, half[1] * reach * s, height * rise * lift[index]))

    middle = bm.verts.new(centre + Vector((0.0, 0.0, height)))
    loops = [[bm.verts.new(point(index, spread, rise)) for index in range(segments)] for spread, rise, _ in rings]
    faces = []

    def face(verts, values):
        made = bm.faces.new(verts)
        for loop, value in zip(made.loops, values):
            loop[layer] = (value, value, value, 1.0)
        faces.append(made)

    for index in range(segments):
        following = (index + 1) % segments
        face(
            (middle, loops[0][index], loops[0][following]),
            (tones[0], rings[0][2] * shade[index], rings[0][2] * shade[following]),
        )
        for (inner, (_, _, a)), (outer, (_, _, b)) in zip(zip(loops, rings), zip(loops[1:], rings[1:])):
            face(
                (inner[index], outer[index], outer[following], inner[following]),
                (a * shade[index], b * shade[index], b * shade[following], a * shade[following]),
            )
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    if sum(item.normal.z for item in faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=faces)
    return faces


# --------------------------------------------------------------- bird house
class Pitch:
    """The plain two-slab roof that `gable_roof` replaces with shingles:
    the top of its ridge, the reach of its eaves and how thick it was."""

    def __init__(self, half_width, ridge, pitch_deg, thickness):
        self.half_width = half_width
        self.ridge = ridge
        self.pitch = math.radians(pitch_deg)
        self.thickness = thickness
        self.drop = thickness / math.cos(self.pitch)


def beam(bm, start, end, width, depth, radius, tone):
    """A chamfered timber from `start` to `end`."""
    start, end = Vector(start), Vector(end)
    axis = end - start
    matrix = Matrix.Translation((start + end) / 2) @ axis.to_track_quat("Y", "Z").to_matrix().to_4x4()
    half = Vector((width / 2, axis.length / 2, depth / 2))
    return chamfer_box(bm, matrix, -half, half, radius, tone)


def house_walls(bm, half_width, y0, y1, bottom, eave, peak, radius):
    """A gabled box with rounded edges, its ridge along Y."""
    profile = [(-half_width, bottom), (half_width, bottom), (half_width, eave), (0.0, peak), (-half_width, eave)]
    low = [bm.verts.new((x, y0, z)) for x, z in profile]
    high = [bm.verts.new((x, y1, z)) for x, z in profile]
    faces = [bm.faces.new(low), bm.faces.new(list(reversed(high)))]
    for index in range(len(profile)):
        following = (index + 1) % len(profile)
        faces.append(bm.faces.new((low[index], low[following], high[following], high[index])))
    bmesh.ops.recalc_face_normals(bm, faces=faces)
    # Every edge is rounded but those of the floor, which stands in the tray.
    floor = faces[2]
    bm.edges.index_update()
    edges = sorted(
        {edge for face in faces for edge in face.edges if floor not in edge.link_faces},
        key=lambda edge: edge.index,
    )
    before = set(bm.faces)
    bmesh.ops.bevel(
        bm, geom=edges, offset=radius, offset_type="OFFSET", segments=2, profile=0.5,
        affect="EDGES", clamp_overlap=True,
    )
    bm.faces.index_update()
    created = sorted(set(bm.faces) - before, key=lambda face: face.index)
    return paint(bm, [face for face in faces if face.is_valid] + created, 1.0)


def round_entrance(bm, centre, radius, frame, proud, hole_tone, frame_tone, segments=14):
    """A round doorway on a wall that faces -Y: a dark disc for the inside
    and a chamfered ring around it, `proud` of the wall."""
    centre = Vector(centre)

    def ring(reach, depth):
        return [
            bm.verts.new(
                centre + Vector((reach * math.cos(math.tau * index / segments), -depth, reach * math.sin(math.tau * index / segments)))
            )
            for index in range(segments)
        ]

    disc = bm.faces.new(ring(radius + 0.004, proud * 0.3))
    disc.normal_update()
    if disc.normal.y > 0:
        disc.normal_flip()
    faces = paint(bm, [disc], hole_tone)
    edge = frame * 0.28
    rings = [
        ring(radius - edge * 0.2, proud * 0.3),
        ring(radius + edge, proud),
        ring(radius + frame - edge, proud),
        ring(radius + frame, 0.0),
    ]
    band = []
    for inner, outer in zip(rings, rings[1:]):
        for index in range(segments):
            following = (index + 1) % segments
            band.append(bm.faces.new((inner[index], inner[following], outer[following], outer[index])))
    outward(bm, band, band[segments], Vector((0.0, -1.0, 0.0)))
    return faces + paint(bm, band, frame_tone)


def canonical(bm):
    """The same mesh with vertices, faces and corners ordered by the geometry.

    A bevel hands back its new elements in an order that changes from run to
    run. Rebuilding the mesh from sorted faces keeps the exported file, and so
    its version hash, the same every time. Frees `bm`.
    """
    tints = bm.loops.layers.float_color.get("Color")
    records = []
    for face in bm.faces:
        loops = list(face.loops)
        start = min(range(len(loops)), key=lambda index: tuple(loops[index].vert.co))
        loops = loops[start:] + loops[:start]
        corners = tuple(tuple(loop.vert.co) for loop in loops)
        colours = tuple(tuple(loop[tints]) for loop in loops) if tints else ()
        records.append((face.material_index, corners, colours, face.smooth, loops))
    records.sort(key=lambda record: record[:4])
    result = bmesh.new()
    layer = result.loops.layers.float_color.new("Color") if tints else None
    verts = {}
    for material, _, colours, smooth, loops in records:
        for loop in loops:
            if loop.vert not in verts:
                verts[loop.vert] = result.verts.new(loop.vert.co)
        face = result.faces.new([verts[loop.vert] for loop in loops])
        face.material_index = material
        face.smooth = smooth
        for loop, colour in zip(face.loops, colours):
            loop[layer] = colour
    bm.free()
    return result


def white_tints(obj):
    """A `Color` layer of ones for a mesh that shares a tinted material."""
    mesh = obj.data
    attribute = mesh.color_attributes.get("Color") or mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
    attribute.data.foreach_set("color", [1.0] * (len(attribute.data) * 4))
    tint_object(obj)


def write(obj, bm):
    """Writes a tinted mesh into the object, shaded smooth."""
    finish_tints(bm)
    for face in bm.faces:
        face.smooth = True
    party_style.replace_mesh(obj, canonical(bm))
    for layer in list(obj.data.uv_layers):
        obj.data.uv_layers.remove(layer)
    tint_object(obj)


# The bird house, from BirdHouse.blend: the roof's ridge, eaves and slabs,
# the cabin under it and the doorway on its -Y face.
BIRD_ROOF = Pitch(half_width=0.283, ridge=1.26, pitch_deg=40.2, thickness=0.055)
BIRD_ROOF_ENDS = (-0.22, 0.22)
BIRD_CABIN = {"half_width": 0.19, "y0": -0.165, "y1": 0.165, "bottom": 0.732, "eave": 1.025, "peak": 1.185}
BIRD_DOOR = (0.0, -0.165, 0.89)
BIRD_TRAY = 0.69


def ratio(target, base):
    """The tint that shows `target` on a material coloured `base`."""
    return tuple(a / b for a, b in zip(target, base))


def build_bird_house():
    """Shingles, feet and braces as on the bird feeder, and a round doorway.

    The post, tray, perch and ridge cap stay as they are. BirdHouse.tsx
    colours every part; the tints here multiply its roof red and its wood.
    """
    wood = party_style.role_albedo("timber_dark")[0]
    roof = bpy.data.objects["Birdhouse_Roof_Panels"]
    bm = bmesh.new()
    gable_roof(bm, BIRD_ROOF, *BIRD_ROOF_ENDS, 3, 2, 17, deck=0.016, radius=0.011, rise=0.006)
    write(roof, bm)
    white_tints(bpy.data.objects["Birdhouse_Ridge_Cap"])

    # The doorway shows the shadowed inside, as the other homes' do, and its
    # frame is the light timber of the feeder's braces.
    doorway = party_style.hex_to_linear("#3e3759")
    light = party_style.role_albedo("timber_light")[0]
    walls = bpy.data.objects["Birdhouse_Cabin_Walls"]
    bm = bmesh.new()
    house_walls(bm, radius=0.022, **BIRD_CABIN)
    round_entrance(bm, BIRD_DOOR, 0.068, 0.034, 0.022, ratio(doorway, wood), ratio(light, wood))
    write(walls, bm)
    for name in ("Birdhouse_Upper_Platform", "Birdhouse_Perch"):
        white_tints(bpy.data.objects[name])

    supports = bpy.data.objects["Birdhouse_Angled_Supports"]
    bm = bmesh.new()
    flat = Matrix.Identity(4)
    # Cross feet, thick enough to stand clear of the grass.
    chamfer_box(bm, flat, (-0.33, -0.055, 0.0), (0.33, 0.055, 0.085), 0.022, None, grounded=True)
    chamfer_box(bm, flat, (-0.055, -0.33, 0.0), (0.055, 0.33, 0.09), 0.022, None, grounded=True)
    for index in range(4):
        angle = math.pi / 2 * index
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        up = Vector((0.0, 0.0, 1.0))
        # A brace from each foot to the post, and a bracket under the tray
        # between them.
        beam(bm, out * 0.26 + up * 0.07, out * 0.04 + up * 0.38, 0.058, 0.055, 0.014, None)
        angle += math.pi / 4
        out = Vector((math.cos(angle), math.sin(angle), 0.0))
        beam(bm, out * 0.05 + up * 0.54, out * 0.2 + up * (BIRD_TRAY - 0.004), 0.05, 0.05, 0.014, None)
    for face in bm.faces:
        face.smooth = True
    party_style.replace_mesh(supports, canonical(bm))
