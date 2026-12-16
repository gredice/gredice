"""Harvest and summer details for the garden review. Blender coordinates, Z up."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import party_style

from autumn_props import END_PALE, END_RING, Model, UP, albedo, surface
from touchup_garden import vertex_colour


def nail(model, point, normal):
    """Just the domed head, with the rim sunk into the board."""
    model.lathe(point, [(0.023, -0.003), (0.020, 0.006), (0, 0.009)],
                "plate_grey", segments=7, axis=normal)


def cut_end(detail, face):
    """Replace the end face with a cut through one of StackedFirewood's rings."""
    # The grain is part of the end face, with no decal hovering above it.
    corners = [v.co.copy() for v in face.verts]
    centre = face.calc_center_median()
    edge = [p for i, corner in enumerate(corners)
            for p in (corners[i - 1].lerp(corner, 0.5), corner)]
    rim = [detail.bm.verts.new(p) for p in edge]
    for scale, colour in ((0.76, END_PALE), (0.42, END_RING)):
        inner = [
            detail.bm.verts.new(centre.lerp(p, scale * (0.71 if i % 2 else 1)))
            for i, p in enumerate(edge)
        ]
        detail.paint([
            detail.bm.faces.new((rim[i - 1], rim[i], inner[i], inner[i - 1]))
            for i in range(len(rim))
        ], colour)
        rim = inner
    detail.paint([detail.bm.faces.new(rim)], END_PALE)


def crate(asset):
    """Open handholds and two long boards fastened across each pair of battens."""
    boards, frame, detail = Model(), Model(), Model()

    def plank(x, y, z, width, depth, height, grain=False):
        half = Vector((width, depth, height)) * 0.5
        centre = Vector((x, y, z))
        faces = boards.box(centre - half, centre + half, 0.015, "timber_light", segments=1)
        if grain:
            for face in faces:
                face.normal_update()
                if abs(face.normal.x) > 0.999:
                    cut_end(detail, face)
                    boards.bm.faces.remove(face)

    for y in (-0.224, 0, 0.224):
        plank(0, y, 0.03, 0.825, 0.216, 0.06)
    for side in (-1, 1):
        for z in (0.110, 0.244):
            plank(0, side * 0.323, z, 0.841, 0.069, 0.10, grain=True)
            for x in (-0.319, 0.319):
                nail(detail, (x, side * 0.3575, z), (0, side, 0))
            for y in (-0.24, 0.24):
                nail(detail, (side * 0.4205, y, z), (side, 0, 0))

        x = side * 0.3855
        plank(x, 0, 0.110, 0.070, 0.577, 0.10)
        plank(x, 0, 0.201, 0.070, 0.577, 0.036)
        plank(x, 0, 0.300, 0.070, 0.577, 0.040)
        for end in (-1, 1):
            plank(x, end * 0.198, 0.250, 0.070, 0.181, 0.062)
            centre = Vector((side * 0.3155, end * 0.2535, 0.185))
            half = Vector((0.035, 0.035, 0.125))
            frame.box(centre - half, centre + half, 0.015, "timber_dark", segments=1)

    for part, model in (("Timber", boards), ("Frame", frame)):
        obj = bpy.data.objects[f"{asset}_{part}"]
        model.commit(obj)
        # Solid timber takes its whole colour from the shared material.
        colours = obj.data.color_attributes
        colours.remove(colours["Color"])
    return detail


def packing_straw(model):
    """A few bent straws peeking through the spaces between the fruit."""
    for x, y, azimuth in (
        (-0.238, -0.184, -1.26), (-0.095, -0.146, -1.95),
        (0.302, -0.129, -1.22), (0.018, 0.186, 1.68), (-0.272, 0.174, 1.15),
    ):
        for i, turn in enumerate((-0.57, 0.09, 0.75)):
            model.blade((x, y, 0.07), azimuth + turn, (0.190, 0.241, 0.216)[i],
                        (0.104, 0.135, 0.090)[i], 0.043, "hay_shade", "hay",
                        tip_height=(0.178, 0.230, 0.190)[i], steps=4, twist=turn * 0.6)


def crate_stem(model, faces):
    # The hidden cap is a fan. Keep the open rim so the simplifier
    # preserves the stalk at the same distance as the fruit.
    low = min(v.co.z for f in faces for v in f.verts)
    centre = next(v for face in faces for v in face.verts
                  if v.co.z < low + 0.00001 and all(e.other_vert(v).co.z < low + 0.00001 for e in v.link_edges))
    model.bm.verts.remove(centre)
    model.paint(faces, "crop_leaf")


