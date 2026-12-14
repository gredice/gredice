"""Snow play, winter gardening and ice path decorations. The front is -Y."""

from itertools import pairwise
from math import cos, pi, sin, tau

import bmesh
from mathutils import Vector


def loft(m, name, role, sections):
    """Connect closed cross-sections with a shared skin and cap both ends."""
    rows = [[m.bm.verts.new(p) for p in section] for section in sections]
    faces = [m.bm.faces.new(row) for row in (rows[0], rows[-1])]
    for a, b in pairwise(rows):
        for j in range(len(a)):
            faces.append(m.bm.faces.new((a[j - 1], a[j], b[j], b[j - 1])))
    bmesh.ops.recalc_face_normals(m.bm, faces=faces)
    m.part(name, role, faces)


def stem(m, name, role, points, radii, sides=8):
    """Sweep a tapered stem, keeping its cross-section normal to the curve."""
    path = list(map(Vector, points))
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


def build(i, m, curved=False):
    box, ball, rod, ring = m.box, m.ball, m.rod, m.ring
    sides = (-1, 1)
    upright = (pi / 2, 0, 0)

    def bead(name, role, xyz, r, *, detail=True):
        ball(name, role, xyz, r, detail=detail)

    if i == 1:
        for s in sides:
            y = 0.2 * s
            box("Runner", "holiday_red", (-0.06, y, 0.039), (0.73, 0.08, 0.078), 0.035)
            for x in (-0.26, 0.14):
                box("Brace", "timber_deep", (x, y, 0.15), (0.092, 0.087, 0.19))
            curl = [
                (0.27, 0.04),
                (0.334, 0.054),
                (0.38, 0.09),
                (0.4, 0.15),
                (0.39, 0.2),
                (0.35, 0.235),
                (0.28, 0.246),
            ]
            stem(m, "Curl", "holiday_red", [(x, y, z) for x, z in curl], [0.04] * len(curl), 10)
            for x in (-0.26, 0.14):
                bead("Bolt", "iron", (x, y * 1.21, 0.171), 0.022)
        for y in (-0.19, 0, 0.19):
            box("Slat", "timber_dark", (-0.05, y, 0.245), (0.712, 0.174, 0.083))
        box("Blanket", "textile_rust", (-0.208, 0, 0.331), (0.298, 0.568, 0.107), 0.05)
        box("Fold", "textile_rust", (-0.208, -0.278, 0.273), (0.298, 0.074, 0.174), 0.033)
        for x in (-0.27, -0.16):
            box("Stripe", "cream", (x, -0.313, 0.269), (0.037, 0.012, 0.124), 0.005)
            box("Stripe", "cream", (x, 0, 0.381), (0.037, 0.51, 0.017), 0.008)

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
        box("Keep", "snow", (0, 0.099, 0.197), (0.675, 0.294, 0.394), 0.032)
        box("Lintel", "snow", (0, -0.116, 0.328), (0.514, 0.198, 0.132), 0.028)
        for sign in sides:
            box(
                "Pier",
                "snow",
                (0.157 * sign, -0.123, 0.145),
                (0.131, 0.181, 0.29),
                0.014,
            )
        surround = (
            [(-0.112, -0.211, 0.022)]
            + [
                (0.112 * cos(j * pi / 10), -0.211, 0.175 + 0.112 * sin(j * pi / 10))
                for j in range(10, -1, -1)
            ]
            + [(0.112, -0.211, 0.022)]
        )
        stem(m, "Surround", "snow", surround, [0.034] * len(surround))
        for x in (-0.176, 0, 0.176):
            box("Battlement", "snow", (x, 0.14, 0.419), (0.122, 0.142, 0.106))
        box("Door", "iron", (0, -0.072, 0.089), (0.198, 0.056, 0.178), 0.006)
        ball("Arch", "iron", (0, -0.078, 0.175), (0.102, 0.022, 0.104))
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
            box("Foot", "timber_deep", (x, 0, 0.05), (0.12, 0.52, 0.10))
            box("Post", "timber_dark", (x, 0.12, 0.4), (0.11, 0.12, 0.72))
            x = s * 0.121
            tilt = (-0.19, 0, 0)
            box("Ski", "enamel_blue", (x, -0.11, 0.565), (0.176, 0.079, 1.13), 0.036, tilt)
            box(
                "Tip",
                "enamel_blue",
                (x, -0.043, 1.163),
                (0.176, 0.087, 0.191),
                0.042,
                (0.41, 0, 0),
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
        box("Crosspiece", "timber_light", (0, -0.001, 0.669), (0.786, 0.113, 0.145))

    elif i == 5:
        for x, y, z in [
            (-0.29, -0.14, 0.14),
            (-0.012, -0.14, 0.14),
            (-0.157, 0.103, 0.14),
            (-0.152, -0.064, 0.371),
        ]:
            bead("Snowball", "snow", (x, y, z), 0.14)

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
        rod("Inside", "holiday_red", (0.263, 0.16, 0.133), (0.263, 0.17, 0.133), 0.097)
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
        rod("Pot", "terracotta", (0, 0, 0), (0, 0, 0.294), 0.185, 0.262)
        ring("Lip", "terracotta", (0, 0, 0.287), 0.237, 0.049)
        ring("Band", "cream", (0, 0, 0.181), 0.226, 0.018)
        ball("Crown", "evergreen", (0, 0, 0.419), (0.281, 0.281, 0.18))
        for j in range(7):
            a = 2 * pi * j / 7
            c, s = cos(a), sin(a)
            frond(
                m,
                "evergreen" if j % 2 else "canopy_light",
                (0.092 * c, 0.092 * s, 0.393),
                a,
                0.184 if j % 2 else 0.094,
                0.335,
                0.125,
                [
                    (0, 0.25),
                    (0.35, 1),
                    (0.48, 0.69),
                    (0.64, 0.94),
                    (0.74, 0.52),
                    (1, 0.05),
                ],
            )
            if j % 2 == 0:
                for d, z in [(-0.06, 0.55), (0.06, 0.55), (0, 0.632)]:
                    bead(
                        "Berry",
                        "apple_red",
                        (0.179 * c - d * s, 0.179 * s + d * c, z),
                        0.068,
                    )

    elif i == 7:
        ball("Bank", "snow", (0, 0, 0.069), (0.413, 0.341, 0.069))
        ball("Thaw", "bed_soil", (0, -0.023, 0.11), (0.293, 0.216, 0.047))
        for x, y, h in [
            (-0.178, -0.03, 0.38),
            (0.143, 0.01, 0.424),
            (-0.018, 0.117, 0.544),
        ]:
            stem(
                m,
                "Stem",
                "evergreen",
                [
                    (x, y, 0.117),
                    (x, y, h - 0.051),
                    (x, y - 0.012, h - 0.009),
                    (x, y - 0.046, h + 0.009),
                    (x, y - 0.082, h),
                    (x, y - 0.094, h - 0.022),
                ],
                [0.019] * 6,
            )
            ball(
                "Petal",
                "cream",
                (x, y - 0.131, h - 0.092),
                (0.033, 0.036, 0.076),
                (0.19, 0, 0),
            )
            for s in sides:
                ball(
                    "Leaf",
                    "evergreen",
                    (x + s * 0.049, y, 0.222),
                    (0.033, 0.05, 0.122),
                    rot=(0.11, s * 0.486, 0),
                )
                ball(
                    "Bell",
                    "cream",
                    (x + s * 0.032, y - 0.094, h - 0.087),
                    (0.048, 0.054, 0.09),
                    rot=(0, -0.27 * s, 0),
                )
            bead("Cap", "crop_leaf", (x, y - 0.094, h - 0.019), 0.032)

    elif i == 8:
        box("Frame", "timber_dark", (0, 0, 0.123), (0.828, 0.65, 0.246), 0.04)
        box("Soil", "bed_soil", (0, 0, 0.245), (0.726, 0.536, 0.038))
        box("Back", "timber_dark", (0, 0.284, 0.333), (0.823, 0.08, 0.257))
        for x in (-0.217, 0, 0.217):
            for y in (-0.114, 0.097):
                for s in sides:
                    ball(
                        "Leaf",
                        "crop_leaf",
                        (x + 0.046 * s, y, 0.308),
                        (0.045, 0.047, 0.092),
                        rot=(0, s * 0.884, 0),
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
        box("Glazing", "ice_blue", (0, 0, 0.561), (0.709, 0.556, 0.017), 0.006, tilt)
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
        ball("Root", "snow", (0, 0, 0.06), (0.28, 0.214, 0.06))
        for j in range(5):
            a = 2 * pi * j / 5
            c, s = cos(a), sin(a)
            h = (0.617, 0.706, 0.538, 0.488, 0.56)[j]
            fork = (0.217 * c, 0.217 * s, h - 0.133)
            stem(
                m,
                "Stem",
                "trunk",
                [
                    (0.04 * c, 0.04 * s, 0.025),
                    (0.074 * c, 0.074 * s, h * 0.38),
                    (0.132 * c, 0.132 * s, h * 0.65),
                    fork,
                ],
                [0.041, 0.036, 0.027, 0.023],
            )
            for sign in sides:
                x, y = 0.323 * c - 0.087 * s * sign, 0.323 * s + 0.087 * c * sign
                z = h + 0.056 * sign
                stem(
                    m,
                    "Twig",
                    "trunk",
                    [
                        fork,
                        (x * 0.8, y * 0.8, z - 0.033),
                        (x, y, z),
                        (x * 1.2, y * 1.2, z - 0.021),
                    ],
                    [0.025, 0.022, 0.014, 0.006],
                )
                bead(
                    "Berry",
                    "carrot_orange",
                    (x * 0.813, y * 0.813, z - 0.036),
                    0.048,
                    detail=False,
                )
                bead("Berry", "carrot_orange", (x, y, z), 0.058)
                bead("Berry", "carrot_orange", (x * 0.825, y * 0.825, z + 0.047), 0.044)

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
        box("Floor", "enamel_blue", (-0.03, 0, 0.03), (0.9, 0.56, 0.06))
        for s in sides:
            box(
                "Side",
                "enamel_blue",
                (-0.03, s * 0.306, 0.18),
                (1, 0.067, 0.312),
                0.022,
                (-s * 0.24, 0, 0),
            )
            box("Lip", "enamel_blue", (-0.03, s * 0.356, 0.315), (1.08, 0.065, 0.065), 0.016)
            box(
                "End", "enamel_blue", (-0.03 + s * 0.45, 0, 0.18), (0.062, 0.629, 0.303), 0.021
            )
        for j in range(5):
            y = 0.104 * (j - 2)
            stem(
                m,
                "Cutting",
                "trunk",
                [(-0.068, y * 0.64, 0.049), (-0.116, y * 0.64, 0.236 + j % 2 * 0.063)],
                [0.043, 0.021],
                6,
            )
            frond(
                m,
                "evergreen" if j % 2 == 0 else "crop_leaf",
                (-0.23, y * 0.49, 0.151 + j % 2 * 0.063),
                y * 1.135,
                0.361,
                0.949 if j % 2 == 0 else 0.858,
                0.168,
                [
                    (0, 0.18),
                    (0.21, 1),
                    (0.27, 0.44),
                    (0.49, 0.94),
                    (0.55, 0.38),
                    (0.74, 0.71),
                    (0.8, 0.3),
                    (1, 0.04),
                ],
            )
        for j in range(2):
            stem(
                m,
                "Cone",
                "trunk",
                [
                    (-0.27, -0.212 + j * 0.171, 0.055),
                    (-0.27, -0.212 + j * 0.171, 0.231),
                ],
                [0.035, 0.059],
                6,
            )
            for k in range(3):
                ball(
                    "Cone",
                    "trunk",
                    (-0.27 + 0.021 * k, -0.212 + j * 0.171, 0.222 + 0.087 * k),
                    (0.092 - 0.009 * k, 0.093 - 0.007 * k, 0.081),
                    rot=(0, 0.41, 0),
                    detail=False,
                )
        rod("Spool", "timber_dark", (-0.236, 0.161, 0.049), (-0.236, 0.161, 0.367), 0.089)
        for z in (0.301, 0.364):
            ring("Twine", "hay", (-0.236, 0.161, z), 0.106, 0.037)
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
        rod("Base", "ice_blue", (0, 0, 0), (0, 0, 0.107), 0.286, 0.261)
        # Leave a viewing arch on the garden-facing side of the ice.
        sections = []
        for j in range(21):
            a = -0.075 + j * 0.236
            h = 0.485 + 0.018 * sin(3 * a)
            sections.append(
                [
                    (r * cos(a), r * sin(a), z)
                    for r, z in (
                        (0.28, 0.067),
                        (0.268, h - 0.042),
                        (0.251, h),
                        (0.195, h),
                        (0.177, h - 0.034),
                        (0.182, 0.067),
                    )
                ]
            )
        loft(m, "Ice", "ice_blue", sections)
        for a in (-0.075, -0.521 * pi):
            ball(
                "Frost",
                "rime",
                (0.22 * cos(a), 0.22 * sin(a), 0.267),
                (0.052, 0.05, 0.214),
            )
        ring("Lip", "rime_light", (0, 0, 0.473), 0.228, 0.032)
        rod("Wax", "cream", (0, 0, 0.091), (0, 0, 0.272), 0.112)
        ball(
            "Glow",
            "lamp_warm",
            (0, 0, 0.355),
            (0.078, 0.078, 0.123),
            rot=(0, 0.193, 0),
        )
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
        for j, y in enumerate((-1 / 3, 0, 1 / 3)):
            x = 0.079 if j == 1 else -0.049
            phase = 1.53 * j

            def slab(z, r, x=x, y=y, phase=phase):
                points = []
                for k in range(18):
                    a = k * tau / 18
                    swell = r * (1 + 0.075 * sin(3 * a + phase))
                    points.append(
                        (x + 0.305 * swell * cos(a), y + 0.102 * swell * sin(a), z)
                    )
                return points

            loft(
                m,
                "Rim",
                "rime_light",
                [slab(0, 0.92), slab(0.021, 1), slab(0.053, 1), slab(0.071, 0.928)],
            )
            loft(
                m,
                "Ice",
                "ice_blue",
                [slab(0.065, 0.835), slab(0.077, 0.82), slab(0.086, 0.755)],
            )
            ball(
                "Glint",
                "rime",
                (x - 0.087, y + 0.013, 0.086),
                (0.074, 0.014, 0.006),
                (0, 0, 0.42),
            )

    elif i == 13:
        rod("Stump", "trunk", (0, 0.072, 0), (0, 0.072, 0.437), 0.274, 0.218)
        rod("Cut", "end_grain", (0, 0.072, 0.427), (0, 0.072, 0.458), 0.206)
        for s in sides:
            x, z = 0.149 * s, 0.247 + s * 0.036
            box("Boot", "cream", (x, -0.208, z), (0.192, 0.317, 0.149), 0.067)
            box("Ankle", "cream", (x, -0.157, z + 0.111), (0.177, 0.166, 0.204), 0.041)
            box("Blade", "steel", (x, -0.234, z - 0.146), (0.046, 0.312, 0.05))
            for d in sides:
                box(
                    "Heel",
                    "iron",
                    (x, -0.228 + d * 0.086, z - 0.101),
                    (0.057, 0.045, 0.094),
                )
                box(
                    "Lace",
                    "holiday_red",
                    (x, -0.244, z + 0.126 + d * 0.041),
                    (0.127, 0.029, 0.034),
                    0.012,
                )
            rod("Cord", "holiday_red", (x, -0.221, z + 0.19), (0, -0.077, 0.52), 0.018)
            ring("Bow", "holiday_red", (0.064 * s, -0.077, 0.54), 0.056, 0.016, upright)
            box("Cuff", "cream", (x, -0.157, z + 0.201), (0.195, 0.183, 0.059))
        rod("Hook", "timber_deep", (0, -0.077, 0.436), (0, -0.077, 0.536), 0.032)
        bead("Knot", "holiday_red", (0, -0.077, 0.52), 0.032)
        ring("Grain", "end_grain", (0, 0.072, 0.46), 0.134, 0.012)

    elif i == 14:
        ball("Body", "ice_blue", (-0.071, 0, 0.157), (0.305, 0.205, 0.157))
        for s in sides:
            ball(
                "Wing",
                "rime",
                (-0.114, 0.144 * s, 0.238),
                (0.282, 0.08, 0.125),
                rot=(0, 0.388, 0),
            )
            for k in range(3):
                ball(
                    "Feather",
                    "rime_light" if k % 2 else "rime",
                    (-0.158, 0.198 * s, 0.186 + k * 0.045),
                    (0.191, 0.041, 0.046),
                    rot=(0, 0.199 + k * 0.187, 0),
                )
        neck = [
            (0.128, 0.18),
            (0.254, 0.237),
            (0.311, 0.323),
            (0.293, 0.413),
            (0.205, 0.456),
            (0.157, 0.521),
            (0.183, 0.567),
            (0.201, 0.605),
            (0.247, 0.626),
        ]
        stem(
            m,
            "Neck",
            "ice_blue",
            [(x, 0, z) for x, z in neck],
            [0.092, 0.081, 0.072, 0.066, 0.059, 0.055, 0.055, 0.062, 0.07],
            12,
        )
        ball("Head", "ice_blue", (0.249, 0, 0.631), (0.103, 0.091, 0.085))
        rod("Beak", "holiday_gold", (0.323, 0, 0.632), (0.431, 0, 0.603), 0.043, 0.014)
        for s in sides:
            bead("Eye", "ink_violet", (0.287, 0.079 * s, 0.649), 0.021)

    elif i == 15:
        rows = []
        for j in range(21):
            t = j / 20
            angle = t * pi / 2 if curved else 0
            x, y = (
                (0.5 - 0.5 * sin(angle), 0.5 - 0.5 * cos(angle))
                if curved
                else (0.5 - t, 0)
            )
            r = 1 - 0.08 * sin(pi * 2 * t)
            h = 0.19 + 0.044 * sin(t * pi) + 0.013 * sin(t * 4 * pi)
            rows.append(
                [
                    (x + w * r * sin(angle), y + w * r * cos(angle), f * h)
                    for w, f in (
                        (-0.101, 0),
                        (-0.13, 0.23),
                        (-0.119, 0.56),
                        (-0.078, 0.87),
                        (0, 1),
                        (0.078, 0.87),
                        (0.119, 0.56),
                        (0.13, 0.23),
                        (0.101, 0),
                    )
                ]
            )
        loft(m, "Bend" if curved else "Bank", "snow", rows)

    else:
        raise ValueError(f"Unknown winter decoration {i}")
