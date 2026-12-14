"""Holiday corner and Advent market for garden art review."""

from math import cos, pi, sin, tau

from winter_decorations import loft, stem

SIDES = (-1, 1)


def circle(n, radius):
    for k in range(n):
        angle = k * tau / n
        yield radius * cos(angle), radius * sin(angle), angle


def ornament(m, name, role, x, y, z, outline, depth):
    """Press a thick medallion from its front outline, rounding the rim."""
    rows = [
        [(x + u * scale, y + offset * depth, z + v * scale) for u, v in outline]
        for offset, scale in (
            (-1, 0.83),
            (-0.78, 0.97),
            (-0.39, 1),
            (0.48, 1),
            (0.86, 0.95),
            (1, 0.81),
        )
    ]
    loft(m, name, role, rows)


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
                "Glint", "cream", s * dx + 0.26 * r, y - 0.84 * r, z + 0.4 * r, r * 0.28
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
            loft(m, "Boughs", ("evergreen", "crop_leaf", "evergreen")[j], rows)
        star = [
            (sin(k * pi / 5) * r, cos(k * pi / 5) * r)
            for k, r in enumerate([0.164, 0.078] * 5)
        ]
        ornament(m, "Star", "holiday_gold", 0, 0, 1, star, 0.046)
        dot("Heart", "holiday_gold", 0, -0.044, 1, 0.042)
    elif i == 17:
        vertical("Bowl", "cream", 0, 0, 0, 0.16, 0.22, 0.33)
        ring("Lip", "cream", (0, 0, 0.15), 0.314, 0.025)
        vertical("Wheat", "canopy", 0, 0, 0.14, 0.42, 0.27, 0.198)
        for j, (count, radius) in enumerate(((19, 0.18), (11, 0.105), (5, 0.045))):
            for k, (x, y, a) in enumerate(circle(count, radius)):
                h = 0.562 + 0.058 * j + 0.037 * sin(4 * a + j)
                stem(
                    m,
                    "Blade",
                    ("crop_leaf", "spring_green", "canopy_light")[k % 3],
                    [
                        (x * 0.85, y * 0.85, 0.352),
                        (x, y, 0.461),
                        (x * 1.23, y * 1.23, h - 0.044),
                        (x * 1.43, y * 1.43, h),
                    ],
                    [0.044, 0.051, 0.035, 0.006],
                    6,
                )
        for j, c in enumerate(("textile_rust", "cream", "textile_rust")):
            vertical(
                "Ribbon",
                c,
                0,
                0,
                0.24 + j * 0.05,
                0.29 + j * 0.05,
                0.26 - j * 0.01,
                0.25 - j * 0.01,
            )
    elif i == 18:
        ring("Wreath", "evergreen", (0, 0, 0.088), 0.285, 0.088)
        for x, y, a in circle(16, 0.29):
            ball(
                "Sprig",
                "evergreen",
                (x, y, 0.139),
                (0.076, 0.124, 0.058),
                (0.27, 0, a + 0.33),
                detail=False,
            )
        for x, y, a in circle(4, 0.299):
            dot(
                "Berry", "holiday_red", x * 0.85 - y * 0.586, y * 0.85 + x * 0.586, 0.212, 0.036
            )
        for x, y, a in circle(4, 0.25):
            vertical("Candle", "holiday_red", x, y, 0.16, 0.39, 0.083)
            vertical("Wax", "cream", x, y, 0.386, 0.396, 0.067)
            ball("Flame", "lamp_warm", (x, y, 0.445), (0.033, 0.033, 0.066), (0, 0.23, 0))
            ball(
                "Cone",
                "trunk",
                (x - y * 0.65, y + x * 0.65, 0.201),
                (0.06, 0.054, 0.083),
                (0, 0.5, a),
                detail=False,
            )
    elif i == 19:
        for s in SIDES:
            x = 0.374 * s
            box("Post", "timber_dark", (x, 0, 0.365), (0.13, 0.145, 0.73))
            box("Cap", "timber_light", (x, 0, 0.735), (0.135, 0.156, 0.072))
            x = 0.201 * s
            vertical("Bell", "holiday_gold", x, -0.172, 0.421, 0.589, 0.077, 0.035)
            vertical("Bell", "holiday_gold", x, -0.172, 0.419, 0.453, 0.089, 0.083)
            dot("Clapper", "iron", x, -0.172, 0.409, 0.032)
            dot("Bell", "holiday_gold", x, -0.172, 0.584, 0.042)
        for j in range(5):
            box("Picket", "timber_dark", ((j - 2) * 0.12, 0, 0.32), (0.113, 0.073, 0.55))
        for z in (0.17, 0.515):
            box("Rail", "timber_dark", (0, -0.055, z), (0.603, 0.06, 0.085))
        for j in range(-5, 6):
            ball(
                "Garland",
                "evergreen" if j % 2 else "crop_leaf",
                (j * 0.056, -0.102, 0.575 + j * j * 0.004),
                (0.072, 0.065, 0.072),
                (0, -0.14 * j, 0),
            )
        for j in range(-1, 2):
            dot("Berry", "holiday_red", j * 0.18, -0.171, 0.569 + 0.045 * j * j, 0.042)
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
        ball("Tail", "timber_light", (0, 0.316, 0.506), (0.063, 0.053, 0.092), (-0.626, 0, 0))
        rod("Body", "trunk", (0, -0.159, 0.376), (0, 0.317, 0.376), 0.164)
        rod("Neck", "trunk", (0, -0.097, 0.37), (0, -0.173, 0.68), 0.086)
        rod("Head", "trunk", (0, -0.36, 0.683), (0, -0.047, 0.683), 0.165)
        rod("Muzzle", "end_grain", (0, -0.372, 0.683), (0, -0.35, 0.683), 0.145)
        dot("Nose", "holiday_red", 0, -0.392, 0.654, 0.048)
        dot("Knot", "holiday_red", 0, -0.30, 0.48, 0.055)
        eyes(0.075, -0.372, 0.732, 0.028)
        antlers(m, -0.126, 0.767)
    elif i == 21:
        box("Counter", "timber_dark", (0, 0, 0.21), (0.79, 0.49, 0.42), 0.038)
        box("Ledge", "timber_light", (0, -0.043, 0.455), (0.874, 0.648, 0.081))
        box("Skirting", "timber_deep", (0, 0, 0.052), (0.814, 0.516, 0.094))
        for s in SIDES:
            box(
                "Trim", "timber_dark", (s * 0.348, -0.241, 0.247), (0.068, 0.056, 0.346)
            )
            box("Pillar", "timber_dark", (s * 0.342, 0.148, 0.754), (0.093, 0.1, 0.56))
        for j in range(-3, 4):
            c = "cream" if j % 2 else "textile_rust"
            box(
                "Stripe",
                c,
                (j * 0.124, 0.165, 1.022),
                (0.126, 0.474, 0.081),
                0.017,
                (0.239, 0, 0),
            )
            ball("Valance", c, (j * 0.124, -0.057, 0.918), (0.063, 0.043, 0.095))
        for x in (-0.242, 0, 0.242):
            vertical("Paper", "cream", x, -0.241, 0.49, 0.686, 0.043, 0.104)
            for dx, dy, _ in circle(3, 0.058):
                dot("Fritter", "nut_caramel", x + dx, -0.241 + dy, 0.693, 0.055)
            dot("Fritter", "nut_caramel", x, -0.241, 0.751, 0.049)
    elif i == 22:
        for s in SIDES:
            box("Foot", "timber_deep", (0.316 * s, 0, 0.05), (0.132, 0.432, 0.1))
            box("Post", "timber_dark", (0.316 * s, 0, 0.465), (0.079, 0.081, 0.838))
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
        for z in (0.445, 0.865):
            box("Beam", "timber_dark", (0, 0, z), (0.837, 0.097, 0.083))
            for x in (-0.178, 0.178):
                vertical("Loop", "holiday_gold", x, -0.066, z - 0.126, z, 0.017)
                ornament(m, "Heart", "holiday_red", x, -0.082, z - 0.216, heart, 0.044)
                ornament(
                    m,
                    "Icing",
                    "cream",
                    x,
                    -0.125,
                    z - 0.216,
                    [(u * 0.67, v * 0.63) for u, v in heart],
                    0.012,
                )
                dot("Sugar", "holiday_gold", x, -0.14, z - 0.216, 0.034)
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
            ring("Rim", "cream", (x, -0.083, 0.681), 0.077, 0.012)
            vertical("Cocoa", "conker", x, -0.083, 0.68, 0.685, 0.066)
            ring(
                "Handle",
                "holiday_red",
                (x + s * 0.09, -0.083, 0.606),
                0.046,
                0.016,
                (pi / 2, 0, 0),
            )
        vertical("Plate", "cream", 0, -0.238, 0.51, 0.539, 0.124)
        for j in SIDES:
            vertical(
                "Biscuit",
                "nut_caramel",
                0.056 * j,
                -0.238,
                0.539,
                0.592 + 0.015 * j,
                0.061,
            )
            for x, y, a in circle(3, 0.028):
                dot(
                    "Chip",
                    "conker",
                    0.056 * j + x,
                    -0.238 + y,
                    0.592 + 0.015 * j,
                    0.013,
                )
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
            stem(
                m,
                "Rib",
                "hay",
                [(x, y, 0.013), (x * 1.37, y * 1.37, 0.253)],
                [0.026, 0.028],
                6,
            )
        for x, y, a in circle(7, 0.216):
            ball("Mandarin", "carrot_orange", (x, y, 0.282), (0.108, 0.108, 0.103))
        for x, y, a in circle(3, 0.103):
            dot("Mandarin", "carrot_orange", x, y, 0.408, 0.107)
            ball(
                "Leaf",
                "evergreen",
                (x * 1.45, y * 1.45, 0.493),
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
        box("Snow", "snow", (0, 0, 1.023), (0.653, 0.493, 0.125), 0.06)
        box("Slot", "iron", (0, -0.158, 0.835), (0.462, 0.108, 0.099))
        box("Lip", "holiday_gold", (0, -0.239, 0.893), (0.472, 0.064, 0.035), 0.016)
        for s in SIDES:
            box("Frame", "holiday_red", (0.258 * s, -0.167, 0.837), (0.066, 0.099, 0.149))
            box("Hinge", "holiday_gold", (0.214 * s, -0.224, 0.563), (0.069, 0.038, 0.113))
        box("Trim", "holiday_red", (0, 0, 0.512), (0.617, 0.463, 0.07))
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
            rod("Fold", "cream", (s * 0.143, -0.235, 0.848), (0, -0.339, 0.79), 0.011)
        dot("Seal", "holiday_red", 0, -0.339, 0.796, 0.034)
    else:
        raise ValueError(i)
