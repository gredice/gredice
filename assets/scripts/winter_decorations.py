"""Snow play, winter gardening and ice path decorations. The front is -Y."""

from itertools import pairwise
from math import cos, pi, sin, sqrt, tau
from random import Random

import autumn_props as meadow
import bmesh
import party_style as style
from mathutils import Euler, Matrix, Vector


def loft(m, name, role, sections, caps="shared", closed=False):
    """Connect closed cross-sections with a shared skin and cap both ends.

    `caps="split"` gives each cap its own vertices, so the skin's normals stay
    square to a tile edge and two pieces join without a seam. `closed` joins
    the last section to the first instead.
    """
    rows = [[m.bm.verts.new(p) for p in section] for section in sections]
    faces = []
    if not closed and caps:
        for row in (rows[0], rows[-1]):
            if caps == "split":
                row = [m.bm.verts.new(v.co) for v in row]
            faces.append(m.bm.faces.new(row))
    for a, b in pairwise(rows + rows[:1] if closed else rows):
        for j in range(len(a)):
            faces.append(m.bm.faces.new((a[j - 1], a[j], b[j], b[j - 1])))
    bmesh.ops.recalc_face_normals(m.bm, faces=faces)
    m.part(name, role, faces)


def smooth(points, steps=4):
    """Round a polyline with a Catmull-Rom spline through its points.

    A fourth coordinate, such as a radius, is interpolated with the rest.
    """
    p = [Vector(q) for q in points]
    p = [2 * p[0] - p[1], *p, 2 * p[-1] - p[-2]]
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1 : i + 3]
        for k in range(steps):
            t = k / steps
            out.append(
                0.5
                * (
                    2 * b
                    + (c - a) * t
                    + (2 * a - 5 * b + 4 * c - d) * t * t
                    + (3 * b - a - 3 * c + d) * t**3
                )
            )
    out.append(p[-2])
    return out


def lathe(m, name, role, profile, steps=24, center=(0, 0)):
    """Turn a (radius, height) profile around a vertical axis."""
    loft(
        m,
        name,
        role,
        [
            [
                (center[0] + r * cos(k * tau / steps), center[1] + r * sin(k * tau / steps), z)
                for k in range(steps)
            ]
            for r, z in profile
        ],
    )


def mound(m, name, role, center, radii, steps=20):
    """A dome that rests on the ground, with no rim curling under it."""
    loft(
        m,
        name,
        role,
        [
            [
                (
                    center[0] + radii[0] * r * cos(k * tau / steps),
                    center[1] + radii[1] * r * sin(k * tau / steps),
                    center[2] + radii[2] * z,
                )
                for k in range(steps)
            ]
            for r, z in ((1, 0), (0.97, 0.22), (0.84, 0.56), (0.6, 0.83), (0.28, 0.97))
        ],
    )


def ribbon(m, name, role, points, widths, thickness, side=(1, 0, 0), chamfer=0.02):
    """Sweep a flat board with eased edges along a path, `side` across it."""
    path = list(map(Vector, points))
    side = Vector(side).normalized()
    if isinstance(widths, (int, float)):
        widths = [widths] * len(path)
    sections = []
    for j, (point, width) in enumerate(zip(path, widths)):
        tangent = (path[min(len(path) - 1, j + 1)] - path[max(j - 1, 0)]).normalized()
        normal = tangent.cross(side).normalized()
        w, h = width / 2, thickness / 2
        c = min(chamfer, w * 0.6, h * 0.6)
        sections.append(
            [
                point + side * a + normal * b
                for a, b in (
                    (c - w, -h),
                    (w - c, -h),
                    (w, c - h),
                    (w, h - c),
                    (w - c, h),
                    (c - w, h),
                    (-w, h - c),
                    (-w, c - h),
                )
            ]
        )
    loft(m, name, role, sections)


def blade(m, name, role, points, widths, thickness, up=(0, 0, 1)):
    """Sweep a lens-shaped leaf or wing; `widths` are (left, right) pairs."""
    path = list(map(Vector, points))
    up = Vector(up)
    sections = []
    for j, (point, (left, right)) in enumerate(zip(path, widths)):
        tangent = (path[min(len(path) - 1, j + 1)] - path[max(j - 1, 0)]).normalized()
        across = tangent.cross(up).normalized()
        normal = across.cross(tangent)
        h = thickness[j] if isinstance(thickness, (list, tuple)) else thickness
        sections.append(
            [
                point + across * a + normal * b
                for a, b in (
                    (-left, 0),
                    (-left * 0.6, h * 0.42),
                    (0, h * 0.5),
                    (right * 0.6, h * 0.42),
                    (right, 0),
                    (right * 0.6, -h * 0.42),
                    (0, -h * 0.5),
                    (-left * 0.6, -h * 0.42),
                )
            ]
        )
    loft(m, name, role, sections)


def placed(m, build, matrix):
    """Build a group of parts at the origin, then move it into place."""
    before = set(m.bm.verts)
    build()
    for v in m.bm.verts:
        if v not in before:
            v.co = matrix @ v.co


