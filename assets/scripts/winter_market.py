"""Holiday corner and Advent market for garden art review."""

from itertools import pairwise
from math import cos, pi, sin, tau

import bmesh
from mathutils import Vector

SIDES = (-1, 1)


def circle(n, radius, turn=0):
    for k in range(n):
        angle = k * tau / n + turn
        yield radius * cos(angle), radius * sin(angle), angle


def loft(m, name, role, sections, center=(0, 0, 0), rot=(0, 0, 0), closed=False):
    """Skin cross-sections into one closed solid.

    A section of a single point closes its end to a tip. `closed` joins the
    last section to the first instead of capping the ends.
    """
    rows = [[m.bm.verts.new(p) for p in section] for section in sections]
    faces = []
    if not closed:
        faces += [m.bm.faces.new(row) for row in (rows[0], rows[-1]) if len(row) > 2]
    for a, b in pairwise(rows + rows[:1] if closed else rows):
        for j in range(max(len(a), len(b))):
            if len(a) == 1:
                face = (a[0], b[j - 1], b[j])
            elif len(b) == 1:
                face = (a[j - 1], a[j], b[0])
            else:
                face = (a[j - 1], a[j], b[j], b[j - 1])
            faces.append(m.bm.faces.new(face))
    bmesh.ops.recalc_face_normals(m.bm, faces=faces)
    m.part(name, role, faces, center, rot)


def lathe(m, name, role, profile, center=(0, 0, 0), rot=(0, 0, 0), sides=16):
    """Turn a (radius, height) profile about z; a zero radius closes to a point."""
    loft(
        m,
        name,
        role,
        [
            [(r * cos(tau * k / sides), r * sin(tau * k / sides), z) for k in range(sides)]
            if r > 0
            else [(0, 0, z)]
            for r, z in profile
        ],
        center,
        rot,
    )


def torus(m, name, role, center, radius, tube, steps, sides, rot=(0, 0, 0)):
    loft(
        m,
        name,
        role,
        [
            [
                (
                    (radius + tube * cos(tau * j / sides)) * cos(tau * i / steps),
                    (radius + tube * cos(tau * j / sides)) * sin(tau * i / steps),
                    tube * sin(tau * j / sides),
                )
                for j in range(sides)
            ]
            for i in range(steps)
        ],
        center,
        rot,
        closed=True,
    )


def tube(m, name, role, points, radii, sides=6, closed=False):
    """Sweep a round section along a path, or around a closed outline."""
    path = [Vector(p) for p in points]
    axis = Vector((0, 1, 0))
    sections = []
    for j, (point, radius) in enumerate(zip(path, radii)):
        if closed:
            tangent = path[(j + 1) % len(path)] - path[j - 1]
        else:
            tangent = path[min(len(path) - 1, j + 1)] - path[max(j - 1, 0)]
        tangent.normalize()
        if abs(axis.dot(tangent)) > 0.98:
            axis = Vector((1, 0, 0))
        side = tangent.cross(axis).normalized()
        axis = side.cross(tangent)
        sections.append(
            [
                point + radius * (axis * cos(k * tau / sides) + side * sin(k * tau / sides))
                for k in range(sides)
            ]
        )
    loft(m, name, role, sections, closed=closed)


def leaf(m, name, role, base, tip, normal, width, thick=0.03, arch=0.012):
    """A pointed leaf lying on a surface, its keel raised along `normal`."""
    a, b = Vector(base), Vector(tip)
    along = b - a
    side = along.cross(Vector(normal)).normalized()
    up = side.cross(along).normalized()
    sections = [[a]]
    for t, w in ((0.28, 0.82), (0.62, 1)):
        p = a + along * t + up * arch * sin(pi * t)
        sections.append(
            [
                p + side * w * width / 2,
                p + up * thick * 0.6,
                p - side * w * width / 2,
                p - up * thick * 0.4,
            ]
        )
    sections.append([b])
    loft(m, name, role, sections)


