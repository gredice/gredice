"""Garden props built by the party passes. Game units, Z up unless noted."""

import math

import bpy
from mathutils import Vector

import party_style
from autumn_props import Model, UP, albedo, log_piece, mix, surface, tone


def vertex_colour(material, *, tint_name=None):
    """Reuse the Color node across rebuilds of a formerly single-colour part."""
    tree = material.node_tree
    base = party_style.principled(material).inputs["Base Color"]
    colour = next((node for node in tree.nodes if node.type == "VERTEX_COLOR"), None)
    if colour is None:
        colour = tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Color"
    output = colour.outputs["Color"]
    if tint_name:
        tint = tree.nodes.get(tint_name) or tree.nodes.new("ShaderNodeMix")
        tint.name = tint_name
        tint.data_type = "RGBA"
        tint.blend_type = "MULTIPLY"
        tint.inputs[0].default_value = 1
        tint.inputs[6].default_value = base.default_value
        tree.links.new(output, tint.inputs[7])
        output = tint.outputs[2]
    tree.links.new(output, base)


def compost(model, soil):
    """A low heap, with broken clods and scraps nestled in the top layer."""
    # The box is still the second primitive, with its own timber material.
    for face in model.bm.faces:
        for loop in face.loops:
            loop[model.colour] = (1, 1, 1, 1)
    vertex_colour(bpy.data.materials["Material.Dirt"])
    model.lathe((0, 0, 0), [
        (0, 0.04), (0.28, 0.1), (0.305, 0.42), (0.27, 0.505),
        (0.19, 0.536), (0, 0.55),
    ], Vector(soil), segments=12)
    for i, (x, y, z, size) in enumerate((
        (-0.22, -0.15, 0.50, 0.08), (-0.12, -0.18, 0.52, 0.095),
        (0.02, -0.20, 0.52, 0.07), (0.15, -0.18, 0.515, 0.095),
        (0.22, -0.04, 0.515, 0.085), (0.19, 0.12, 0.514, 0.10),
        (0.1, 0.21, 0.512, 0.075), (-0.02, 0.18, 0.525, 0.08),
        (-0.15, 0.18, 0.52, 0.09), (-0.21, 0.06, 0.515, 0.078),
        (-0.20, -0.04, 0.53, 0.09), (0.035, -0.05, 0.537, 0.095),
    )):
        model.blob((x, y, z), (size, size * 0.86, size * 0.65),
                   tone("bed_soil", (1.22, 0.85, 1.06, 1.4)[i % 4]), segments=7, rings=4,
                   shape=lambda v: 1 + 0.13 * math.sin(v.x * 4 + v.y * 3 + i))
    for root, along, length, colour in (
        ((-0.09, 0.09, 0.548), (-1, 0.65, -0.05), 0.17, "autumn_amber"),
        ((0.09, -0.06, 0.555), (1, -0.77, -0.12), 0.17, "crop_leaf"),
        ((-0.08, -0.085, 0.548), (-1, -0.42, 0.04), 0.155, "autumn_orange"),
        ((0.04, 0.11, 0.55), (0.37, 1, 0.01), 0.13, "crop_leaf_light"),
    ):
        model.leaf(root, along, UP, length, colour, half_width=0.43)

    # A red apple core lying on its side, cream where it was eaten away.
    axis = Vector((0.9, 0.45, 0.02)).normalized()
    centre = Vector((0.018, 0.064, 0.573))
    model.lathe(centre, [
        (0, -0.07), (0.04, -0.077), (0.054, -0.061), (0.049, -0.046),
        (0.03, -0.027), (0.028, 0.021), (0.05, 0.044), (0.054, 0.062),
        (0.036, 0.077), (0, 0.064),
    ], lambda r, h: "apple_red" if abs(h) > 0.043 else "cream", segments=9, axis=axis)
    model.tube([centre + axis * 0.064, centre + axis * 0.103 + UP * 0.021],
               0.015, "timber_deep", segments=6, caps="flat")

    # A chipped half shell, open to the sky.
    _, shell = model.lathe((-0.108, -0.058, 0.549), [
        (0, -0.02), (0.037, -0.01), (0.056, 0.017), (0.06, 0.046),
        (0.049, 0.046), (0.04, 0.018), (0, 0.003),
    ], lambda r, h: "cream" if r > 0.047 else "end_grain", segments=10,
        axis=(-0.34, 0.16, 1))
    for ring in shell[3:5]:
        for index, v in enumerate(ring):
            v.co.z += 0.013 if index % 2 else -0.009

    # A broad curl of orange peel.
    model.tube([(-0.02, -0.13, 0.564), (0.018, -0.177, 0.569),
                (0.081, -0.173, 0.576), (0.113, -0.132, 0.598),
                (0.09, -0.096, 0.609)], [0.02, 0.032, 0.034, 0.028, 0.017],
               "carrot_orange", segments=6, caps="flat", flatten=0.55)