def stem(m, name, role, points, radii, sides=8, round_start=False, round_end=False):
    """Sweep a tapered stem, keeping its cross-section normal to the curve."""
    path = list(map(Vector, points))
    radii = list(radii)
    for at_end, wanted in ((False, round_start), (True, round_end)):
        if not wanted:
            continue
        a, b = (path[-1], path[-2]) if at_end else (path[0], path[1])
        r = radii[-1] if at_end else radii[0]
        out = (a - b).normalized()
        # Two shrinking rings close the cut end as a dome.
        dome = [(a + out * r * d, r * k) for d, k in ((0.55, 0.84), (0.9, 0.44))]
        if at_end:
            path += [p for p, _ in dome]
            radii += [k for _, k in dome]
        else:
            path = [p for p, _ in reversed(dome)] + path
            radii = [k for _, k in reversed(dome)] + radii
    axis = Vector((0, 1, 0))
    sections = []
    for j, (point, radius) in enumerate(zip(path, radii)):
        tangent = (path[min(len(path) - 1, j + 1)] - path[max(j - 1, 0)]).normalized()
        if abs(axis.dot(tangent)) > 0.98:
            axis = Vector((1, 0, 0))
        side = tangent.cross(axis).normalized()
        axis = side.cross(tangent)
        sections.append(
            [
                point
                + radius * (axis * cos(k * tau / sides) + side * sin(k * tau / sides))
                for k in range(sides)
            ]
        )
    loft(m, name, role, sections)


def frond(m, role, origin, angle, rise, length, width, lobes):
    """Fold a leafy spray along its central vein, widening each pair of lobes."""
    c, s = cos(angle), sin(angle)
    sections = []
    for t, w in lobes:
        z = origin[2] + rise * t + 0.036 * sin(pi * t)
        sections.append(
            [
                (
                    origin[0] + length * t * c - y * s,
                    origin[1] + length * t * s + y * c,
                    z + h,
                )
                for y, h in (
                    (-w * width, 0),
                    (0, 0.036 * w),
                    (w * width, 0),
                    (0, -0.021 * w),
                )
            ]
        )
    loft(m, "Leaf", role, sections)


# Snowdrops: (foot x, foot y, heading the bell nods to, stem height). They
# stand apart and nod every way, so each side of the clump shows a bell.
SNOWDROPS = [
    (-0.02, 0.03, 2.5, 0.47),
    (0.1, 0.11, 0.9, 0.4),
    (-0.13, 0.08, 3.3, 0.37),
    (0.1, -0.08, 5.7, 0.43),
    (-0.08, -0.12, 4.4, 0.35),
    (0.02, 0.17, 1.75, 0.32),
]
SNOWDROP_REACH = 0.4


def build_snowdrops(obj, material):
    """A clump of snowdrops that grows straight from the lawn, with no base.

    Built with the blades of `autumn_props`, which carry the same gradient as
    the meadow and need no swap for `enableGardenPlantDetails`.
    """
    meadow.surface(material, meadow.SATIN)
    model = meadow.Model()
    rng = Random(5)
    # Cooler than the lawn, so the clump stands apart from the grass.
    leaf = meadow.mix(meadow.albedo("evergreen"), meadow.albedo("snow"), 0.06)
    leaf_tip = meadow.mix(meadow.albedo("evergreen"), meadow.albedo("crop_leaf_light"), 0.45)
    stalk = meadow.mix(meadow.albedo("crop_leaf"), meadow.albedo("evergreen"), 0.4)
    white = meadow.mix(meadow.albedo("snow"), meadow.albedo("cream"), 0.55) * 1.12
    blush = meadow.mix(white, meadow.albedo("crop_leaf_light"), 0.35)
    mark = meadow.albedo("crop_leaf")

    # Strap leaves in pairs: tall between the stems, low round the edge.
    for count, radius, apex, reach, width, turn in (
        (6, 0.05, (0.24, 0.29), (0.05, 0.1), 0.058, 0.4),
        (9, 0.1, (0.19, 0.25), (0.1, 0.16), 0.056, 0.1),
        (9, 0.12, (0.11, 0.16), (0.14, 0.19), 0.05, 0.45),
    ):
        for index in range(count):
            azimuth = tau * (index + rng.uniform(-0.25, 0.25)) / count + turn
            top = rng.uniform(*apex)
            model.blade(
                (radius * cos(azimuth), radius * sin(azimuth), 0),
                azimuth,
                top,
                rng.uniform(*reach),
                width * rng.uniform(0.9, 1.1),
                leaf,
                tip_colour=leaf_tip,
                tip_height=top * rng.uniform(0.8, 1),
                twist=rng.uniform(-0.4, 0.4),
                root_value=0.62,
                # Straps stay broad almost to the tip.
                taper=0.45,
            )

    for x, y, heading, height in SNOWDROPS:
        ahead = Vector((cos(heading), sin(heading), 0))
        foot = Vector((x, y, 0))

        def at(forward, z):
            return foot + ahead * forward + Vector((0, 0, z))

        model.tube(
            [
                at(0, 0),
                at(0.004, height * 0.55),
                at(0.018, height - 0.035),
                at(0.05, height - 0.012),
                at(0.083, height - 0.03),
                at(0.094, height - 0.062),
            ],
            [0.018, 0.016, 0.014, 0.013, 0.012, 0.012],
            stalk,
            segments=6,
            caps=("flat", "flat"),
        )
        neck = at(0.096, height - 0.07)
        model.blob(neck, (0.026, 0.026, 0.028), stalk, segments=8, rings=5)
        # The bell hangs a little outward. Three long petals stand open round
        # a short inner cup with a green mark at its lip.
        hang = (ahead * 0.16 - Vector((0, 0, 1))).normalized()
        model.lathe(
            neck + hang * 0.02,
            [(0.016, 0), (0.034, 0.03), (0.038, 0.066), (0.03, 0.088), (0, 0.082)],
            lambda _r, h: mark if h > 0.06 else white,
            segments=8,
            axis=hang,
        )
        frame = hang.to_track_quat("Z", "Y").to_matrix()
        for k in range(3):
            around = tau * k / 3 + heading + 0.5
            out = frame @ Vector((cos(around), sin(around), 0))
            along = (hang + out * 0.5).normalized()
            middle = neck + hang * 0.072 + out * 0.043
            face = (out - along * out.dot(along)).normalized()
            matrix = Matrix((face.cross(along), face, along)).transposed()
            petal = model.blob(
                middle,
                (0.04, 0.019, 0.07),
                white,
                segments=8,
                rings=6,
                matrix=matrix,
                # Broadest below the middle, like a drop.
                shape=lambda d: 1 + 0.16 * d.z,
            )
            model.paint_verts(
                petal,
                lambda co, middle=middle, along=along: meadow.mix(
                    blush, white, meadow.smooth((co - middle).dot(along) / 0.07 + 1)
                ),
            )
    model.settle()
    meadow.fit_check(model, "WinterSnowdrops", SNOWDROP_REACH, 0.49)
    return model.commit(obj)


