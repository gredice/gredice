"""Winter building pieces, one tile across and 0.4 units per storey."""

from itertools import pairwise
from math import atan, cos, pi, sin, tan, tau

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


def hollow_trunk(m):
    """The hollow tree's trunk, bark and hollow as one welded skin.

    The hollow is an opening in the trunk, not a ring on it: the bark swells
    a little around the mouth, rolls over the edge and carries on as the dark
    inside, so no angle shows a gap behind the rim. A window of the trunk's
    grid is left open in front and closed by rings around the mouth. Its
    columns and rows sit where the spokes of those rings meet the window's
    edge, so every vertex is shared.

    Furrows give the bark its grain away from the hollow. Each one is three
    columns of the grid, deep over its own part of the height and swaying a
    little on the way up.
    """
    centre_z, bore = 0.85, 0.248  # the owl looks out at this height
    half_w, half_h = 0.15, 0.2  # the mouth, along the bark and up
    window_u, window_v = 0.235, 0.3
    cells = 8
    spokes = 4 * cells
    step = tau / spokes
    taper = (
        (0, 0.307),
        (0.049, 0.319),
        (0.226, 0.283),
        (0.48, 0.255),
        (0.63, 0.253),
        (0.85, 0.248),
        (1.0, 0.246),
        (1.07, 0.243),
        (1.16, 0.236),
    )

    def radius(z):
        for (z0, r0), (z1, r1) in pairwise(taper):
            if z <= z1:
                return r0 + (r1 - r0) * (z - z0) / (z1 - z0)
        return taper[-1][1]

    def ease(x):
        x = min(1, max(0, x))
        return x * x * (3 - 2 * x)

    def point(theta, z, lift=0):
        # theta turns from the front (-y) toward +x.
        r = radius(z) + lift
        return (r * sin(theta), -r * cos(theta), z)

    ticks = [tan((k - cells / 2) * step) for k in range(cells + 1)]
    # Columns: the window, then the furrows round the back. Each column is
    # (angle, furrow or None, place across the furrow).
    columns = [(window_u / bore * t, None, 0) for t in ticks]
    # (degrees from the front, depth, from z, to z, sway, phase). The widest
    # ridge is at the back, where the woodpecker climbs.
    furrows = (
        (76, 0.032, 0.22, 0.8, 0.045, 0.4),
        (104, 0.028, 0.5, 1.3, -0.04, 2.1),
        (130, 0.034, 0.16, 0.92, 0.05, 4.0),
        (156, 0.028, 0.46, 1.3, 0.035, 5.3),
        (204, 0.03, 0.3, 1.02, -0.045, 1.2),
        (230, 0.032, 0.56, 1.3, 0.04, 3.1),
        (256, 0.034, 0.16, 0.84, -0.05, 0.2),
        (282, 0.028, 0.5, 1.3, 0.04, 4.6),
    )
    ridges = (90, 117, 143, 172, 188, 217, 243, 269)
    for degrees in ridges:
        columns.append((degrees * pi / 180, None, 1))
    for furrow in furrows:
        for across in (-1, 0, 1):
            columns.append(((furrow[0] + 8 * across) * pi / 180, furrow, across))
    columns.sort(key=lambda column: column[0] % tau)
    heights = [0, 0.049, 0.226, 0.4] + [centre_z + window_v * t for t in ticks]
    row_of = [4 + k for k in range(cells + 1)]
    column_of = [
        next(j for j, column in enumerate(columns) if column[0] == window_u / bore * t)
        for t in ticks
    ]

    grid = []
    for z in heights:
        row = []
        for theta, furrow, across in columns:
            lift = 0
            if furrow:
                _, depth, low, high, sway, phase = furrow
                theta += sway * sin(2.3 * z + phase) * ease((z - 0.1) / 0.3)
                if across == 0:
                    lift = -depth * ease((z - low) / 0.16) * ease((high - z) / 0.16)
            elif across:
                lift = 0.008 * ease((z - 0.2) / 0.3)
            row.append(m.bm.verts.new(point(theta, z, lift)))
        grid.append(row)
    trunk = [m.bm.faces.new(grid[0]), m.bm.faces.new(grid[-1])]
    for i, (low, high) in enumerate(pairwise(grid)):
        for j in range(len(columns)):
            window = (
                row_of[0] <= i < row_of[-1]
                and j in column_of
                and (j - 1) % len(columns) in column_of
            )
            if not window:
                trunk.append(m.bm.faces.new((low[j - 1], low[j], high[j], high[j - 1])))

    # Rings from the window's edge in to the middle of the hollow: (size of
    # the ring against the mouth, lift off the trunk, how much it wobbles).
    profile = (
        (1.42, 0, 0.4),
        (1.27, 0.012, 0.8),
        (1.13, 0.027, 1),
        (1.01, 0.022, 1),
        (0.93, 0.002, 1),
        (0.95, -0.035, 1),
        (0.97, -0.09, 1),
        (0.88, -0.155, 1),
        (0.52, -0.188, 1),
    )
    dark_from = 5  # the ring that starts the inside
    rings = []
    edge = []
    for k in range(spokes):
        a = k * step
        reach = max(abs(cos(a)), abs(sin(a)))
        across = round(atan(cos(a) / reach) / step) + cells // 2
        up = round(atan(sin(a) / reach) / step) + cells // 2
        edge.append(grid[row_of[up]][column_of[across]])
    rings.append(edge)
    for size, lift, wobble in profile:
        ring = []
        for k in range(spokes):
            a = k * step
            uneven = 1 + 0.07 * wobble * sin(3 * a + 0.7)
            # A thicker sill below, a thinner brow under the snow.
            swell = lift * (1 - 0.22 * sin(a)) if lift > 0 else lift
            ring.append(
                m.bm.verts.new(
                    point(
                        size * uneven * half_w * cos(a) / bore,
                        centre_z + size * uneven * half_h * sin(a),
                        swell,
                    )
                )
            )
        rings.append(ring)
    bark, dark = [], []
    for index, (outer, inner) in enumerate(pairwise(rings)):
        for k in range(spokes):
            (dark if index >= dark_from else bark).append(
                m.bm.faces.new((outer[k - 1], outer[k], inner[k], inner[k - 1]))
            )
    middle = m.bm.verts.new(point(0, centre_z, -0.194))
    for k in range(spokes):
        dark.append(m.bm.faces.new((rings[-1][k - 1], rings[-1][k], middle)))
    bmesh.ops.recalc_face_normals(m.bm, faces=trunk + bark + dark)
    m.part("Trunk", "trunk", trunk)
    m.part("Bark", "trunk", bark)
    m.part("Hollow", "timber_deep", dark)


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
        from winter_decorations import stem

        hollow_trunk(m)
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
                [0.127, 0.106, 0.066, 0.038],
                12,
                round_end=True,
            )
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