def finish_crate(asset, detail):
    # Both timber slots keep their exact shared plank albedos. Combine the
    # cut faces, pins and packing with the stems on the third satin slot.
    stems = bpy.data.objects[f"{asset}_Stems"]
    vertex_colour(stems.active_material)
    surface(stems.active_material, 0.55)
    detail.commit(stems)


def orchard_crate(revolve, rebuild, floor):
    from math import cos

    asset = "HarvestCrateOrchard"
    detail = crate(asset)
    for x, y, angle in ((-0.064, -0.256, 1.5), (0.238, 0.235, -2.0), (-0.07, 0.22, 1.45)):
        for turn in (-0.55, 0.1, 0.64):
            detail.blade((x, y, 0.06), angle + turn, 0.235 + turn * 0.02,
                         0.061, 0.038, "hay_shade", "hay", tip_height=0.214)
    # Centre, radius, height, sideways lean. The necks tip apart so the two
    # pear silhouettes remain distinct above the rim, even looking down.
    apples = [(-0.2, -0.145, 0.13, 0.27, 0), (0.069, -0.151, 0.133, 0.28, 0),
              (0.23, 0.049, 0.115, 0.255, 0)]
    pears = [(-0.189, 0.119, 0.134, 0.358, -0.051), (0.058, 0.125, 0.113, 0.33, 0.045)]
    # Height and radius fractions. A cupped crown on the apple, a wide
    # rounded shoulder and a second, smaller lobe at the neck of the pear.
    apple = [(0, 0), (0, 0.3), (0.1, 0.69), (0.3, 0.94), (0.57, 1),
             (0.8, 0.93), (0.94, 0.69), (0.966, 0.45), (0.9, 0.18), (0.86, 0)]
    pear = [(0, 0), (0.02, 0.47), (0.11, 0.81), (0.26, 0.99), (0.4, 1),
            (0.54, 0.91), (0.64, 0.72), (0.73, 0.48), (0.81, 0.36),
            (0.91, 0.35), (0.975, 0.27), (1, 0.13), (0.99, 0)]

    def fruit(bm, pieces, profile):
        faces = []
        for x, y, radius, height, lean in pieces:
            faces += revolve(
                bm, [(h * height, r * radius) for h, r in profile], 14,
                origin=(x, y, floor), radial=lambda a, h: 1 + 0.03 * cos(5 * a),
                offset=lambda h: (lean * (h / height) ** 3, 0, 0),
            )
            root = Vector((x + lean, y, floor + height * profile[-1][0]))
            mid = root + Vector((lean * 0.24, 0.005, 0.032))
            tip = mid + Vector((lean * 0.38 + 0.012, -0.006, 0.036 if lean else 0.021))
            stalk = detail.tube([root - UP * 0.013, mid, tip], (0.019, 0.016, 0.015),
                                "timber_deep", segments=6, caps=("flat", "round"))
            # The base sits inside the fruit. Leave its rim open so the
            # border stays in place when simplifying a distant stem.
            detail.bm.faces.remove(next(f for f in stalk if len(f.verts) == 6))
            detail.paint([f for f in stalk if f.is_valid and f.calc_center_median().z > tip.z],
                         END_RING)
        return faces

    rebuild(bpy.data.objects[f"{asset}_ProducePrimary"], lambda bm: fruit(bm, apples, apple))
    rebuild(bpy.data.objects[f"{asset}_ProduceSecondary"], lambda bm: fruit(bm, pears, pear))
    x, y, _, height, _ = apples[0]
    detail.leaf((x, y, floor + height * 0.86 + 0.044), (-0.85, -0.58, -0.1),
                UP, 0.15, "crop_leaf", half_width=0.39, arch=0.08)
    finish_crate(asset, detail)


def barrow_slats(timber, tilt):
    """Use the actual faces of the pitched, flared slats to seat their pins."""
    detail = Model()
    local = tilt.inverted()
    timber.normal_update()
    cuts = 0
    for face in list(timber.faces):
        centre = face.calc_center_median()
        point = local @ centre
        normal = local.to_3x3() @ face.normal
        if not (0.10 < point.z < 0.26 and abs(point.y) > 0.25):
            continue
        if abs(normal.x) > 0.999 and (point.x < -0.52 or point.x > 0.46):
            cut_end(detail, face)
            timber.faces.remove(face)
            cuts += 1
        elif normal.y * point.y > 0.29 and face.calc_area() > 0.04:
            for x in (-0.465, 0.405):
                nail(detail, tilt @ Vector((x, point.y, point.z)), face.normal)
    if cuts != 8:
        raise ValueError(f"Expected eight slat ends on the wheelbarrow, found {cuts}")
    return detail