def stool(floor, top, half, add_frustum_box):
    """Bench slat bevels and splayed legs, with the original perch and floor."""
    model = Model()
    for y in (-0.22, 0, 0.22):
        model.box((-half, y - 0.1, top - 0.115), (half, y + 0.1, top - (0.006 if y else 0)),
                  0.03, Vector((1, 1, 1)), segments=2)
    # Material.Planks supplies the base timber role. Modulate toward the
    # bench's deep role on the stretchers and inset dowels.
    deep = Vector(a / b for a, b in zip(albedo("timber_deep"), albedo("timber_dark")))
    for sy in (-1, 1):
        cy = sy * 0.22
        model.box((-0.168, cy - 0.05, 0.065), (0.168, cy + 0.05, 0.171),
                  0.022, deep, segments=1)
        for sx in (-1, 1):
            legs = add_frustum_box(
                model.bm, floor, top - 0.107,
                (sx * 0.235, sy * 0.235, 0.12, 0.12),
                (sx * 0.2, sy * 0.2, 0.12, 0.12), radius=0.026, segments=2,
            )
            model.paint(legs, Vector((1, 1, 1)))
            model.lathe((sx * 0.2, sy * 0.22, top), [
                (0.037, -0.027), (0.037, -0.006), (0.031, 0), (0, 0),
            ], deep, segments=10)
    return model.bm


# Cap sections in radii, starting under the stem and finishing at the crown.
# The upturned brim of an open cap shows its gills from the garden camera.
CAPS = {
    "open": [(0, -0.10), (0.32, -0.11), (0.86, 0.05), (0.98, 0.18),
             (1, 0.24), (0.94, 0.32), (0.63, 0.39), (0.32, 0.48), (0, 0.51)],
    "dome": [(0, -0.1), (0.3, -0.1), (0.84, -0.06), (0.96, 0.04),
             (1, 0.15), (0.87, 0.43), (0.61, 0.64), (0.31, 0.75), (0, 0.78)],
    "young": [(0, -0.12), (0.62, -0.08), (0.88, 0.09), (1, 0.49),
              (0.93, 0.91), (0.72, 1.24), (0.4, 1.44), (0, 1.5)],
}


def mushroom(model, root, height, radius, form, colour, axis, segments, stem_axis=UP):
    """`stem_axis` leans the stem, for a picked mushroom lying down."""
    root = Vector(root)
    thick = radius * (0.46 if form == "young" else 0.34)
    stem, _ = model.lathe(root, [
        (0, 0), (0.82 * thick, 0), (thick, height * 0.16),
        (0.77 * thick, height * 0.72), (0.8 * thick, height), (0, height),
    ], "cream", segments=min(10, segments), axis=stem_axis)
    cap, rings = model.lathe(root + Vector(stem_axis).normalized() * height, [
        (r * radius, h * radius) for r, h in CAPS[form]
    ], colour, segments=segments, axis=axis)
    if form != "young":
        # Pleat the underside, painting each radial valley a warm biscuit tone.
        out = Vector(axis).normalized()
        for ring in rings[1:3]:
            for i, v in enumerate(ring):
                if i % 2:
                    v.co -= out * (radius * 0.07)
        model.paint(cap[:segments], "cream")
        cream = albedo("cream")
        hollow = mix(cream, albedo("nut_caramel"), 0.7)
        # Fade the folds into a narrow, continuous lip at the edge.
        lip = 5 if form == "open" or radius < 0.1 else 3
        model.paint(cap[segments:lip * segments], cream)
        for ring in rings[1:4]:
            for v in ring[::2]:
                for loop in v.link_loops:
                    loop[model.colour] = (*hollow, 1.0)
    return stem, cap


