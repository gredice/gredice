"""Harvest and summer details for the garden review. Blender coordinates, Z up."""

import math

import bmesh
import bpy
from mathutils import Matrix, Vector

import party_style

from autumn_props import END_PALE, END_RING, Model, UP, albedo, surface
from touchup_batch3 import order_bevel_faces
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


def align_stand_part(bm, obj):
    """Lift the hem clear of the counter and fit the relief inside the hitbox."""
    part = obj.name.split("_", 1)[1]
    if part.startswith("emblem_"):
        world = obj.matrix_world
        for v in bm.verts:
            p = world @ v.co
            if obj.name.startswith("LemonadeStand_"):
                p.y += 0.067 if part == "emblem_back_plate" else 0.042
            else:
                p.y = -1.08 + (p.y + 1.08) * 0.72
                if part == "emblem_cone":
                    p.y -= 0.017
            v.co = world.inverted() @ p
    elif part.startswith("awning_stripe"):
        bm.transform(Matrix.Translation((0, 0, HEM_LIFT)))
    elif part.startswith("wood_post"):
        for v in bm.verts:
            if v.co.z > 0:
                v.co.z += HEM_LIFT
    elif part.startswith("large_wheel_spoke_") and not part.endswith("_001"):
        # The front wheel has eight spokes, the rear four full diameters.
        # Eight full diameters would draw each spoke twice in the same place.
        for v in bm.verts:
            if v.co.x < 0:
                v.co.x = 0


HEM_LIFT = 0.17


def scallop(bm, index, prism):
    """One full drop per stripe on both eaves, overlapping the roof hem."""
    x = (index - 4) * 5.3 / 7
    half = 5.3 / 14 - 0.002
    outline = [(x - half, 3.34 + HEM_LIFT)]
    for i in range(7):
        angle = math.pi * i / 6
        outline.append((x - half * math.cos(angle), 3.16 + HEM_LIFT - 0.235 * math.sin(angle)))
    outline.append((x + half, 3.34 + HEM_LIFT))
    for side in (-1, 1):
        y = 1.112 * side
        prism(bm, outline, y - 0.052, y + 0.052, 0.023, axis="y")


def cart_wheel(bm, part, y, lathe):
    # Both carts have a 0.05 lift at scale 0.45. Land all four tyres on the
    # same plane, directly under the respective forks and large wheel hubs.
    large = part.startswith("large")
    radius, half = (0.48, 0.095) if large else (0.22, 0.072)
    origin = Vector((-1.55 if large else 2.415, y, radius - 0.05 / 0.45))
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
              (x, 0, 0), segments=12, steps=1, scale=(1, 2.42))
    elif piece == "icecream":
        oval(bm, (x, 0, 2.06), (0.27, 0.685, 0.115), segments=10, rings=4)
    else:
        dx, y, z = [(-0.035, -0.485, 2.13), (0.036, 0.0, 2.21), (-0.016, 0.485, 2.14)][int(piece[-1]) - 1]
        lathe(bm, [(0.157, -0.105, 0), (0.212, 0, 0), (0.178, 0.132, 0), (0, 0.206, 0)],
              (x + dx, y, z), segments=8, scale=(1, 1.14))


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
            party_style.add_box(bm, (2.348, mid - 0.036, 0.05), (2.482, mid + 0.036, 0.25), 0.024, 1)
    elif part == "countertop_gray":
        for i in range(4):
            edge = -0.975 + 0.4875 * i
            party_style.add_box(bm, (-2.555, edge, 1.63), (2.555, edge + 0.4875, 1.81), 0.052, 1)
    elif part.startswith("tub_"):
        gelato(bm, part, lathe, oval)
    elif part.startswith("mint_chip"):
        point = [(0.92, -0.53, 2.29), (1.14, 0.05, 2.367),
                 (0.95, -0.07, 2.354), (1.03, 0.575, 2.316)][int(part[-1]) - 1]
        oval(bm, point, (0.05, 0.05, 0.044), segments=6, rings=3)
    else:
        return False
    return True