def barrow_hardware(obj):
    party_style.set_flat_colour(obj.active_material, albedo("plate_grey"), 0.4)


def fit_badge(bm, obj):
    """Press the entire badge closer to the valance, keeping the relief."""
    world = obj.matrix_world
    for v in bm.verts:
        p = world @ v.co
        p.y = -1.08 + (p.y + 1.08) * 0.72
        v.co = world.inverted() @ p


def scallop(bm, index, prism):
    """One full drop per stripe on both eaves, overlapping the roof hem."""
    x = (index - 4) * 5.3 / 7
    half = 5.3 / 14 - 0.002
    outline = [(x - half, 3.34)]
    for i in range(7):
        angle = math.pi * i / 6
        outline.append((x - half * math.cos(angle), 3.16 - 0.235 * math.sin(angle)))
    outline.append((x + half, 3.34))
    for side in (-1, 1):
        y = 1.112 * side
        prism(bm, outline, y - 0.052, y + 0.052, 0.023, axis="y")


def cart_wheel(bm, part, y, lathe):
    # Both carts have a 0.05 lift at scale 0.45. Land all four tyres on the
    # same plane, directly under the respective forks and large wheel hubs.
    large = part.startswith("large")
    radius, half = (0.48, 0.095) if large else (0.22, 0.072)
    origin = Vector((-1.55 if large else 2.26, y, radius - 0.05 / 0.45))
    section = [(0, -half, 0), (radius - 0.046, -half, 0), (radius, 0, 0),
               (radius - 0.046, half, 0), (0, half, 0)]
    lathe(bm, section, segments=20 if large else 12)
    bm.transform(Matrix.Translation(origin) @ Matrix.Rotation(math.pi / 2, 4, "X"))


def gelato(bm, part, lathe, oval):
    """Broad raised pans, a central crest and a scoop at each end of the pan."""
    _, flavour, piece = part.split("_", 2)
    x = -0.98 + ("vanilla", "strawberry", "chocolate", "mint").index(flavour) * 0.66
    if piece == "metal_rim":
        lathe(bm, [(0, 1.8, 0), (0.26, 1.8, 0), (0.32, 2.065, 0.044), (0, 2.065, 0)],
              (x, 0, 0), segments=12, steps=1, scale=(1, 1.93))
    elif piece == "icecream":
        oval(bm, (x, 0, 2.06), (0.27, 0.54, 0.115), segments=10, rings=4)
    else:
        dx, y, z = [(-0.035, -0.34, 2.15), (0.036, 0.0, 2.22), (-0.016, 0.34, 2.18)][int(piece[-1]) - 1]
        oval(bm, (x + dx, y, z), (0.214, 0.222, 0.208), segments=8, rings=4)


def stand_piece(bm, obj, lathe, oval, prism):
    """Build selected parts in world coordinates, retaining the original pivots."""
    part = obj.name.split("_", 1)[1]
    y = obj.matrix_world.translation.y
    if part.startswith("awning_scallop_") or part == "awning_front_valance":
        scallop(bm, 7 if part == "awning_front_valance" else int(part[-1]), prism)
    elif "_tire" in part:
        cart_wheel(bm, part, y, lathe)
    elif part.startswith("front_caster_"):
        for side in (-1, 1):
            mid = y + side * 0.089
            party_style.add_box(bm, (2.193, mid - 0.036, 0.05), (2.327, mid + 0.036, 0.25), 0.024, 1)
    elif part == "countertop_gray":
        for i in range(4):
            edge = -0.975 + 0.4875 * i
            party_style.add_box(bm, (-2.555, edge, 1.63), (2.555, edge + 0.4875, 1.81), 0.052, 1)
    elif part.startswith("tub_"):
        gelato(bm, part, lathe, oval)
    elif part.startswith("mint_chip"):
        point = [(0.92, -0.39, 2.318), (1.14, 0.05, 2.388),
                 (0.95, -0.07, 2.373), (1.03, 0.42, 2.358)][int(part[-1]) - 1]
        oval(bm, point, (0.05, 0.05, 0.044), segments=6, rings=3)
    else:
        return False
    return True
