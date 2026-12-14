"""Winter building pieces, one tile across and 0.4 units per storey."""

from itertools import pairwise
from math import cos, pi, sin, sqrt, tau

import bmesh
from mathutils import Vector

import party_style as style


def flat(m, name, role, polygons):
    """Add flat faces that share no vertices, so each keeps its own normal.

    A tile side has to meet its neighbour without a bevel. Welded to the top
    it would shade as a rounded corner: a dark band along every wall and a
    seam on the floor at every join.
    """
    faces = []
    for points, outward in polygons:
        face = m.bm.faces.new([m.bm.verts.new(p) for p in points])
        face.normal_update()
        if face.normal.dot(Vector(outward)) < 0:
            face.normal_flip()
        faces.append(face)
    m.part(name, role, faces)


def walls(low, high, sides="-x+x-y+y+z"):
    """The named sides of a box as polygons for `flat`."""
    (x0, y0, z0), (x1, y1, z1) = low, high
    quads = {
        "-x": [(x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)],
        "+x": [(x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)],
        "-y": [(x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)],
        "+y": [(x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)],
        "-z": [(x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)],
        "+z": [(x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)],
    }
    return [
        (quads[side], tuple((side[0] == "+" or -1) * (side[1] == axis) for axis in "xyz"))
        for side in quads
        if side in sides
    ]


def run(m, name, role, profile, close=(), y0=-0.5, y1=0.5):
    """Sweep an open (x, z) profile along y, rounded across and flat at the ends.

    `close` lists the hidden points that complete the end faces. The ends
    stay flat so that two tiles in a row join without a notch.
    """
    rows = [[m.bm.verts.new((x, y, z)) for x, z in profile] for y in (y0, y1)]
    faces = [
        m.bm.faces.new((rows[0][j], rows[0][j + 1], rows[1][j + 1], rows[1][j]))
        for j in range(len(profile) - 1)
    ]
    outline = [*profile, *close]
    centre = Vector(
        (
            sum(x for x, _ in outline) / len(outline),
            (y0 + y1) / 2,
            sum(z for _, z in outline) / len(outline),
        )
    )
    for face in faces:
        face.normal_update()
        if face.normal.dot(face.calc_center_median() - centre) < 0:
            face.normal_flip()
    m.part(name, role, faces)
    flat(
        m,
        name,
        role,
        [([(x, y, z) for x, z in outline], (0, y - centre.y, 0)) for y in (y0, y1)],
    )


def aurora(m):
    """One soft band lying in the ice, teal on one side and violet on the other.

    Its edge vertices are plain ice, so the colours fade into the tile. The
    UVs run across (u) and along (v) the band for the night glow map.
    """
    uv = m.bm.loops.layers.uv.verify()
    ice, teal, violet = (
        Vector(style.seasonal_role_albedo(role)[0])
        for role in ("ice_blue", "aurora_teal", "aurora_violet")
    )
    tones = [ice, teal, (teal + violet) / 2, violet, ice]
    across = [-1, -0.46, 0, 0.46, 1]
    a, b, c, d = (
        Vector(p) for p in ((-0.37, -0.2), (-0.2, 0.35), (0.1, -0.32), (0.37, 0.17))
    )
    steps = 16
    paint = {}
    rows = []
    for k in range(steps + 1):
        t = k / steps
        s = 1 - t
        centre = s**3 * a + 3 * s * s * t * b + 3 * s * t * t * c + t**3 * d
        tangent = (
            3 * s * s * (b - a) + 6 * s * t * (c - b) + 3 * t * t * (d - c)
        ).normalized()
        side = Vector((-tangent.y, tangent.x))
        # Broad near the start, drawn out to a point at both ends.
        half = 0.112 * sin(pi * t) ** 0.6 * (1.12 - 0.5 * t)
        row = []
        for j, offset in enumerate(across if 0 < k < steps else [0]):
            p = centre + side * offset * half
            vert = m.bm.verts.new((p.x, p.y, 0.4015))
            paint[vert] = (tones[j] if 0 < k < steps else ice, (j / 4 if 0 < k < steps else 0.5, t))
            row.append(vert)
        rows.append(row)
    faces = []
    for left, right in pairwise(rows):
        if len(left) == 1:
            faces += [m.bm.faces.new((left[0], right[j], right[j + 1])) for j in range(4)]
        elif len(right) == 1:
            faces += [m.bm.faces.new((left[j], right[0], left[j + 1])) for j in range(4)]
        else:
            faces += [
                m.bm.faces.new((left[j], right[j], right[j + 1], left[j + 1]))
                for j in range(4)
            ]
    for face in faces:
        face.normal_update()
        if face.normal.z < 0:
            face.normal_flip()
    m.part("Aurora", "aurora_teal", faces)
    for face in faces:
        for loop in face.loops:
            colour, coordinate = paint[loop.vert]
            loop[m.color] = (*colour, 1)
            loop[uv].uv = coordinate