def build(i, m, curved=False):
    box, ball, rod, ring = m.box, m.ball, m.rod, m.ring
    sides = (-1, 1)
    upright = (pi / 2, 0, 0)

    def bead(name, role, xyz, r, *, detail=True):
        ball(name, role, xyz, r, detail=detail)

    if i == 1:
        for s in sides:
            y = 0.2 * s
            # Runner and front curl are one tube that ends inside the slat.
            path = [(-0.345, y, 0.05), (0.285, y, 0.05)] + [
                (0.285 + 0.085 * sin(k * pi / 10), y, 0.135 - 0.085 * cos(k * pi / 10))
                for k in range(1, 11)
            ]
            stem(m, "Runner", "holiday_red", path + [(0.22, y, 0.22)], [0.05] * 13, 12, True)
            for x in (-0.26, 0.14):
                box("Brace", "timber_deep", (x, y, 0.15), (0.12, 0.11, 0.19))
                bead("Bolt", "iron", (x, y * 1.275, 0.165), 0.022)
        for y in (-0.19, 0, 0.19):
            box("Slat", "timber_dark", (-0.05, y, 0.245), (0.712, 0.174, 0.083))
        # One folded blanket lies across the back and turns down over the side.
        drape = [
            (-0.313, 0.168),
            (-0.313, 0.262),
            (-0.305, 0.298),
            (-0.286, 0.317),
            (-0.25, 0.3225),
            (0, 0.3225),
            (0.262, 0.3225),
        ]
        ribbon(m, "Blanket", "enamel_blue", [(-0.208, y, z) for y, z in drape], 0.3, 0.072, chamfer=0.028)
        # Cloth is matte, whatever the finish of its colour role.
        m.bands[m.obj.vertex_groups[-1].index] = "matte"
        for x in (-0.275, -0.141):
            ribbon(m, "Stripe", "cream", [(x, y, z) for y, z in drape], 0.04, 0.084, chamfer=0.008)

        # Face down the straight track with the runners centred on its grooves.
        for v in m.bm.verts:
            x, y, z = v.co
            v.co = y, -x, z

    elif i == 2:
        ball("Body", "snow", (0, 0.035, 0.23), (0.272, 0.24, 0.23))
        ball("Head", "snow", (0, -0.024, 0.537), (0.233, 0.213, 0.216))
        for s in sides:
            lean = (0, s * 0.215, 0)
            ball(
                "Ear",
                "snow",
                (0.122 * s, -0.016, 0.824),
                (0.085, 0.076, 0.218),
                rot=lean,
            )
            ball(
                "Lining",
                "cream",
                (0.128 * s, -0.076, 0.845),
                (0.047, 0.026, 0.14),
                rot=lean,
            )
            bead("Eye", "ink_violet", (0.092 * s, -0.211, 0.569), 0.032)
            bead("Glint", "cream", (0.092 * s + 0.008, -0.238, 0.581), 0.01)
            ball(
                "Cheek",
                "snow",
                (0.134 * s, -0.193, 0.512),
                (0.037, 0.022, 0.023),
            )
            ball("Paw", "snow", (0.157 * s, -0.156, 0.083), (0.109, 0.141, 0.083))
        bead("Tail", "snow", (0, 0.262, 0.181), 0.095)
        rod(
            "Carrot",
            "carrot_orange",
            (0, -0.212, 0.514),
            (0, -0.383, 0.499),
            0.054,
            0.012,
        )
        for z, col in ((0.35, "textile_rust"), (0.39, "cream"), (0.43, "textile_rust")):
            ring("Scarf", col, (0, 0, z), 0.185, 0.046)
        box(
            "Hem",
            "cream",
            (0.138, -0.224, 0.226),
            (0.107, 0.015, 0.029),
            0.006,
            (0, -0.24, 0),
        )
        box(
            "ScarfEnd",
            "textile_rust",
            (0.12, -0.186, 0.297),
            (0.11, 0.073, 0.223),
            rot=(0, -0.24, 0),
        )

    elif i == 3:
        box("Keep", "snow", (0, 0.099, 0.197), (0.675, 0.294, 0.394), 0.07)
        box("Lintel", "snow", (0, -0.116, 0.328), (0.514, 0.198, 0.132), 0.04)
        for sign in sides:
            box(
                "Pier",
                "snow",
                (0.157 * sign, -0.123, 0.145),
                (0.131, 0.181, 0.29),
                0.04,
            )
        surround = (
            [(-0.112, -0.211, 0)]
            + [
                (0.112 * cos(j * pi / 10), -0.211, 0.175 + 0.112 * sin(j * pi / 10))
                for j in range(10, -1, -1)
            ]
            + [(0.112, -0.211, 0)]
        )
        stem(m, "Surround", "snow", surround, [0.034] * len(surround))
        for x in (-0.176, 0, 0.176):
            box("Battlement", "snow", (x, 0.14, 0.419), (0.122, 0.142, 0.106))
        # The dark doorway sits just behind the surround and fills it.
        box("Door", "iron", (0, -0.166, 0.089), (0.198, 0.056, 0.178), 0.006)
        ball("Arch", "iron", (0, -0.172, 0.175), (0.102, 0.022, 0.104))
        mound(m, "Drift", "snow", (0.03, 0.25, 0), (0.24, 0.1, 0.16))
        for s in sides:
            x = 0.298 * s
            rod("Tower", "snow", (x, -0.077, 0), (x, -0.077, 0.502), 0.144, 0.12)
            ring("Cornice", "snow", (x, -0.077, 0.486), 0.103, 0.041)
            for j in range(4):
                a = pi * j / 2
                box(
                    "Crown",
                    "snow",
                    (x + 0.095 * cos(a), -0.077 + 0.095 * sin(a), 0.541),
                    (0.093, 0.093, 0.1),
                )
            box("Slit", "iron", (x, -0.206, 0.293), (0.051, 0.027, 0.107))
        rod("Pole", "timber_deep", (-0.298, -0.077, 0.47), (-0.298, -0.077, 0.819), 0.023)
        bead("Finial", "holiday_gold", (-0.298, -0.077, 0.835), 0.039)
        box("Pennant", "textile_rust", (-0.163, -0.077, 0.722), (0.256, 0.044, 0.145))
        box("Crossbar", "holiday_gold", (-0.208, -0.077, 0.722), (0.041, 0.053, 0.145))

    elif i == 4:
        for s in sides:
            x = 0.306 * s
            # The rack's posts go straight into the ground.
            box("Post", "timber_dark", (x, 0.12, 0.38), (0.12, 0.12, 0.76))
            x = s * 0.121
            tilt = (-0.19, 0, 0)
            # One board leans on the rack and curls forward into a rounded tip.
            ribbon(
                m,
                "Ski",
                "enamel_blue",
                [
                    (x, -0.217, 0.012),
                    (x, -0.022, 1.02),
                    (x, -0.014, 1.085),
                    (x, -0.022, 1.14),
                    (x, -0.046, 1.185),
                    (x, -0.082, 1.215),
                ],
                [0.176, 0.176, 0.174, 0.164, 0.142, 0.1],
                0.079,
                chamfer=0.032,
            )
            for z in (0.894, 0.993):
                box(
                    "Mark",
                    "cream",
                    (x, -0.149 + (z - 0.565) * 0.192, z),
                    (0.167, 0.018, 0.046),
                    0.007,
                    tilt,
                )
            box("Binding", "holiday_red", (x, -0.174, 0.481), (0.131, 0.103, 0.16), 0.03, tilt)
            box("Clasp", "iron", (x, -0.222, 0.49), (0.097, 0.031, 0.067), 0.014, tilt)
            box("Heel", "holiday_red", (x, -0.209, 0.276), (0.128, 0.102, 0.069), 0.022, tilt)
            bead("Peg", "timber_deep", (0.305 * s, -0.059, 0.667), 0.035)
        box("Crosspiece", "timber_light", (0, -0.001, 0.669), (0.786, 0.12, 0.145))

    elif i == 5:
        # Hand-packed balls: round in outline and a little uneven. The top
        # one is pressed into the three under it.
        for j, (x, y, z, r) in enumerate(
            [
                (-0.29, -0.14, 0.14, 0.14),
                (-0.012, -0.14, 0.145, 0.145),
                (-0.157, 0.103, 0.135, 0.135),
                (-0.152, -0.05, 0.345, 0.13),
            ]
        ):
            m.part(
                "Snowball",
                "snow",
                style.add_blob(m.bm, (x, y, z), (r,) * 3, 3, 0.022, 1.9 * j),
            )

        def pail_row(y, r):
            return [
                (
                    0.263 + r * cos(a * pi / 10),
                    y,
                    0.16 - 0.09 * (y + 0.136) + r * sin(a * pi / 10),
                )
                for a in range(20)
            ]

        loft(
            m,
            "Pail",
            "holiday_red",
            [
                pail_row(y, r)
                for y, r in (
                    (0.201, 0.117),
                    (0.183, 0.128),
                    (-0.136, 0.157),
                    (-0.136, 0.125),
                    (0.163, 0.096),
                )
            ],
        )
        ring("Lip", "holiday_red", (0.263, -0.136, 0.16), 0.141, 0.019, upright)
        for sign in sides:
            bead("Rivet", "iron", (0.263 + 0.145 * sign, -0.067, 0.132), 0.023)
        handle = [
            (
                0.263 + 0.164 * cos(k * pi / 14),
                -0.067 - 0.185 * sin(k * pi / 14),
                0.132 - 0.112 * sin(k * pi / 14),
            )
            for k in range(15)
        ]
        stem(m, "Handle", "holiday_gold", handle, [0.018] * 15)

    elif i == 6:
        # One turned pot with a rolled rim, instead of a cone through a ring.
        lathe(
            m,
            "Pot",
            "terracotta",
            [
                (0.168, 0),
                (0.186, 0.014),
                (0.243, 0.248),
                (0.27, 0.262),
                (0.277, 0.288),
                (0.264, 0.314),
                (0.236, 0.322),
                (0.2, 0.3),
            ],
        )
        ring("Band", "cream", (0, 0, 0.165), 0.224, 0.018)
        ball("Crown", "evergreen", (0, 0, 0.42), (0.27, 0.27, 0.17))
        # Six spined leaves lie over the dome, berries between them.
        for j in range(6):
            a = pi * j / 3
            out = Vector((cos(a), sin(a), 0))
            points, widths = [], []
            for k in range(13):
                u = k / 12
                points.append(
                    out * (0.07 + 0.31 * u) + Vector((0, 0, 0.598 - 0.03 * u - 0.19 * u * u))
                )
                w = 0.012 + 0.105 * sin(pi * u**0.9) ** 0.55 * (
                    0.72 + 0.28 * abs(cos(3 * pi * u)) ** 0.7
                )
                widths.append((w, w))
            blade(
                m,
                "Leaf",
                "canopy_light" if j % 2 else "evergreen",
                points,
                widths,
                0.06,
            )
            if j % 2 == 0:
                b = a + pi / 6
                c, s = cos(b), sin(b)
                for d, r, z in [(-0.062, 0.2, 0.555), (0.062, 0.2, 0.555), (0, 0.15, 0.622)]:
                    bead("Berry", "apple_red", (r * c - d * s, r * s + d * c, z), 0.068)

    elif i == 8:
        # Three boards and the taller back wall stand around a sunken bed.
        box("Frame", "timber_dark", (0, -0.285, 0.135), (0.828, 0.08, 0.27), 0.035)
        for s in sides:
            box("Frame", "timber_dark", (0.374 * s, 0, 0.135), (0.08, 0.65, 0.27), 0.035)
        box("Soil", "bed_soil", (0, 0, 0.2), (0.7, 0.52, 0.06), 0.012)
        box("Back", "timber_dark", (0, 0.284, 0.23), (0.823, 0.08, 0.463))
        # Six seedlings stand apart, each a short stem and two leaves.
        for column, x in enumerate((-0.225, 0, 0.225)):
            for row, y in enumerate((-0.125, 0.085)):
                turn = 0.6 + 1.1 * ((column + row) % 2)
                stem(m, "Sprout", "crop_leaf", [(x, y, 0.22), (x, y, 0.3)], [0.018] * 2, 6)
                for s in sides:
                    ball(
                        "Leaf",
                        "crop_leaf",
                        (x + 0.04 * s * cos(turn), y + 0.04 * s * sin(turn), 0.318),
                        (0.03, 0.036, 0.06),
                        rot=(0, s * 0.95, turn),
                        detail=False,
                    )
        tilt = (-0.364, 0, 0)
        for s in sides:
            box(
                "Rail", "timber_light", (0.376 * s, 0, 0.561), (0.071, 0.61, 0.068), 0.018, tilt
            )
            box(
                "Bar",
                "timber_dark",
                (0, 0.285 * s, 0.561 - 0.109 * s),
                (0.82, 0.068, 0.069),
                0.018,
                tilt,
            )
            rod(
                "Prop",
                "iron",
                (0.371 * s, -0.2, 0.24),
                (0.371 * s, -0.14, 0.611),
                0.018,
            )
        box("Glazing", "rime_light", (0, 0, 0.561), (0.709, 0.556, 0.017), 0.006, tilt)
        box("Latch", "holiday_gold", (0, -0.311, 0.661), (0.176, 0.054, 0.044), 0.016, tilt)
        for side in sides:
            box(
                "Corner",
                "timber_deep",
                (0.376 * side, -0.306, 0.123),
                (0.072, 0.086, 0.246),
            )
            bead("Rivet", "iron", (0.376 * side, -0.341, 0.164), 0.019)

    elif i == 9:
        # Bare stems grow from the ground, bow outwards and fork into two
        # drooping twigs.
        for j in range(5):
            a = 2 * pi * j / 5 + 0.3
            out = Vector((cos(a), sin(a), 0))
            side = Vector((-sin(a), cos(a), 0))
            up = Vector((0, 0, 1))
            h = (0.6, 0.71, 0.52, 0.47, 0.57)[j]
            reach = (0.2, 0.15, 0.23, 0.21, 0.18)[j]
            fork = out * reach + up * h * 0.8
            path = smooth(
                [
                    (*(out * 0.035), 0.048),
                    (*(out * (0.04 + reach * 0.2) + up * h * 0.3), 0.038),
                    (*(out * (0.03 + reach * 0.62) + up * h * 0.58), 0.032),
                    (*fork, 0.027),
                ],
                3,
            )
            stem(m, "Stem", "trunk", [p.xyz for p in path], [p.w for p in path], 8)
            for sign in sides:
                lift = h * (0.2 if sign > 0 else 0.1)
                knee = fork + out * 0.05 + side * sign * 0.065 + up * lift * 0.7
                tip = fork + out * 0.115 + side * sign * 0.105 + up * lift * 0.82
                stem(m, "Twig", "trunk", smooth([fork, knee, tip], 2), [0.026, 0.024, 0.022, 0.02, 0.018], 6)
                bead("Berry", "carrot_orange", tip, 0.058)
                bead(
                    "Berry",
                    "carrot_orange",
                    knee + up * 0.045 - side * sign * 0.012,
                    0.047,
                )
            if j % 2 == 0:
                bead("Berry", "carrot_orange", path[6].xyz + side * 0.068, 0.045)
        # Cut the leaning stems level with the ground.
        for v in m.bm.verts:
            v.co.z = max(0, v.co.z)

    elif i == 10:
        # Match the harvest barrow's splay, axle, rear feet and six-degree pitch.
        ring("Wheel", "iron", (-0.69, 0, 0.24), 0.196, 0.044, upright)
        rod("Hub", "timber_light", (-0.69, -0.095, 0.24), (-0.69, 0.095, 0.24), 0.063)
        rod("Axle", "iron", (-0.69, -0.265, 0.24), (-0.69, 0.265, 0.24), 0.026)
        for j in range(6):
            a = j * pi / 3
            stem(
                m,
                "Spoke",
                "timber_light",
                [(-0.69, 0, 0.24), (-0.69 + 0.19 * cos(a), 0, 0.24 + 0.19 * sin(a))],
                [0.036, 0.031],
                7,
            )
        for s in sides:
            stem(
                m,
                "Rail",
                "timber_dark",
                [(-0.71, s * 0.20, 0.265), (0.89, s * 0.32, 0.55)],
                [0.049, 0.049],
            )
            box(
                "Grip",
                "timber_dark",
                (0.80, s * 0.32, 0.535),
                (0.24, 0.098, 0.098),
                0.021,
                (0, -0.16, 0),
            )
            stem(
                m,
                "Leg",
                "timber_deep",
                [(0.23, s * 0.245, 0.43), (0.38, s * 0.31, 0.04)],
                [0.048, 0.043],
            )
            box("Foot", "timber_deep", (0.39, s * 0.31, 0.022), (0.18, 0.085, 0.044), 0.012)
        rod("Brace", "timber_deep", (0.25, -0.245, 0.40), (0.25, 0.245, 0.40), 0.032)
        first_tray_group = len(m.obj.vertex_groups)
        # A short tray that narrows towards the wheel, so the wheel shows
        # past it from the handle side too.
        x0, x1, rise, splay = -0.30, 0.5, 0.25, 0.065

        def half(x):
            return 0.235 + 0.055 * (x - x0) / (x1 - x0)

        ribbon(
            m,
            "Floor",
            "enamel_blue",
            [(x0, 0, 0.03), (x1, 0, 0.03)],
            [2 * half(x0) + 0.06, 2 * half(x1) + 0.06],
            0.06,
            (0, 1, 0),
        )
        middle = (x0 + x1) / 2
        for s in sides:
            along = (x1 - x0, s * (half(x1) - half(x0)), 0)
            ribbon(
                m,
                "Side",
                "enamel_blue",
                [
                    (middle, s * half(middle), 0.02),
                    (middle, s * (half(middle) + splay), rise),
                ],
                x1 - x0 + 0.05,
                0.065,
                along,
            )
            stem(
                m,
                "Lip",
                "enamel_blue",
                [
                    (x0 - 0.02, s * (half(x0) + splay + 0.004), rise),
                    (x1 + 0.02, s * (half(x1) + splay + 0.004), rise),
                ],
                [0.038] * 2,
                8,
                True,
                True,
            )
        for x in (x0, x1):
            ribbon(
                m,
                "End",
                "enamel_blue",
                [(x, 0, 0.02), (x, 0, rise)],
                [2 * half(x) + 0.03, 2 * (half(x) + splay)],
                0.062,
                (0, 1, 0),
            )
            stem(
                m,
                "Lip",
                "enamel_blue",
                [(x, -half(x) - splay, rise), (x, half(x) + splay, rise)],
                [0.038] * 2,
                8,
            )
        # Fir boughs lean on the handle end: short, flat tiers of needles.
        for x, y, z, heading, length in (
            (0.02, 0.1, 0.1, 0.56, 0.5),
            (0.04, -0.11, 0.1, -0.54, 0.49),
            (-0.03, -0.005, 0.15, 0.02, 0.6),
        ):
            pitch = 0.55
            direction = Vector(
                (cos(heading) * cos(pitch), sin(heading) * cos(pitch), sin(pitch))
            )
            origin = Vector((x, y, z))
            stem(
                m,
                "Twig",
                "trunk",
                [origin - direction * 0.1, origin + direction * 0.08],
                [0.032, 0.03],
                8,
                True,
            )
            tiers = [
                (0, 0.3),
                (0.05, 0.86),
                (0.11, 1),
                (0.3, 0.5),
                (0.36, 0.8),
                (0.42, 0.84),
                (0.6, 0.4),
                (0.66, 0.62),
                (0.72, 0.64),
                (0.9, 0.3),
                (0.97, 0.17),
                (1, 0.06),
            ]
            blade(
                m,
                "Bough",
                "evergreen",
                [
                    origin + direction * length * t - Vector((0, 0, 0.05 * t * t))
                    for t, _ in tiers
                ],
                [(0.15 * w, 0.15 * w) for _, w in tiers],
                [0.075 - 0.04 * t for t, _ in tiers],
            )
        # Two cones on their sides, with raised scale rows.
        for x, y, heading in ((-0.175, -0.1, 0.9), (-0.06, -0.14, -0.5)):
            turn = (pi / 2 - 0.12, 0, heading)
            center = Vector((x, y, 0.118))
            ball("Cone", "conker", center, (0.064, 0.064, 0.102), rot=turn)
            for d in (-0.03, 0.035):
                ring(
                    "Scale",
                    "nut_caramel",
                    center + Euler(turn).to_matrix() @ Vector((0, 0, d)),
                    0.064 * sqrt(1 - (d / 0.102) ** 2) - 0.003,
                    0.017,
                    turn,
                )
        rod("Spool", "timber_dark", (-0.185, 0.115, 0.05), (-0.185, 0.115, 0.3), 0.06)
        ball("Twine", "hay", (-0.185, 0.115, 0.175), (0.112, 0.112, 0.088))
        for v in m.bm.verts:
            groups = v[m.deform].keys()
            if not any(group >= first_tray_group for group in groups):
                continue
            x, y, z = v.co
            v.co = (
                x * cos(0.105) - z * sin(0.105),
                y,
                0.415 + x * sin(0.105) + z * cos(0.105),
            )

    elif i == 11:
        rod("Base", "ice_blue", (0, 0, 0), (0, 0, 0.1), 0.286, 0.268)
        # Four ice pillars leave a window on each diagonal, so the candle
        # shows from every side the camera takes. Their jambs are rounded.
        for q in range(4):
            sections = []
            for d, full in (
                (-1, 0.3),
                (-0.94, 0.72),
                (-0.78, 1),
                (-0.3, 1),
                (0.3, 1),
                (0.78, 1),
                (0.94, 0.72),
                (1, 0.3),
            ):
                a = q * pi / 2 + 0.31 * d
                sections.append(
                    [
                        ((0.228 + r * full) * cos(a), (0.228 + r * full) * sin(a), z)
                        for r, z in (
                            (0.05, 0.07),
                            (0.042, 0.375),
                            (-0.044, 0.375),
                            (-0.046, 0.07),
                        )
                    ]
                )
            loft(m, "Ice", "ice_blue", sections)
        band = [
            [
                (r * cos(a), r * sin(a), z)
                for r, z in (
                    (0.262, 0.352),
                    (0.276, 0.368),
                    (0.266, 0.452),
                    (0.247, 0.47),
                    (0.2, 0.47),
                    (0.181, 0.452),
                    (0.181, 0.368),
                    (0.196, 0.352),
                )
            ]
            for a in (k * tau / 28 for k in range(28))
        ]
        loft(m, "Ice", "ice_blue", band, closed=True)
        ring("Lip", "rime_light", (0, 0, 0.466), 0.222, 0.031)
        rod("Wax", "cream", (0, 0, 0.09), (0, 0, 0.3), 0.1)
        ball("Glow", "lamp_warm", (0, 0, 0.362), (0.052, 0.052, 0.088))
        for s in sides:
            ball(
                "Sprig",
                "evergreen",
                (0.134 * s, -0.231, 0.079),
                (0.151, 0.077, 0.055),
                rot=(0, 0, s * 0.41),
            )
        bead("Berry", "holiday_red", (0, -0.269, 0.107), 0.063)

    elif i == 12:
        # Two stone slabs a half tile apart, so a row of tiles keeps one
        # stride. Each sits in a rim of ice.
        for j, y in enumerate((-0.25, 0.25)):
            x = 0.045 * (1 - 2 * j)

            def outline(grow, z, x=x, y=y, j=j):
                points = []
                for k in range(28):
                    a = k * tau / 28
                    c, s = cos(a), sin(a)
                    # A rounded rectangle with a slightly uneven edge; the
                    # square roots gather the points at its corners.
                    r = 1 + 0.035 * sin(2 * a + 1.7 * j) + 0.022 * sin(3 * a + 0.9 + 2.3 * j)
                    px = 0.3 * r * abs(c) ** 0.5 * (1 if c > 0 else -1)
                    py = 0.145 * r * abs(s) ** 0.5 * (1 if s > 0 else -1)
                    k = 1 + grow / sqrt(px * px + py * py)
                    points.append((x + px * k, y + py * k, z))
                return points

            loft(
                m,
                "Ice",
                "ice_blue",
                [
                    outline(0.036, 0),
                    outline(0.04, 0.014),
                    outline(0.032, 0.027),
                    outline(0.016, 0.033),
                    outline(-0.006, 0.034),
                ],
            )
            loft(
                m,
                "Slab",
                "stone",
                [
                    outline(-0.004, 0.02),
                    outline(0, 0.058),
                    outline(-0.006, 0.071),
                    outline(-0.018, 0.078),
                    outline(-0.034, 0.08),
                ],
            )

    elif i == 13:
        lathe(
            m,
            "Stump",
            "trunk",
            [
                (0.236, 0),
                (0.224, 0.03),
                (0.196, 0.1),
                (0.182, 0.36),
                (0.177, 0.43),
                (0.164, 0.458),
                (0.14, 0.47),
            ],
        )
        lathe(m, "Cut", "end_grain", [(0.146, 0.46), (0.14, 0.474), (0.122, 0.478)])
        ring("Grain", "end_grain", (0, 0, 0.474), 0.072, 0.015)

        def skate():
            # Heel at the origin, toe towards +X.
            box("Boot", "cream", (0.14, 0, 0.065), (0.28, 0.165, 0.13), 0.055)
            box("Ankle", "cream", (0.066, 0, 0.17), (0.148, 0.152, 0.2), 0.04)
            box("Cuff", "cream", (0.066, 0, 0.268), (0.164, 0.168, 0.055), 0.022)
            box("Blade", "steel", (0.14, 0, -0.079), (0.29, 0.042, 0.048), 0.018)
            for x in (0.055, 0.225):
                box("Heel", "iron", (x, 0, -0.032), (0.05, 0.054, 0.07), 0.012)
            for z in (0.15, 0.213):
                box("Lace", "holiday_red", (0.14, 0, z), (0.03, 0.118, 0.034), 0.012)

        for s in sides:
            # Each skate hangs toe down against one side of the stump.
            placed(
                m,
                skate,
                Matrix.Translation((s * 0.272, 0.11, 0.193))
                @ Euler((0, 0.4, -pi / 2)).to_matrix().to_4x4()
                @ Matrix.Scale(0.92, 4),
            )
            cord = smooth(
                [
                    (s * 0.272, 0.01, 0.42),
                    (s * 0.24, 0.006, 0.462),
                    (s * 0.17, 0.003, 0.489),
                    (s * 0.08, 0, 0.494),
                    (0, 0, 0.5),
                ],
                2,
            )
            stem(m, "Cord", "holiday_red", cord, [0.017] * len(cord), 6)
            ring("Bow", "holiday_red", (0.058 * s, 0, 0.535), 0.052, 0.016, upright)
        bead("Knot", "holiday_red", (0, 0, 0.505), 0.034)

    elif i == 14:
        # A carved swan that rests on the ground, facing the front.
        ball("Body", "ice_blue", (0, 0.06, 0.228), (0.165, 0.25, 0.14))
        ball("Tail", "ice_blue", (0, 0.305, 0.3), (0.075, 0.12, 0.05), rot=(0.6, 0, 0))
        neck = smooth(
            [
                (0, -0.05, 0.22, 0.105),
                (0, -0.2, 0.268, 0.094),
                (0, -0.288, 0.36, 0.078),
                (0, -0.272, 0.455, 0.064),
                (0, -0.212, 0.526, 0.055),
                (0, -0.186, 0.594, 0.05),
                (0, -0.214, 0.645, 0.05),
                (0, -0.268, 0.655, 0.054),
            ],
            3,
        )
        stem(m, "Neck", "ice_blue", [p.xyz for p in neck], [p.w for p in neck], 12, False, True)
        ball("Head", "ice_blue", (0, -0.283, 0.651), (0.066, 0.084, 0.061))
        rod("Beak", "rime_light", (0, -0.33, 0.648), (0, -0.425, 0.622), 0.036, 0.013)
        for s in sides:
            # One raised wing a side, its trailing edge cut into three feathers.
            points, widths, thick = [], [], []
            for j in range(19):
                u = j / 18
                points.append(
                    (s * (0.135 + 0.125 * u), -0.1 + 0.4 * u, 0.27 + 0.31 * u**0.85)
                )
                swell = sin(pi * u**0.8) ** 0.6
                feather = 0.66 + 0.34 * abs(sin(3 * pi * u)) ** 0.6
                edge = (0.012 + 0.075 * swell, 0.012 + 0.125 * swell * feather)
                widths.append(edge if s > 0 else edge[::-1])
                thick.append(0.03 + 0.05 * swell)
            blade(m, "Wing", "rime", points, widths, thick, (s * 0.95, 0.25, 0.3))
        # Sit the rounded belly flat on the ground.
        for v in m.bm.verts:
            v.co.z = max(0, v.co.z - 0.12)

    elif i == 15:
        # A packed snowbank. Both ends share one even section and run square
        # to the tile edge, so pieces and bends join without a seam. The game
        # swaps in a variant that rounds down to the ground where a run stops.
        length = pi / 4 if curved else 1
        reach = 0.26 / length

        def bank(group, open_start, open_end):
            # A row right behind each end keeps its normals square to the edge.
            marks = {j / 20 for j in range(21)} | {0.006, 0.994}
            for is_open, at in ((open_start, lambda k: k), (open_end, lambda k: 1 - k)):
                if is_open:
                    # `at` turns a distance from this end into t, and back.
                    marks = {t for t in marks if at(t) > reach * 0.25}
                    marks |= {at(reach * k) for k in (0.012, 0.07, 0.2)}
            rows = []
            for t in sorted(marks):
                angle = t * pi / 2 if curved else 0
                x, y = (
                    (0.5 - 0.5 * sin(angle), 0.5 - 0.5 * cos(angle))
                    if curved
                    else (0.5 - t, 0)
                )
                # The lumps fade out, and level off, at both ends.
                lumps = sin(pi * t) ** 2
                high = 0.165 + lumps * (
                    0.012 + 0.04 * sin(3 * pi * t + 0.5) + 0.013 * sin(7 * pi * t)
                )
                wide = 0.19 + lumps * 0.018 * sin(4 * pi * t + 2)
                lean = lumps * 0.03 * sin(2.4 * pi * t + 1)
                for is_open, k in ((open_start, t / reach), (open_end, (1 - t) / reach)):
                    if is_open and k < 1:
                        nose = sqrt(1 - (1 - k) ** 2)
                        high *= nose
                        wide *= 0.25 + 0.75 * nose
                rows.append(
                    [
                        (
                            x + (wide * u + lean * f) * sin(angle),
                            y + (wide * u + lean * f) * cos(angle),
                            f * high,
                        )
                        for u, f in (
                            (-1.14, 0),
                            (-1, 0.07),
                            (-0.88, 0.3),
                            (-0.7, 0.62),
                            (-0.42, 0.9),
                            (0, 1),
                            (0.42, 0.9),
                            (0.7, 0.62),
                            (0.88, 0.3),
                            (1, 0.07),
                            (1.14, 0),
                        )
                    ]
                )
            loft(m, group, "snow", rows, "split")

        bank("Bank", False, False)
        bank("EndA", True, False)
        bank("EndB", False, True)
        bank("Ends", True, True)

    else:
        raise ValueError(f"Unknown winter decoration {i}")