def woodland_mushrooms(obj):
    surface(obj.data.materials[0], 0.55)
    model = Model()
    groups = {}
    for i, spec in enumerate((
        ((-0.09, 0.01, 0), 0.26, 0.193, "open", "conker", (0.32, -0.235, 1), 28),
        ((0.227, 0.122, 0), 0.171, 0.15, "dome", "nut_caramel", (0.16, 0.1, 1), 16),
        ((-0.25, -0.222, 0), 0.086, 0.11, "young", "cream", (-0.1, -0.09, 1), 12),
        ((0.051, -0.302, 0), 0.1, 0.122, "open", "conker", (-0.18, 0.34, 1), 16),
        ((-0.075, 0.289, 0), 0.084, 0.096, "young", "nut_caramel", (0, 0.14, 1), 12),
    ), 1):
        stem, cap = mushroom(model, *spec)
        groups[f"Stem_{i}"] = stem
        groups[f"Cap_{i}"] = cap
    groups["Leaves"] = model.leaf(
        (-0.1, 0.047, 0.015), (-1, 0.5, 0.14), UP, 0.278, "autumn_gold", arch=0.07,
    ) + model.leaf(
        (0.167, 0.116, 0.015), (0.22, 1, 0.16), UP, 0.269, "autumn_orange", arch=0.04,
    )
    commit_parts(model, groups, obj)


def commit_parts(model, groups, obj):
    """Keep the stem, cap and timber selections editable in the Blender source."""
    model.bm.verts.index_update()
    indices = {
        name: sorted({v.index for face in faces for v in face.verts})
        for name, faces in groups.items()
    }
    model.commit(obj)
    for name, vertices in indices.items():
        obj.vertex_groups.new(name=name).add(vertices, 1.0, "REPLACE")


def log_axis(x):
    t = (x + 0.875) / 1.75
    scale = 1.05 - 0.22 * t
    return Vector((x, 0.07 * (math.sin(math.pi * t) - 0.5), 0.174 * scale)), scale


def bark_point(x, angle, lift=0):
    centre, scale = log_axis(x)
    return centre + Vector((0, (0.26 * scale + lift) * math.cos(angle),
                            (0.219 * scale + lift) * math.sin(angle)))


def log_moss(model, x, angle, width, arc, turn):
    """Wrap a scalloped moss mat round the curved trunk, down both sides."""
    rings = []
    for fraction, lift in ((0.97, -0.028), (1, 0.013), (0.88, 0.035), (0.5, 0.044)):
        ring = []
        for i in range(32):
            a = math.tau * i / 32
            reach = fraction * (1 + 0.1 * math.sin(5 * a + turn) + 0.06 * math.sin(7 * a))
            along = x + width * reach * math.cos(a)
            around = angle + arc * reach * math.sin(a) + 0.22 * reach * math.cos(a)
            ring.append(bark_point(along, around, lift))
        rings.append(ring)
    rings.append([bark_point(x, angle, 0.046)])
    bands, caps, made = model.rings(rings, "moss", cap_start=True)
    model.bm.normal_update()
    for row, ring in enumerate(made):
        for v in ring:
            normal = (v.co - log_axis(v.co.x)[0]).normalized()
            model.normals[v] = normal.lerp(v.normal, 0.35).normalized()
            tint = tone("moss", (0.62, 0.76, 0.98, 1.1, 1.14)[row])
            for loop in v.link_loops:
                loop[model.colour] = (*tint, 1)
    return [face for band in bands for face in band] + caps