def track(m, i):
    """A straight run (27), a quarter bend (42) or a ramp from 0 up to 0.4 (43).

    The same cross-section follows all three. Square ends let the grooves
    meet, even at the crest and toe of a slope.
    """
    turn, ramp = i == 42, i == 43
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
        if ramp:
            # Runs along x. The toe is one welded row on the ground.
            return (t - 0.5, x, z - 0.4 * (1 - t))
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
        for face in faces:
            face.normal_update()
            if face.normal.z < 0:
                face.normal_flip()
        m.part("Track", colour, faces)
    # One snow body under the sheet, with flat sides that join the next tile.
    if ramp:
        flat(
            m,
            "Snowpack",
            "snow",
            [
                ([(-0.5, y, 0), (0.5, y, 0), (0.5, y, 0.4)], (0, y, 0))
                for y in (-0.5, 0.5)
            ]
            + walls((-0.5, -0.5, 0), (0.5, 0.5, 0.4), "+x"),
        )
    else:
        flat(m, "Snowpack", "snow", walls((-0.5, -0.5, 0), (0.5, 0.5, 0.4), "-x+x-y+y"))


def hoop(m, name, role, path, radii, sides=8):
    """A closed tube through `path`, whose points lie around the y axis."""
    count = len(path)
    rows = []
    for k, (point, radius) in enumerate(zip(path, radii)):
        point = Vector(point)
        tangent = (Vector(path[(k + 1) % count]) - Vector(path[k - 1])).normalized()
        out = tangent.cross(Vector((0, -1, 0))).normalized()
        along = out.cross(tangent)
        rows.append(
            [
                m.bm.verts.new(
                    point
                    + radius * (out * cos(j * tau / sides) + along * sin(j * tau / sides))
                )
                for j in range(sides)
            ]
        )
    faces = [
        m.bm.faces.new((rows[k - 1][j - 1], rows[k][j - 1], rows[k][j], rows[k - 1][j]))
        for k in range(count)
        for j in range(sides)
    ]
    bmesh.ops.recalc_face_normals(m.bm, faces=faces)
    m.part(name, role, faces)