def lemonade_counter(bm, obj, lathe, tube, oval):
    """Serve from the back too. Share the cups' white and green enamel and
    the front crate's lemon and leaf slots, keeping the dispenser transparent.
    """
    part = obj.name.removeprefix("LemonadeStand_")
    if part in ("crate_base", "dispenser_glass_outer", "cup_stack_1"):
        # The original presentation left daylight under these three pieces.
        bottom = min(v.co.z for v in bm.verts)
        for v in bm.verts:
            if v.co.z < bottom + 0.06:
                v.co.z -= bottom + obj.matrix_world.translation.z - 1.805

    jug = Vector((-0.40, 0.555, 1.805))
    bowl = Vector((1.015, 0.42, 1.805))
    start = len(bm.verts)
    if part == "cup_stack_1":
        # The pulled lip is opposite the handle.
        faces = lathe(bm, [
            (0, 0, 0), (0.214, 0, 0), (0.30, 0.15, 0), (0.32, 0.32, 0),
            (0.23, 0.60, 0), (0.277, 0.77, 0.045), (0.196, 0.77, 0),
            (0.176, 0.65, 0),
        ], jug, segments=14, steps=1)
        for v in {v for f in faces for v in f.verts}:
            p = v.co - jug
            if p.z > 0.63:
                pull = max(0, -p.x / math.hypot(p.x, p.y)) ** 14
                v.co.x -= 0.19 * pull
                v.co.z += 0.07 * pull
    elif part == "cup_stack_2":
        tube(bm, [jug + Vector((x, 0, z)) for x, z in
                  [(0.23, 0.645), (0.413, 0.685), (0.52, 0.615), (0.535, 0.46),
                   (0.435, 0.312), (0.285, 0.263)]], 0.058, sides=8, caps=("flat", "flat"))
    elif part == "cup_stack_3":
        lathe(bm, [(0, 0, 0), (0.235, 0, 0), (0.416, 0.15, 0),
                   (0.49, 0.296, 0.035), (0, 0.296, 0)], bowl, segments=14, steps=1)
    elif part == "cup_stack_4":
        lathe(bm, [(0.452, 0.226, 0), (0.50, 0.245, 0), (0.50, 0.298, 0),
                   (0.45, 0.313, 0), (0.446, 0.29, 0)], bowl, segments=14)
    elif part == "crate_lemon_6":
        # Lemonade and the bright little citrus motif facing the customer.
        oval(bm, jug + Vector((-0.055, 0, 0.665)), (0.256, 0.195, 0.038), segments=10, rings=3)
        oval(bm, jug + Vector((0, 0.30, 0.33)), (0.15, 0.055, 0.124), segments=9, rings=4)
    elif part == "crate_lemon_leaf_1":
        oval(bm, jug + Vector((0.08, 0.27, 0.462)), (0.102, 0.051, 0.044), segments=6, rings=3)
    elif part == "crate_lemon_leaf_5":
        oval(bm, bowl + Vector((0.125, 0.141, 0.662)), (0.164, 0.084, 0.055), segments=7, rings=3)
    elif part.startswith("crate_lemon_") and "leaf" not in part:
        centre = [(-0.233, -0.084, 0.38), (0.179, -0.163, 0.38),
                  (0.195, 0.132, 0.397), (-0.133, 0.187, 0.398), (-0.02, 0.018, 0.59)]
        oval(bm, bowl + Vector(centre[int(part[-1]) - 1]), (0.215, 0.174, 0.165),
             segments=8, rings=4)
    else:
        return
    transform = obj.matrix_world.inverted()
    if part in ("cup_stack_1", "cup_stack_2", "crate_lemon_6", "crate_lemon_leaf_1"):
        # Turn the jug broadside so the spout and handle clear the valance.
        transform @= (Matrix.Translation(jug) @ Matrix.Rotation(0.61, 4, "Z")
                      @ Matrix.Diagonal((1, 1, 0.89, 1)) @ Matrix.Translation(-jug))
    bmesh.ops.transform(bm, matrix=transform, verts=list(bm.verts)[start:])