def fallen_log(obj):
    surface(obj.data.materials[0], 0.6)
    model = Model()
    # Bend the same ridged bark and ringed end grain as StackedFirewood
    # onto the old log's bowed, tapered centre line, thick end at -X.
    timber = log_piece(model, (0, 0), 0, 1.75, 1, yaw=-math.pi / 2,
                       seed=32, segments=22, stations=10)
    groups = {"Bark": [], "CutEndLeft": [], "CutEndRight": []}
    for face in timber:
        x = face.calc_center_median().x
        groups["CutEndLeft" if x < -0.875 else "CutEndRight" if x > 0.875 else "Bark"].append(face)
    for v in model.bm.verts:
        x, y, z = v.co
        centre, scale = log_axis(x)
        # Bring out the firewood furrows on the longer span.
        rho = math.hypot(y, z)
        if rho > 0.95:
            scale *= 1 + (rho - 1) * 0.85
        dz = z * scale * 0.219
        v.co = centre + Vector((-0.23 * x * dz, y * scale * 0.26, dz))
    model.settle()

    # Retain the knot on the near side and the small sprouting branch behind.
    groups["Knot"], _ = model.lathe(bark_point(0.5, 0.6), [
        (0, -0.036), (0.086, -0.036), (0.1, 0), (0.073, 0.026),
        (0.05, 0.034), (0.023, 0.017), (0, 0.012),
    ], "trunk", segments=10, axis=(0, 0.77, 0.63), squash=(1.34, 0.92))
    direction = Vector((0.25, -0.85, 0.42)).normalized()
    end = bark_point(0.34, 2.55) + direction * 0.13
    groups["BranchStub"], _ = model.lathe(end, [
        (0, -0.19), (0.081, -0.19), (0.068, -0.018), (0.057, 0),
        (0.035, 0), (0.023, 0), (0, 0),
    ], lambda r, h: "trunk" if h < 0 else "nut_caramel" if 0.023 < r < 0.035 else "end_grain",
        segments=10, axis=direction)
    base = end - 0.055 * direction + 0.035 * UP
    groups["Sprout"] = model.tube([base, base + 0.066 * UP], 0.016, "canopy_light", segments=6)
    groups["Sprout"] += model.leaf(base + 0.06 * UP, (0.35, -1, 0.28), UP, 0.133, "canopy_light")
    groups["Moss"] = log_moss(model, -0.06, 1.32, 0.3, 1.06, 0.4)
    groups["Moss"] += log_moss(model, -0.664, 1.04, 0.113, 0.46, 2.1)
    groups["Mushrooms"] = []
    for x, angle, height, radius in ((-0.46, 0.54, 0.096, 0.086), (-0.586, 0.38, 0.074, 0.063)):
        stem, cap = mushroom(model, bark_point(x, angle, -0.025), height, radius,
                             "dome", "nut_caramel", (-0.16, 0.21, 1), 10)
        groups["Mushrooms"] += stem + cap
    commit_parts(model, groups, obj)


# SandcastleSmallA is authored in the original castle's units. The gate and
# tower faces are cut away between the two bevels. A short flared tunnel
# turns in from the lip to the dark back in the existing recess node.
def castle_arch(rebuild, body, recess, wall, x, front, lo, hi, width, depth, radius=0):
    import bmesh

    def outline(inset):
        w = width - inset
        foot = lo + inset
        spring = hi - width
        return [(-w, foot + 0.03), (-w + 0.03, foot), (0, foot),
                (w - 0.03, foot), (w, foot + 0.03)] + [
            (w * math.cos(a), spring + w * math.sin(a))
            for a in (i * math.pi / 6 for i in range(7))
        ]

    def cut(bm):
        wall(bm)
        panel = [
            f for f in bm.faces
            if f.calc_center_median().y < front + (0.04 if radius else 0.001)
            and min(v.co.z for v in f.verts) < lo
            and max(v.co.z for v in f.verts) > hi
        ]
        assert len(panel) == (2 if radius else 1), body
        vertices = set(v for f in panel for v in f.verts)
        bottom = sorted((v for v in vertices if v.co.z < lo), key=lambda v: v.co.x)
        top = sorted((v for v in vertices if v.co.z > hi), key=lambda v: v.co.x)
        bmesh.ops.delete(bm, geom=panel, context="FACES")
        mouth = [
            bm.verts.new((x + dx, front + (radius - math.sqrt(radius ** 2 - dx ** 2) if radius else 0), z))
            for dx, z in outline(0)
        ]
        # Stitch the mouth into the four sides of the removed panel.
        bl, br, tl, tr = bottom[0], bottom[-1], top[0], top[-1]
        bm.faces.new([bl, mouth[0], mouth[-1], tl])
        bm.faces.new([br, tr, mouth[5], mouth[4]])
        for i in range(4):
            corner = bl if i < 2 else br
            bm.faces.new([corner, mouth[i + 1], mouth[i]])
        for i in range(5, 11):
            corner = tr if i < 8 else tl
            bm.faces.new([corner, mouth[i + 1], mouth[i]])
        for edge, apex in ((bottom, mouth[2]), (top, mouth[8])):
            for a, b in zip(edge, edge[1:]):
                bm.faces.new([a, b, apex])
        previous = mouth
        for inset, distance in ((0.023, 0.059), (0.03, depth)):
            ring = [bm.verts.new((x + dx, front + distance, z)) for dx, z in outline(inset)]
            for i, v in enumerate(previous):
                bm.faces.new([previous[i - 1], v, ring[i], ring[i - 1]])
            previous = ring
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))

    def backing(bm):
        verts = [bm.verts.new((x + dx, front + depth, z)) for dx, z in outline(0.03)]
        bm.faces.new(verts)

    rebuild(body, cut)
    rebuild(recess, backing)