def blade(m, name, role, points, widths, side):
    """A grass blade: a folded strip along `points`, closing to its tip."""
    path = [Vector(p) for p in points]
    side = Vector(side).normalized()
    sections = []
    for j, width in enumerate(widths):
        tangent = (path[j + 1] - path[max(j - 1, 0)]).normalized()
        fold = tangent.cross(side).normalized() * width * 0.4
        sections.append(
            [
                path[j] + side * width / 2,
                path[j] + fold,
                path[j] - side * width / 2,
                path[j] - fold,
            ]
        )
    sections.append([path[-1]])
    loft(m, name, role, sections)


def ornament(m, name, role, x, y, z, outline, depth, rot=(0, 0, 0)):
    """Press a thick medallion from its front outline, rounding the rim."""
    rows = [
        [(u * scale, offset * depth, v * scale) for u, v in outline]
        for offset, scale in (
            (-1, 0.83),
            (-0.78, 0.97),
            (-0.39, 1),
            (0.48, 1),
            (0.86, 0.95),
            (1, 0.81),
        )
    ]
    loft(m, name, role, rows, (x, y, z), rot)


def antlers(m, y, z):
    for s in SIDES:
        root = (s * 0.12, y, z)
        fork = (s * 0.23, y, z + 0.12)
        m.rod("Antler", "timber_deep", root, fork, 0.036)
        for dx, dz in ((-0.035, 0.14), (0.105, 0.08)):
            m.rod(
                "Prong",
                "timber_deep",
                fork,
                (s * (0.23 + dx), y, z + 0.12 + dz),
                0.031,
                0.019,
            )