def hull_sides(bm, sections, trim, bridge, rounded_rect):
    """Meet the keel along the same stations, with a reveal between strakes.
    The painted gunwale narrows into a single stem at the bow.
    """
    for side in (-1, 1):
        wood, rim = [], []
        for y, width, _keel, _chine, sheer, top in sections:
            outer = width + 0.006
            inner = max(0.0, outer - 0.098)
            bottom = sheer - 0.024
            shoulder = top - 0.048
            seam = (bottom + shoulder) * 0.5
            profile = [
                (inner, bottom), (outer - 0.022, bottom), (outer, bottom + 0.018),
                (outer - 0.003, seam - 0.013), (outer - 0.020, seam),
                (outer + 0.003, seam + 0.011), (outer + 0.003, shoulder - 0.009),
                (outer - 0.012, shoulder + 0.003), (inner, shoulder + 0.003),
            ]
            wood.append([bm.verts.new((side * x, y, z)) for x, z in profile])
            half = (outer - inner) / 2
            rim.append([
                (side * (inner + half + dx), y, top - 0.026 + dz)
                for dx, dz in rounded_rect(half + 0.007, 0.026, 0.013, steps=1)
            ])
        faces = bridge(bm, wood)
        faces += [bm.faces.new(wood[0]), bm.faces.new(wood[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=faces)
        trim.rings(rim, "cream", cap_start=True, cap_end=True)
    # The transom and the two rails meet just inside the mitres.
    party_style.add_box(bm, (-0.281, -0.85, 0.313), (0.281, -0.742, 0.451), 0.017, 1)
    trim.box((-0.28, -0.857, 0.444), (0.28, -0.736, 0.496), 0.014, "cream", 1)
    trim.box((-0.066, 0.837, 0.563), (0.066, 0.894, 0.62), 0.018, "cream", 1)
    order_bevel_faces(bm)


def floorboards(bm, bridge, rounded_rect):
    # The five boards climb and taper into the bow together, right through
    # the space under the two seats. The gaps show the darker hull below.
    sections = [
        (-0.733, 0.226, 0.356), (-0.535, 0.296, 0.356), (0.30, 0.318, 0.356),
        (0.47, 0.28, 0.391), (0.60, 0.239, 0.432), (0.747, 0.094, 0.507),
    ]
    for board in range(-2, 3):
        rings = []
        for y, half_width, height in sections:
            width = 2 * half_width / 5
            profile = rounded_rect(width * 0.5 - 0.0025, 0.023, 0.011, steps=1)
            rings.append([bm.verts.new((board * width + dx, y, height - 0.023 + dz))
                          for dx, dz in profile])
        faces = bridge(bm, rings)
        faces += [bm.faces.new(rings[0]), bm.faces.new(rings[-1])]
        bmesh.ops.recalc_face_normals(bm, faces=faces)


OAR_X = 0.32


def boat_oars(bm, tube):
    # The game derives each pivot from the bounds of that half of the mesh
    # at Y=0 (Blender). Keep blade and loom centred on that same rowlock.
    for x in (-OAR_X, OAR_X):
        tube(bm, [(x, -0.577, 0.526), (x, 0.577, 0.58)], 0.026, sides=8, cap_steps=1)
        party_style.add_box(bm, (x - 0.062, 0.543, 0.57),
                           (x + 0.062, 0.826, 0.606), 0.016, 2)
    order_bevel_faces(bm)


def boat_hardware(trim, torus, place):
    """The loom lies in a fixed, open cradle until the player lifts the oars."""
    grey = albedo("plate_grey") * 0.55
    for side in (-1, 1):
        x = side * OAR_X
        trim.box((x + side * 0.034 - 0.069, -0.044, 0.458),
                 (x + side * 0.034 + 0.069, 0.044, 0.515), 0.012, grey, 1)
        trim.tube([(x + dx, 0, z) for dx, z in
                   [(-0.049, 0.584), (-0.047, 0.543), (-0.034, 0.52),
                    (0, 0.508), (0.034, 0.52), (0.047, 0.543), (0.049, 0.584)]],
                  0.02, grey, segments=8)
    eye = torus(trim.bm, (0, 0, 0), 0.033, 0.015, 12, 6)
    place(trim.bm, eye, Matrix.Translation((0, -0.854, 0.406)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
    trim.paint(eye, grey)
    obj = bpy.data.objects["FishingBoat_Metal"]
    vertex_colour(obj.active_material)
    surface(obj.active_material, 0.35)
    trim.commit(obj)
