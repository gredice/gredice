"""Winter building pieces, one tile across and 0.4 units per storey."""

from itertools import pairwise
from math import cos, pi, sin, tau


def build(i, m):
    box, ball, rod = m.box, m.ball, m.rod

    if i in (26, 31):
        # Opaque ice keeps the pond visible even over stacked terrain.
        magic = i == 31
        box(
            "Glacier",
            "ice_blue",
            (0, 0, 0.145),
            (1, 1, 0.29),
            0.042,
        )
        # The square sheet meets the straight side of the lower bevel at .248.
        # Starting it above that point exposes an undercut shadow on the bank.
        box("Surface", "ice_blue", (0, 0, 0.324), (1, 1, 0.152), 0)
        for x, y, r in [
            (-0.29, -0.19, 0.072),
            (-0.18, -0.28, 0.036),
            (0.218, 0.24, 0.056),
            (0.32, 0.15, 0.03),
        ]:
            ball("Bubble", "rime", (x, y, 0.388), (r, r, 0.014))
        if magic:
            for j, colour in enumerate(("ice_blue", "rime", "rime_light")):
                ball(
                    "Aurora",
                    colour,
                    (0.062 * j - 0.07, -0.061 * j + 0.04, 0.393),
                    (0.43 - 0.055 * j, 0.072, 0.009),
                    (0, 0, 0.79),
                )
        else:
            for x, y, size in [(-0.1, 0.22, 0.215), (-0.06, 0.147, 0.12)]:
                ball(
                    "Glint",
                    "rime_light",
                    (x, y, 0.396),
                    (size, 0.021, 0.006),
                    (0, 0, 0.63),
                )
    elif i in (27, 42):
        # The same cross-section follows a line or a quarter circle. Square
        # ends let the grooves meet, even at the crest and toe of a slope.
        turn = i == 42
        box("Snowpack", "snow", (0, 0, 0.172), (1, 1, 0.344), 0)
        box("Bank", "snow", (0, 0, 0.362), (1, 1, 0.036), 0)
        section = [(-0.5, 0.4)]
        for x in (-0.2, 0.2):
            section.extend(
                [
                    (x - 0.055, 0.4),
                    (x - 0.036, 0.387),
                    (x + 0.036, 0.387),
                    (x + 0.055, 0.4),
                ]
            )
        section.append((0.5, 0.4))

        def point(x, t, z):
            if not turn:
                return (x, 0.5 - t, z)
            a = pi * t / 2
            return (0.5 - (0.5 - x) * cos(a), 0.5 - (0.5 - x) * sin(a), z)

        samples = [j / 16 for j in range(17)] if turn else [0, 0.0625, 0.9375, 1]
        for (x, z), (u, h) in pairwise(section):
            colour = "snow" if z == h == 0.4 else "rime"
            rows = []
            for t in samples:
                # A shallow recess in the middle, flush at the joints.
                rows.append(
                    [
                        m.bm.verts.new(point(w, t, 0.4 if t in (0, 1) else v))
                        for w, v in ((x, z), (u, h))
                    ]
                )
            faces = []
            if turn and x == -0.5:
                corner = m.bm.verts.new((-0.5, -0.5, 0.4))
            for left, right in pairwise(rows):
                quad = (left[0], right[0], right[1], left[1])
                faces.append(m.bm.faces.new(quad[:3] if turn and u == 0.5 else quad))
                if turn and x == -0.5:
                    faces.append(m.bm.faces.new((corner, right[0], left[0])))
            m.part("Track", colour, faces)
        # Close the thin ends and outside edges without rounding the joins.
        for axis in (0, 1):
            for sign in (-1, 1):

                def edge(w, z, axis=axis, sign=sign):
                    return (sign * 0.5, w, z) if axis == 0 else (w, sign * 0.5, z)

                corners = [
                    edge(-0.5, 0.38),
                    edge(0.5, 0.38),
                    edge(0.5, 0.4),
                    edge(-0.5, 0.4),
                ]
                if (axis == 1) == (sign == 1):
                    corners.reverse()
                face = m.bm.faces.new([m.bm.verts.new(p) for p in corners])
                m.part("Bank", "snow", [face])
    elif i == 28:
        for j in range(2):
            height = 0.2 * (j + 1)
            x = -0.25 + j * 0.5
            box(
                "Riser",
                "snow",
                (x, 0, (height - 0.04) / 2),
                (0.5, 1, height - 0.04),
                0.025,
            )
            # An exposed blue leading edge on both treads makes the rise
            # legible even when the camera looks straight down the stairs.
            box(
                "Lip",
                "ice_blue",
                (x - 0.211, 0, height - 0.042),
                (0.078, 0.994, 0.074),
                0.021,
            )
            box(
                "Tread",
                "snow",
                (x + 0.039, 0, height - 0.035),
                (0.422, 1, 0.07),
                0.024,
            )
    elif i == 29:
        for row in range(2):
            for col in range(2):
                widths = (0.25, 0.5, 0.25) if (row + col) % 2 else (0.5, 0.5)
                left = -0.5
                for width in widths:
                    center = (left + width / 2, -0.25 + col * 0.5, 0.1 + 0.2 * row)
                    box(
                        "Brick",
                        "ice_blue",
                        center,
                        (width, 0.5, 0.2),
                        0.037,
                    )
                    left += width
    elif i == 30:
        box("Rock", "stone", (0, 0, 0.155), (0.84, 0.84, 0.31), 0.065)
        box("Shelf", "ice_blue", (0, 0, 0.281), (1, 1, 0.102), 0.047)
        box("Cap", "snow", (0, 0, 0.354), (1, 1, 0.092), 0)
        # One +X edge. The game places it below exposed sides only.
        for t, radius in ((-0.225, 0.153), (0.053, 0.184), (0.272, 0.12)):
            ball("Drift", "snow", (0.440, t, 0.319), (0.059, radius, 0.052))
        for k, length in enumerate((0.119, 0.219, 0.154, 0.26, 0.133)):
            t = (k - 2) * 0.154
            rod(
                "Icicle",
                "ice_blue" if k % 2 else "rime",
                (0.438, t, 0.29),
                (0.438, t, 0.29 - length),
                0.061,
                0.011,
            )
    elif i == 32:
        from winter_decorations import loft, stem

        # A fluted trunk with the open mouth of the hollow recessed into the
        # front. The top and base remain round under the cut and root fans.
        rows = []
        for z, r in (
            (0, 0.307),
            (0.049, 0.319),
            (0.226, 0.283),
            (0.48, 0.255),
            (0.63, 0.253),
            (0.716, 0.244),
            (0.85, 0.248),
            (0.985, 0.246),
            (1.077, 0.244),
            (1.22, 0.234),
        ):
            row = []
            for j in range(32):
                a = j * tau / 32
                radius = r * (1 + 0.024 * cos(11 * a + z) + 0.035 * sin(8 * a + 2 * z))
                x = cos(a) * radius
                y = sin(a) * radius
                if y < 0:
                    y += 0.174 * max(
                        0, 1 - (x / 0.206) ** 2 - ((z - 0.85) / 0.256) ** 2
                    )
                row.append((x, y, z))
            rows.append(row)
        loft(m, "Trunk", "trunk", rows)
        for j in range(5):
            a = j * tau / 5
            stem(
                m,
                "Root",
                "trunk",
                [
                    (0.146 * cos(a), 0.146 * sin(a), 0.36),
                    (0.259 * cos(a), 0.259 * sin(a), 0.142),
                    (0.334 * cos(a), 0.334 * sin(a), 0.077),
                    (0.398 * cos(a), 0.398 * sin(a), 0.038),
                ],
                [0.127, 0.106, 0.066, 0.037],
            )
        for j in range(8):
            a = -0.634 + j * 0.536
            stem(
                m,
                "Grain",
                "timber_deep" if j % 2 else "trunk",
                [
                    (0.271 * cos(a), 0.271 * sin(a), 0.17),
                    (0.254 * cos(a + 0.112), 0.254 * sin(a + 0.112), 0.43),
                    (0.241 * cos(a - 0.02), 0.241 * sin(a - 0.02), 0.79),
                    (0.239 * cos(a), 0.239 * sin(a), 1.216),
                ],
                [0.012, 0.029, 0.035, 0.01],
                6,
            )
        # Recessed back and rolled bark edge leave space for the owl to peek out.
        ball("Hollow", "timber_deep", (0, -0.158, 0.851), (0.181, 0.059, 0.188))
        m.ring("Bark", "trunk", (0, -0.207, 0.85), 0.17, 0.053, (pi / 2, 0, 0))
        m.ring("Grain", "end_grain", (0, -0.239, 0.85), 0.169, 0.024, (pi / 2, 0, 0))
        stem(
            m,
            "Perch",
            "trunk",
            [
                (0.126, -0.08, 0.41),
                (0.31, -0.207, 0.512),
                (0.36, -0.246, 0.555),
                (0.372, -0.253, 0.616),
            ],
            [0.11, 0.082, 0.078, 0.073],
            12,
        )
        rod("Landing", "end_grain", (0.372, -0.253, 0.61), (0.372, -0.253, 0.63), 0.07)
        rod("Cut", "end_grain", (0, 0, 1.199), (0, 0, 1.244), 0.235)
        ball("Crown", "snow", (0, 0.032, 1.237), (0.254, 0.238, 0.082))
        for j in range(3):
            ball(
                "Moss",
                "moss",
                (-0.19 + j * 0.085, -0.211, 0.389 + 0.039 * j),
                (0.075, 0.055, 0.05),
            )
        for x, y, z in (
            (-0.187, 0.102, 1.224),
            (0.152, 0.1, 1.231),
            (0.083, -0.164, 1.231),
        ):
            ball("Drift", "snow", (x, y, z), (0.096, 0.086, 0.073))