def sand_spill(bm, add_lathe):
    # A few broken drifts against the walls and isolated handfuls farther
    # out. Leave gaps on every side, especially across the gate.
    for x, y, rx, ry, height in (
        (-1.18, -0.29, 0.42, 0.25, 0.205), (-0.87, -0.43, 0.24, 0.21, 0.145),
        (-1.36, -0.52, 0.175, 0.136, 0.12), (-1.65, -0.35, 0.104, 0.09, 0.084),
        (-0.45, -0.49, 0.19, 0.135, 0.10), (0.52, -0.48, 0.3, 0.246, 0.122),
        (0.8, -0.49, 0.17, 0.17, 0.11), (0.92, -0.72, 0.093, 0.104, 0.078),
        (1.32, 0.085, 0.246, 0.344, 0.205), (1.52, 0.23, 0.192, 0.152, 0.117),
        (1.15, 0.44, 0.143, 0.14, 0.116), (-0.24, 0.45, 0.42, 0.193, 0.181),
        (0.19, 0.545, 0.185, 0.147, 0.104), (-0.45, 0.705, 0.093, 0.09, 0.08),
    ):
        # Only the visible half of each drift.
        add_lathe(bm, [(1, 0, 0), (0.73, 0.6 * height, 0), (0, height, 0)],
                  center=(x, y, 0), scale=(rx, ry), segments=8)


def scallop_shell(obj):
    """Fan of ridges, propped against the gatehouse beside the arch."""
    model = Model()
    hinge = Vector((0.59, -0.716, 0.025))
    axis = Vector((0, 0.57, 0.82))
    outward = Vector((0, -0.82, 0.57))
    for i in range(-2, 3):
        angle = i * 0.355
        along = axis * math.cos(angle) + Vector((1, 0, 0)) * math.sin(angle)
        model.tube([hinge + along * 0.045, hinge + along * 0.21 + outward * 0.034,
                    hinge + along * (0.397 - 0.009 * abs(i))],
                   [0.031, 0.061, 0.068], Vector((1, 0.42 if i % 2 else 0.6, 0.55)),
                   segments=7, caps=("flat", "round"), up=outward, flatten=0.78)
    inverse = obj.matrix_world.inverted()
    for v in model.bm.verts:
        v.co = inverse @ v.co
    model.commit(obj)
    vertex_colour(obj.data.materials[0], tint_name="Sand tint")


def mulch_underlay(top):
    """The standalone model shows the full layout, including the seam pieces.
    Tuck the fine material under them, tapering away in an uneven bank.
    The game rebuilds this layer to fit the neighbours on each side.
    """
    rim = [
        (-0.36, -0.22), (-0.24, -0.39), (0.03, -0.32), (0.28, -0.37),
        (0.4, -0.23), (0.33, 0.05), (0.37, 0.29), (0.23, 0.36),
        (-0.04, 0.33), (-0.32, 0.39), (-0.39, 0.21), (-0.33, -0.02),
    ]
    n = len(rim)
    verts = [(x * 1.13, y * 1.13, 0) for x, y in rim] + [(x, y, top) for x, y in rim]
    faces = [(i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n)]
    faces.append(tuple(range(n, 2 * n)))
    return verts, faces