def build(i, m):
    box, ball, rod = m.box, m.ball, m.rod

    if i in (26, 31):
        # Opaque ice keeps the pond visible even over stacked terrain. One
        # body with flat sides: the game rims the exposed ones with a bank.
        flat(m, "Ice", "ice_blue", walls((-0.5, -0.5, 0), (0.5, 0.5, 0.4)))
        for x, y, r in [
            (-0.29, -0.19, 0.072),
            (-0.18, -0.28, 0.036),
            (0.218, 0.24, 0.056),
            (0.32, 0.15, 0.03),
        ]:
            ball("Bubble", "rime", (x, y, 0.388), (r, r, 0.014))
        if i == 31:
            aurora(m)
        else:
            for x, y, size in [(-0.1, 0.22, 0.215), (-0.06, 0.147, 0.12)]:
                ball(
                    "Glint",
                    "rime_light",
                    (x, y, 0.396),
                    (size, 0.021, 0.006),
                    (0, 0, 0.63),
                )
    elif i in (27, 42, 43):
        track(m, i)
    elif i == 28:
        # One stair body. Each tread ends in a rounded ice nosing that also
        # shows on the side, so the rise reads from every direction.
        body = [
            (-0.494, 0),
            (0.5, 0),
            (0.5, 0.4),
            (0.085, 0.4),
            (0.085, 0.326),
            (0.006, 0.326),
            (0.006, 0.2),
            (-0.415, 0.2),
            (-0.415, 0.126),
            (-0.494, 0.126),
        ]
        flat(
            m,
            "Riser",
            "snow",
            [([(x, y, z) for x, z in body], (0, y, 0)) for y in (-0.5, 0.5)]
            + walls((-0.494, -0.5, 0), (0.5, 0.5, 0.126), "-x")
            + walls((0.006, -0.5, 0.2), (0.5, 0.5, 0.326), "-x")
            + walls((-0.494, -0.5, 0), (0.5, 0.5, 0.4), "+x"),
        )
        flat(
            m,
            "Tread",
            "snow",
            walls((-0.415, -0.5, 0), (0.006, 0.5, 0.2), "+z")
            + walls((0.085, -0.5, 0), (0.5, 0.5, 0.4), "+z"),
        )
        for x, h in ((-0.5, 0.2), (0, 0.4)):
            run(
                m,
                "Lip",
                "ice_blue",
                [
                    (x + 0.085, h),
                    (x + 0.03, h),
                    (x + 0.013, h - 0.004),
                    (x + 0.003, h - 0.014),
                    (x, h - 0.03),
                    (x, h - 0.058),
                    (x + 0.004, h - 0.07),
                    (x + 0.012, h - 0.074),
                ],
                [(x + 0.085, h - 0.074)],
            )
    elif i == 29:
        # Frost fills every joint: a pale core shows between the rounded bricks.
        box("Frost", "rime", (0, 0, 0.1965), (0.986, 0.986, 0.393), 0.03)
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
        # The game widens the rock to the tile edge on each side that meets a
        # neighbour, and draws the lip, eave and icicles on each open side.
        flat(m, "Rock", "stone", walls((-0.42, -0.42, 0), (0.42, 0.42, 0.33), "-x+x-y+y"))
        flat(m, "Cap", "snow", walls((-0.5, -0.5, 0), (0.5, 0.5, 0.4), "+z"))
        # One +X edge.
        run(
            m,
            "Lip",
            "snow",
            [
                (0.44, 0.398),
                (0.456, 0.4015),
                (0.474, 0.4005),
                (0.489, 0.393),
                (0.498, 0.379),
                (0.5, 0.361),
                (0.496, 0.34),
                (0.484, 0.325),
                (0.464, 0.318),
                (0.44, 0.319),
            ],
        )
        run(
            m,
            "Icicle",
            "ice_blue",
            [
                (0.45, 0.323),
                (0.474, 0.316),
                (0.489, 0.3),
                (0.488, 0.282),
                (0.474, 0.268),
                (0.45, 0.262),
                (0.418, 0.266),
            ],
            [(0.418, 0.323)],
        )
        # Two clusters instead of an even comb.
        for t, length, radius in (
            (-0.31, 0.15, 0.034),
            (-0.225, 0.26, 0.04),
            (-0.14, 0.11, 0.03),
            (0.1, 0.19, 0.037),
            (0.185, 0.12, 0.031),
            (0.3, 0.22, 0.038),
        ):
            rod(
                "Icicle",
                "ice_blue",
                (0.455, t, 0.29),
                (0.455, t, 0.29 - length),
                radius,
                0.009,
            )
    elif i == 32:
        from winter_decorations import loft, stem

        # A fluted trunk with the mouth of the hollow pressed into the
        # front. The top and base remain round under the cut and root fans.
        rows = []
        for z, r in (
            (0, 0.307),
            (0.049, 0.319),
            (0.226, 0.283),
            (0.48, 0.255),
            (0.63, 0.253),
            (0.7, 0.247),
            (0.775, 0.247),
            (0.85, 0.248),
            (0.925, 0.247),
            (1.0, 0.246),
            (1.07, 0.243),
            (1.16, 0.236),
        ):
            row = []
            for j in range(32):
                a = j * tau / 32
                radius = r * (1 + 0.024 * cos(11 * a + z) + 0.035 * sin(8 * a + 2 * z))
                x = cos(a) * radius
                y = sin(a) * radius
                if y < 0:
                    # Steep at the rim and flat at the back, like a real hole.
                    y += 0.17 * sqrt(
                        max(0, 1 - (x / 0.15) ** 2 - ((z - 0.85) / 0.2) ** 2)
                    )
                row.append((x, y, z))
            rows.append(row)
        loft(m, "Trunk", "trunk", rows)
        # The woodpecker climbs the back between two roots, so the trunk and
        # root surfaces below the hollow keep their positions.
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
                12,
            )
            ball("Root", "trunk", (0.398 * cos(a), 0.398 * sin(a), 0.038), 0.038)
        # A dark back wall well behind the bark, and one uneven rolled lip
        # that follows the curve of the trunk. The owl peeks out between them.
        ball("Hollow", "timber_deep", (0, -0.1, 0.85), (0.16, 0.045, 0.19))
        path = []
        radii = []
        for k in range(20):
            a = k * tau / 20
            wobble = 1 + 0.07 * sin(3 * a + 0.7)
            x = 0.158 * wobble * cos(a)
            path.append((x, 0.012 - sqrt(0.25**2 - x * x), 0.85 + 0.208 * wobble * sin(a)))
            radii.append(0.046 - 0.012 * sin(a + 0.4))
        hoop(m, "Bark", "trunk", path, radii)
        # A broad, level branch. Its top carries the owl's landing point.
        stem(
            m,
            "Perch",
            "trunk",
            [
                (0.1, -0.068, 0.548),
                (0.23, -0.156, 0.556),
                (0.33, -0.224, 0.562),
                (0.378, -0.257, 0.564),
            ],
            [0.098, 0.084, 0.074, 0.066],
            12,
        )
        ball("Perch", "trunk", (0.378, -0.257, 0.564), 0.064)
        rod("Cut", "end_grain", (0, 0, 1.14), (0, 0, 1.185), 0.235)
        m.part(
            "Crown",
            "snow",
            style.add_lobed_blob(
                m.bm,
                (0, 0.02, 1.2),
                (0.272, 0.262, 0.112),
                [((-0.75, 0.4, 0.25), 0.13), ((0.62, 0.42, 0.25), 0.1), ((0.3, -0.8, 0.25), 0.11)],
                subdivisions=3,
            ),
        )
        # One cushion of moss hugging the bark.
        ball("Moss", "moss", (-0.158, -0.188, 0.42), (0.14, 0.04, 0.085), (0, 0, -0.7))
    else:
        raise ValueError(i)