def build(i, m):
    box, ball, rod, ring = m.box, m.ball, m.rod, m.ring

    def dot(name, color, x, y, z, r):
        ball(name, color, (x, y, z), (r, r, r))

    def vertical(name, color, x, y, z0, z1, radius, tip=None):
        rod(name, color, (x, y, z0), (x, y, z1), radius, tip)

    def eyes(dx, y, z, r):
        for s in SIDES:
            dot("Eye", "ink_violet", s * dx, y, z, r)
            dot(
                "Glint",
                "cream",
                s * dx + 0.26 * r,
                y - 0.84 * r,
                z + 0.4 * r,
                max(r * 0.28, 0.011),
            )

    if i == 16:
        vertical("Pot", "enamel_blue", 0, 0, 0, 0.2, 0.13, 0.17)
        ring("Lip", "enamel_blue", (0, 0, 0.185), 0.16, 0.026)
        vertical("Stem", "trunk", 0, 0, 0.19, 0.33, 0.06)
        for j in range(3):
            z = 0.29 + j * 0.175
            r = 0.325 - j * 0.065
            # Rounded, staggered tips along each skirt of the fir.
            rows = []
            for h, width, wave in (
                (0, 0.84, 1),
                (0.02, 1, 1),
                (0.059, 0.96, 0.8),
                (0.173, 0.59, 0.22),
                (0.292, 0.138, 0),
            ):
                points = []
                for k in range(32):
                    a = tau * k / 32 + j * 0.22
                    scallop = 0.5 - 0.5 * cos(a * 8 - j * 1.76)
                    radius = r * width * (1 - 0.131 * wave * scallop)
                    points.append(
                        (
                            cos(a) * radius,
                            sin(a) * radius,
                            z + h + 0.047 * wave * scallop,
                        )
                    )
                rows.append(points)
            loft(m, "Boughs", "evergreen", rows)
            # A bauble hangs under some of the eight bough tips of each skirt.
            for k, n in enumerate(((0, 2, 4, 6), (1, 3, 6), (0, 4))[j]):
                a = (tau * n + j * 1.76) / 8
                ball(
                    "Bauble",
                    "holiday_gold" if (k + j) % 2 else "holiday_red",
                    (cos(a) * r * 0.97, sin(a) * r * 0.97, z - 0.012),
                    0.04,
                    detail=False,
                )
        star = [
            (sin(k * pi / 5) * r, cos(k * pi / 5) * r)
            for k, r in enumerate([0.164, 0.078] * 5)
        ]
        # Leaning back, the star also shows its face from above.
        ornament(m, "Star", "holiday_gold", 0, 0.01, 1, star, 0.046, (-0.42, 0, 0))
    elif i == 17:
        # Christmas wheat: a tuft of young blades sown in a low dish, bound
        # with a tricolour ribbon around an apple.
        lathe(
            m,
            "Bowl",
            "cream",
            [
                (0.115, 0),
                (0.135, 0.006),
                (0.172, 0.05),
                (0.198, 0.095),
                (0.208, 0.126),
                (0.206, 0.14),
                (0.196, 0.148),
                (0.185, 0.143),
                (0.178, 0.13),
            ],
            sides=24,
        )
        # The bound sheaf, under blades that fan out above the ribbon.
        lathe(
            m,
            "Tuft",
            "canopy",
            [
                (0.176, 0.125),
                (0.182, 0.2),
                (0.176, 0.25),
                (0.155, 0.31),
                (0.12, 0.355),
                (0.06, 0.39),
                (0, 0.4),
            ],
        )
        for j, (count, path) in enumerate(
            (
                (20, ((0.17, 0.2), (0.187, 0.26), (0.2, 0.36), (0.228, 0.44))),
                (18, ((0.135, 0.26), (0.143, 0.345), (0.16, 0.44), (0.186, 0.505))),
                (14, ((0.1, 0.3), (0.104, 0.385), (0.112, 0.475), (0.126, 0.548))),
            )
        ):
            for k, (x, y, a) in enumerate(circle(count, 1, j * 0.21)):
                rise = 0.024 * sin(3 * a + j * 2)
                curl = 0.022 * sin(5 * a + j)
                across = (-y, x, 0)
                blade(
                    m,
                    "Blade",
                    ("crop_leaf", "crop_leaf_light", "crop_leaf")[(k + j) % 3],
                    [
                        (
                            x * r - y * curl * t * t,
                            y * r + x * curl * t * t,
                            z + rise * t,
                        )
                        for t, (r, z) in zip((0, 0.33, 0.67, 1), path)
                    ],
                    [0.034, 0.036, 0.03],
                    across,
                )
        for n, role in enumerate(("enamel_blue", "cream", "holiday_red")):
            z = 0.15 + n * 0.022
            lathe(
                m,
                "Ribbon",
                role,
                [(0.184, z), (0.19, z + 0.002), (0.19, z + 0.02), (0.184, z + 0.022)],
                sides=24,
            )
        for s in SIDES:
            ball(
                "Bow",
                "holiday_red",
                (s * 0.044, -0.2, 0.186),
                (0.042, 0.02, 0.028),
                (0, -s * 0.3, 0),
                detail=False,
            )
            ball(
                "Bow",
                "holiday_red",
                (s * 0.03, -0.213, 0.142),
                (0.019, 0.015, 0.042),
                (0, s * 0.32, 0),
                detail=False,
            )
        ball("Bow", "holiday_red", (0, -0.209, 0.184), (0.021, 0.018, 0.023))
        ball("Apple", "apple_red", (0, 0, 0.468), (0.078, 0.078, 0.07))
        rod("Stalk", "trunk", (0, 0, 0.52), (0.012, 0, 0.568), 0.015)
        leaf(
            m,
            "Leaf",
            "crop_leaf_light",
            (0.008, 0, 0.545),
            (0.08, 0.024, 0.566),
            (0, 0, 1),
            0.05,
        )
    elif i == 18:
        radius, thick, height = 0.285, 0.09, 0.09

        def on_ring(a, b, t):
            """A point `t` from the tube's centre line, at tube angle `b`."""
            r = radius + t * cos(b)
            return Vector((r * cos(a), r * sin(a), height + t * sin(b)))

        torus(m, "Wreath", "evergreen", (0, 0, height), radius, thick, 32, 10)
        # Sprigs lie along the ring in one direction, like bound fir twigs.
        for k in range(24):
            a = k * tau / 24
            sprigs = [(0.9, -0.1, 0.3)]
            if k % 2 == 0:
                sprigs.append((2.25, 3.25, 0.42))
            if k % 6 in (1, 3):
                sprigs.append((pi / 2 + 0.2, pi / 2 - 0.2, 0.3))
            for n, (b0, b1, turn) in enumerate(sprigs):
                middle = (b0 + b1) / 2
                leaf(
                    m,
                    "Sprig",
                    "crop_leaf" if (k + n) % 3 == 0 else "evergreen",
                    on_ring(a, b0, 0.078),
                    on_ring(a + turn, b1, 0.106),
                    (
                        cos(middle) * cos(a + turn / 2),
                        cos(middle) * sin(a + turn / 2),
                        sin(middle),
                    ),
                    0.066,
                )
        for x, y, a in circle(4, 0.25):
            lathe(
                m,
                "Candle",
                "holiday_red",
                [(0.07, 0.12), (0.08, 0.135), (0.08, 0.362), (0.074, 0.38)],
                (x, y, 0),
            )
            lathe(
                m,
                "Wax",
                "cream",
                [(0.074, 0.38), (0.064, 0.391), (0.036, 0.398), (0, 0.4)],
                (x, y, 0),
            )
            ball("Flame", "lamp_warm", (x, y, 0.445), (0.033, 0.033, 0.066), (0, 0.23, 0))
            # A pine cone and a pair of berries rest between the candles.
            lathe(
                m,
                "Cone",
                "trunk",
                [
                    (0, -0.078),
                    (0.046, -0.066),
                    (0.057, -0.04),
                    (0.044, -0.03),
                    (0.052, -0.004),
                    (0.039, 0.006),
                    (0.044, 0.03),
                    (0.03, 0.04),
                    (0.031, 0.058),
                    (0, 0.084),
                ],
                on_ring(a + tau / 12, pi / 2, 0.118),
                (0, 1.3, a + tau / 12 + 2.2),
                sides=10,
            )
            for s in SIDES:
                ball(
                    "Berry",
                    "holiday_red",
                    on_ring(a + tau / 6 + s * 0.065, pi / 2 - s * 0.32, 0.116),
                    0.036,
                    detail=False,
                )
    elif i == 19:
        # Posts as round-shouldered as the fence's, in the same timber.
        for s in SIDES:
            box("Post", "timber_dark", (0.372 * s, 0, 0.33), (0.14, 0.15, 0.66), 0.05)
        for j in range(4):
            box(
                "Picket",
                "timber_light",
                ((j - 1.5) * 0.145, 0, 0.335),
                (0.11, 0.09, 0.53),
                0.035,
            )
        for z in (0.2, 0.48):
            box("Rail", "timber_dark", (0, -0.035, z), (0.56, 0.08, 0.11), 0.03)
        # The wreath hangs clear of the hinge post when the leaf swings open.
        y, z = -0.118, 0.365
        torus(m, "Wreath", "evergreen", (0, y, z), 0.13, 0.046, 20, 8, (pi / 2, 0, 0))
        for k in range(12):
            a = k * tau / 12 + 0.2
            for inner in (False, True)[: 1 + k % 2]:
                r0, r1, turn = (0.118, 0.082, 0.62) if inner else (0.142, 0.19, 0.5)
                leaf(
                    m,
                    "Sprig",
                    "crop_leaf" if k % 3 == 0 and not inner else "evergreen",
                    (r0 * cos(a), y - 0.03, z + r0 * sin(a)),
                    (r1 * cos(a + turn), y - 0.034, z + r1 * sin(a + turn)),
                    (0, -1, 0),
                    0.062,
                )
        for a in (0.62, 1.78, 2.72):
            dot("Berry", "holiday_red", 0.13 * cos(a), y - 0.05, z + 0.13 * sin(a), 0.03)
        y, z = y - 0.05, z - 0.13
        for s in SIDES:
            ball(
                "Bow",
                "holiday_red",
                (s * 0.045, y, z + 0.006),
                (0.042, 0.022, 0.03),
                (0, -s * 0.3, 0),
                detail=False,
            )
            lathe(
                m,
                "Bell",
                "holiday_gold",
                [
                    (0, 0),
                    (0.016, -0.004),
                    (0.027, -0.018),
                    (0.031, -0.04),
                    (0.036, -0.056),
                    (0.047, -0.068),
                    (0.047, -0.075),
                ],
                (s * 0.04, y, z - 0.018),
                (0, -s * 0.35, 0),
                sides=12,
            )
            dot(
                "Clapper",
                "iron",
                s * (0.04 + 0.078 * sin(0.35)),
                y,
                z - 0.018 - 0.078 * cos(0.35),
                0.017,
            )
        ball("Bow", "holiday_red", (0, y - 0.01, z), (0.022, 0.02, 0.024))
    elif i == 20:
        for s in SIDES:
            for t in SIDES:
                rod(
                    "Leg",
                    "trunk",
                    (s * 0.151, 0.05 + t * 0.219, 0.011),
                    (s * 0.103, 0.05 + t * 0.15, 0.35),
                    0.048,
                )
            ball(
                "Bow",
                "textile_rust",
                (s * 0.073, -0.254, 0.48),
                (0.09, 0.052, 0.082),
                (0, s * 0.28, 0),
            )
            ball(
                "Ear",
                "timber_light",
                (0.156 * s, -0.199, 0.771),
                (0.086, 0.048, 0.045),
                (0, -s * 0.55, 0),
            )
            box(
                "Ribbon",
                "textile_rust",
                (0.056 * s, -0.241, 0.409),
                (0.062, 0.043, 0.149),
                0.016,
                (0, -0.4 * s, 0),
            )
        rod("Cut", "end_grain", (0, 0.302, 0.376), (0, 0.327, 0.376), 0.149)
        rod("Cut", "end_grain", (0, -0.161, 0.376), (0, -0.146, 0.376), 0.149)
        rod("Cut", "end_grain", (0, -0.05, 0.683), (0, -0.033, 0.683), 0.149)
        ball("Tail", "timber_light", (0, 0.316, 0.506), (0.063, 0.053, 0.092), (-0.626, 0, 0))
        rod("Body", "trunk", (0, -0.159, 0.376), (0, 0.317, 0.376), 0.164)
        rod("Neck", "trunk", (0, -0.097, 0.37), (0, -0.173, 0.68), 0.086)
        rod("Head", "trunk", (0, -0.36, 0.683), (0, -0.047, 0.683), 0.165)
        rod("Muzzle", "end_grain", (0, -0.372, 0.683), (0, -0.35, 0.683), 0.145)
        dot("Nose", "holiday_red", 0, -0.392, 0.654, 0.048)
        dot("Knot", "holiday_red", 0, -0.30, 0.48, 0.055)
        eyes(0.075, -0.368, 0.732, 0.036)
        antlers(m, -0.126, 0.767)
    elif i == 21:
        box("Counter", "timber_dark", (0, 0, 0.21), (0.79, 0.49, 0.42), 0.038)
        box("Ledge", "timber_light", (0, -0.043, 0.455), (0.874, 0.648, 0.081))
        box("Skirting", "timber_deep", (0, 0, 0.052), (0.814, 0.516, 0.094))
        for s in SIDES:
            box(
                "Trim", "timber_dark", (s * 0.348, -0.241, 0.247), (0.068, 0.056, 0.346)
            )
            box("Pillar", "timber_dark", (s * 0.342, 0.148, 0.754), (0.12, 0.12, 0.56))
            # A brace carries the awning out over the goods.
            rod("Brace", "timber_dark", (s * 0.342, 0.13, 0.8), (s * 0.342, -0.13, 0.965), 0.032)
        for j in range(-3, 4):
            c = "cream" if j % 2 else "textile_rust"
            box(
                "Stripe",
                c,
                (j * 0.124, 0.02, 1.022),
                (0.126, 0.474, 0.081),
                0.017,
                (0.239, 0, 0),
            )
            ball("Valance", c, (j * 0.124, -0.205, 0.918), (0.063, 0.043, 0.095))
        for x in (-0.242, 0, 0.242):
            # A pointed paper cone stands sunk into the ledge.
            vertical("Paper", "cream", x, -0.241, 0.47, 0.666, 0.02, 0.1)
            for dx, dy, _ in circle(3, 0.058):
                dot("Fritter", "nut_caramel", x + dx, -0.241 + dy, 0.673, 0.055)
            dot("Fritter", "nut_caramel", x, -0.241, 0.731, 0.049)
            ball("Sugar", "cream", (x, -0.241, 0.762), (0.037, 0.037, 0.024), detail=False)
    elif i == 22:
        for s in SIDES:
            box("Foot", "timber_deep", (0.316 * s, 0, 0.05), (0.132, 0.432, 0.1))
            box("Post", "timber_dark", (0.316 * s, 0, 0.465), (0.12, 0.12, 0.838))
        lobe = [
            (0, 0.059),
            (0.033, 0.098),
            (0.067, 0.107),
            (0.111, 0.096),
            (0.137, 0.064),
            (0.142, 0.025),
            (0.132, -0.011),
            (0.097, -0.053),
            (0.046, -0.093),
            (0, -0.134),
        ]
        heart = lobe + [(-x, z) for x, z in lobe[-2:0:-1]]
        piping = [(u * 0.72, v * 0.72 - 0.006) for u, v in heart]
        for z in (0.445, 0.86):
            box("Beam", "timber_dark", (0, 0, z), (0.837, 0.12, 0.1))
            for x in (-0.178, 0.178):
                # A ribbon runs from the beam into the notch of each heart.
                vertical("Loop", "cream", x, 0, z - 0.04, z - 0.165, 0.017)
                ornament(m, "Heart", "holiday_red", x, 0, z - 0.216, heart, 0.044)
                # Piped icing follows the edge on both faces; the middle stays red.
                for y in (-0.046, 0.046):
                    tube(
                        m,
                        "Icing",
                        "cream",
                        [(x + u, y, z - 0.216 + v) for u, v in piping],
                        [0.016] * len(piping),
                        5,
                        closed=True,
                    )
    elif i == 23:
        vertical("Foot", "timber_deep", 0, 0, 0, 0.087, 0.265, 0.205)
        vertical("Stem", "timber_dark", 0, 0, 0.08, 0.431, 0.091)
        vertical("Table", "timber_dark", 0, 0, 0.418, 0.51, 0.43)
        vertical("Pot", "enamel_blue", 0, 0.148, 0.51, 0.776, 0.141, 0.116)
        ball("Lid", "enamel_blue", (0, 0.148, 0.776), (0.125, 0.125, 0.043))
        dot("Knob", "holiday_gold", 0, 0.148, 0.835, 0.039)
        rod("Spout", "enamel_blue", (-0.086, 0.148, 0.62), (-0.237, 0.148, 0.762), 0.06, 0.035)
        ring("Handle", "enamel_blue", (0.146, 0.148, 0.662), 0.073, 0.022, (pi / 2, 0, 0))
        for s in SIDES:
            x = 0.244 * s
            vertical("Mug", "holiday_red", x, -0.083, 0.51, 0.681, 0.083)
            ring("Rim", "cream", (x, -0.083, 0.681), 0.075, 0.016)
            vertical("Cocoa", "conker", x, -0.083, 0.68, 0.685, 0.066)
            ring(
                "Handle",
                "holiday_red",
                (x + s * 0.09, -0.083, 0.606),
                0.046,
                0.016,
                (pi / 2, 0, 0),
            )
        vertical("Plate", "cream", 0, -0.238, 0.51, 0.545, 0.124)
        for j in SIDES:
            top = 0.598 + 0.015 * j
            vertical("Biscuit", "nut_caramel", 0.056 * j, -0.238, 0.545, top, 0.061)
            for x, y, a in circle(3, 0.03, j):
                ball(
                    "Chip",
                    "conker",
                    (0.056 * j + x, -0.238 + y, top),
                    (0.02, 0.02, 0.009),
                    detail=False,
                )
        # Two seams divide the top into planks.
        for s in SIDES:
            box("Seam", "timber_deep", (s * 0.15, 0, 0.5085), (0.016, 0.7, 0.007), 0.003)
    elif i == 24:
        vertical("Basket", "hay", 0, 0, 0, 0.259, 0.25, 0.345)
        for j in range(4):
            ring(
                "Weave",
                "hay_shade",
                (0, 0, 0.044 + j * 0.071),
                0.263 + j * 0.028,
                0.026,
            )
        for x, y, a in circle(12, 0.246):
            tube(
                m,
                "Rib",
                "hay",
                [(x * 1.05, y * 1.05, 0.045), (x * 1.37, y * 1.37, 0.253)],
                [0.026, 0.028],
                6,
            )
        # Six fruit touch around the rim and three rest in their dimples.
        for x, y, a in circle(6, 0.218):
            ball("Mandarin", "carrot_orange", (x, y, 0.282), (0.107, 0.107, 0.102))
        for x, y, a in circle(3, 0.124, tau / 12):
            dot("Mandarin", "carrot_orange", x, y, 0.45, 0.105)
            ball(
                "Leaf",
                "evergreen",
                (x * 1.25, y * 1.25, 0.535),
                (0.098, 0.047, 0.029),
                (0, 0.26, a + 0.2),
            )
        for j in (-1, 0, 1):
            rod(
                "Cinnamon",
                "trunk",
                (0.042 + j * 0.068, 0.2, 0.28),
                (0.133 + j * 0.068, 0.347, 0.56),
                0.031,
            )
            dot("Roll", "timber_deep", 0.133 + j * 0.068, 0.347, 0.56, 0.018)
    elif i == 25:
        box("Foot", "timber_deep", (0, 0, 0.055), (0.385, 0.342, 0.11))
        box("Post", "timber_dark", (0, 0, 0.318), (0.135, 0.138, 0.522))
        box("Box", "holiday_red", (0, 0, 0.638), (0.588, 0.438, 0.312), 0.047)
        box("Back", "holiday_red", (0, 0.054, 0.838), (0.588, 0.33, 0.204), 0.045)
        box("Brow", "holiday_red", (0, 0, 0.937), (0.588, 0.438, 0.124), 0.033)
        # Settled snow: one soft heap, thicker in the middle.
        cap = [
            (
                (1 if cos(a) > 0 else -1) * abs(cos(a)) ** 0.36,
                (1 if sin(a) > 0 else -1) * abs(sin(a)) ** 0.36,
            )
            for a in (tau * k / 24 for k in range(24))
        ]
        loft(
            m,
            "Snow",
            "snow",
            [
                [(0.327 * w * x + lean, 0.247 * w * y - lean, z) for x, y in cap]
                for w, z, lean in (
                    (0.9, 0.972, 0),
                    (0.985, 0.984, 0),
                    (1, 1.012, 0),
                    (0.93, 1.044, 0.003),
                    (0.74, 1.07, 0.008),
                    (0.4, 1.085, 0.014),
                )
            ],
        )
        box("Slot", "iron", (0, -0.158, 0.835), (0.462, 0.108, 0.099))
        box("Lip", "holiday_gold", (0, -0.239, 0.893), (0.472, 0.064, 0.035), 0.016)
        for s in SIDES:
            box("Frame", "holiday_red", (0.258 * s, -0.167, 0.837), (0.066, 0.099, 0.149))
            box("Hinge", "holiday_gold", (0.214 * s, -0.224, 0.563), (0.069, 0.038, 0.113))
        box("Trim", "holiday_red", (0, 0, 0.512), (0.617, 0.463, 0.07))
        # The back is the postman's door, framed in gold.
        box("Door", "holiday_gold", (0, 0.216, 0.72), (0.38, 0.034, 0.32), 0.012)
        box("Panel", "holiday_red", (0, 0.224, 0.72), (0.31, 0.034, 0.25), 0.012)
        ball("Knob", "holiday_gold", (0.1, 0.243, 0.72), 0.024, detail=False)
        box("Flag", "holiday_gold", (0.305, 0.031, 0.818), (0.047, 0.046, 0.314))
        box("Flag", "holiday_gold", (0.305, -0.032, 0.931), (0.047, 0.144, 0.097))
        rod("Pivot", "iron", (0.292, 0.031, 0.684), (0.334, 0.031, 0.684), 0.055)
        box(
            "Letter",
            "cream",
            (0, -0.301, 0.782),
            (0.321, 0.204, 0.044),
            0.015,
            (0.51, 0, 0),
        )
        for s in SIDES:
            rod("Fold", "hay", (s * 0.143, -0.235, 0.848), (0, -0.339, 0.79), 0.016)
        dot("Seal", "holiday_red", 0, -0.339, 0.796, 0.034)
    else:
        raise ValueError(i)
