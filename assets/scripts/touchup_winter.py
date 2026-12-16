"""Snow runs and small winter garden details. Blender Z is up, -Y is forward."""

from itertools import pairwise
from math import cos, pi, sin, tau

import bmesh
from mathutils import Matrix, Vector

import party_style as style
from winter_blocks import flat, walls


def sled_track(m, *, curve=False, ramp=False):
    """Press both runners into a single snow surface, with rolled edges.

    The sled runners sit at ±0.2. Keep the 0.4 walking plane at the crest
    of each ridge, scooping away the loose snow on its outer side. Run the
    pressed colour right to each join, but ease the relief flush there:
    the toe of a ramp has no snow underneath to cut into.
    """
    snow, frost, rime, blue = (
        style.seasonal_role_albedo(role)[0]
        for role in ("snow", "rime_light", "rime", "ice_blue")
    )
    ice = tuple(a * 0.35 + b * 0.65 for a, b in zip(rime, blue))
    shoulder = [
        # Distance from the runner, depth below the walking plane, colour.
        (0.021, 0.038, ice),
        (0.036, 0.033, ice),
        (0.058, 0.006, rime),
        (0.077, 0, frost),
        (0.115, 0.016, snow),
        (0.156, 0, snow),
    ]
    section = [(-0.5, 0, snow)]
    for x in (-0.2, 0.2):
        section.extend((x - u, d, c) for u, d, c in reversed(shoulder))
        section.extend((x + u, d, c) for u, d, c in shoulder)
    section.append((0.5, 0, snow))

    def point(u, t, depth):
        if ramp:
            return t - 0.5, u, 0.4 * t - depth
        if curve:
            a = t * pi / 2
            return 0.5 - (0.5 - u) * cos(a), 0.5 - (0.5 - u) * sin(a), 0.4 - depth
        return u, 0.5 - t, 0.4 - depth

    rows, colours = [], {}
    steps = 12
    samples = [j / steps for j in range(steps + 1)] if curve else [0, 0.16, 0.84, 1]
    corner = m.bm.verts.new((-0.5, -0.5, 0.4)) if curve else None
    if curve:
        colours[corner] = snow
    for t in samples:
        row = []
        for u, depth, colour in section:
            if curve and u == 0.5 and rows:
                row.append(rows[0][-1])
                continue
            vertex = m.bm.verts.new(point(u, t, 0 if t in (0, 1) else depth))
            colours[vertex] = colour
            row.append(vertex)
        rows.append(row)

    faces = []
    for a, b in pairwise(rows):
        for j in range(len(section) - 1):
            quad = (a[j], b[j], b[j + 1], a[j + 1])
            faces.append(m.bm.faces.new(quad[:3] if b[j + 1] == a[j + 1] else quad))
        if curve:
            faces.append(m.bm.faces.new((corner, b[0], a[0])))
    m.part("Track", "snow", faces)
    for face in faces:
        for loop in face.loops:
            loop[m.color] = (*colours[loop.vert], 1)

    # Split the walls from the top for flat normals and runtime face culling.
    sides = walls((-0.5, -0.5, 0), (0.5, 0.5, 0.4), "+x" if ramp else "-x+x-y+y")
    if ramp:
        sides.extend(
            ([(-0.5, y, 0), (0.5, y, 0), (0.5, y, 0.4)], (0, y, 0))
            for y in (-0.5, 0.5)
        )
    flat(m, "Snowpack", "snow", sides)


def snow_bank(m, *, curve):
    """Sweep a wind-blown crest between matching, level shoulders.

    End A faces +X. A bend turns towards +Y (-Z in the game) on a
    tighter radius than the sled, leaving a short straight at either end.
    """
    from winter_decorations import loft

    radius = 0.112
    lead = 0.5 - radius
    length = 2 * lead + radius * pi / 2 if curve else 1
    snow, light, blue = (
        Vector(style.seasonal_role_albedo(role)[0])
        for role in ("snow", "rime_light", "ice_blue")
    )
    # Each row goes from the long windward slope over the lip and down
    # the shaded lee face. The end section must also fit its mirror.
    seam = [
        (-1, 0), (-0.8, 0.14), (-0.6, 0.45), (-0.44, 0.78),
        (-0.26, 0.94), (0, 1), (0.26, 0.94), (0.44, 0.78),
        (0.6, 0.45), (0.8, 0.14), (1, 0),
    ]
    crest = [
        (-1, 0), (-0.72, 0.115), (-0.38, 0.5), (0.015, 0.85),
        (0.295, 0.98), (0.49, 1), (0.655, 0.935), (0.72, 0.855),
        (0.62, 0.65), (0.735, 0.19), (1, 0),
    ]
    shade = (0.18, 0.18, 0.05, -0.22, -0.74, -1, -0.68, 0.04, 0.36, 0.21, 0.14)

    def section(t, taper, wind):
        distance = t * length
        if not curve or distance <= lead:
            x, y, angle = 0.5 - distance, 0, 0
        elif length - distance <= lead:
            x, y, angle = 0, 0.5 - (length - distance), pi / 2
        else:
            angle = (distance - lead) / radius
            x, y = radius * (1 - sin(angle)), radius * (1 - cos(angle))

        swell = sin(pi * t) ** 2 if curve else sin(2 * pi * t) ** 2
        rise = 0.07 if curve else 0.06 + 0.01 * sin(2 * pi * t)
        # Two level sections at a join also match the shading normals.
        height = (0.268 + wind * swell * rise) * taper
        width = (0.161 + wind * 0.003 * sin(3 * pi * t)) * taper
        row = []
        for (u, f), (v, g) in zip(seam, crest):
            across = (u + (v - u) * wind) * width * (-1 if curve else 1)
            if curve and across > 0:
                # The inside shoulder must clear the centre of the turn.
                across *= 1 - 0.5 * wind * swell
            row.append(
                (
                    x + across * sin(angle),
                    y + across * cos(angle),
                    height * (f + (g - f) * wind),
                )
            )
        return row

    for group, open_a, open_b in (
        ("Bank", False, False),
        ("EndA", True, False),
        ("EndB", False, True),
        ("Ends", True, True),
    ):
        # Elliptical noses at exposed ends. Keep the lip on the outside
        # of a bend all the way to its nose, easing it only at a join.
        # Give more samples to the small radius at the elbow.
        if curve:
            middle = [0.25, 0.335, 0.41, 0.445, 0.475, 0.5, 0.525, 0.555, 0.59, 0.665, 0.75]
        else:
            middle = [j / 20 for j in range(5, 16)]
        marks = [(t, 1, 1) for t in middle]
        for start, exposed in ((True, open_a), (False, open_b)):
            if exposed:
                end = [(0.001, 0.07, 1)]
                for k in range(1, 7):
                    a = k * pi / 12
                    nose = sin(a) ** 1.3
                    end.append(((0.15 if curve else 0.23) * (1 - cos(a)), nose, 1))
            else:
                end = [(j / 20, 1, step) for j, step in enumerate((0, 0, 0.28, 0.76, 1))]
            if start:
                marks = end + marks
            else:
                marks.extend((1 - t, size, w) for t, size, w in reversed(end))
        rows = loft(m, group, "snow", [section(*mark) for mark in marks], caps="split")
        for row, (_, _, wind) in zip(rows, marks):
            for vertex, tint in zip(row, shade):
                color = snow.lerp(blue if tint > 0 else light, abs(tint) * wind)
                for loop in vertex.link_loops:
                    loop[m.color] = (*color, 1)
        # Separate the flat underside so its normals do not darken the foot.
        bmesh.ops.split_edges(
            m.bm,
            edges=[
                m.bm.edges.get((a[i], b[i]))
                for a, b in pairwise(rows)
                for i in (0, -1)
            ],
        )


def order_faces(m):
    """Restore a consistent face order after Blender bevels and UV spheres."""
    m.bm.verts.index_update()
    faces = sorted(m.bm.faces, key=lambda face: sorted(v.index for v in face.verts))
    for index, face in enumerate(faces):
        face.index = index
    m.bm.faces.sort()


def holly_leaf(m, role, path, scale=1, up=(0, 0, 1), spine=0.28):
    """The holly pot's folded, spiny leaf, bent along a stem or an ice rim."""
    from winter_decorations import blade

    points, widths = [], []
    for k in range(13):
        u = k / 12
        points.append(path(u))
        w = 0.012 + 0.105 * sin(pi * u**0.9) ** 0.55 * (
            1 - spine + spine * abs(cos(3 * pi * u)) ** 0.7
        )
        widths.append((w * scale, w * scale))
    blade(m, "Leaf", role, points, widths, 0.06 * scale, up)


def lantern_holly(m):
    # Wrap the leaves round the base, clear of the candle windows.
    for side in (-1, 1):
        def path(u):
            a = side * (0.035 + 1.14 * u)
            radius = 0.298 + 0.024 * sin(pi * u)
            height = 0.156 + 0.042 * sin(pi * u) - (0.077 + 0.024 * side) * u
            return Vector((radius * sin(a), -radius * cos(a), height))

        holly_leaf(
            m,
            "evergreen" if side < 0 else "canopy_light",
            path,
            0.84,
            (0.47 * side, -0.6, 1),
            spine=0.49,
        )
    for position in ((-0.054, -0.329, 0.134), (0.054, -0.329, 0.134), (0, -0.308, 0.22)):
        m.ball("Berry", "apple_red", position, 0.055, detail=False)


def fir_skirt(m, radius, z, turn, *, tips=8, length=0.292, role="evergreen"):
    """The decorated fir's scalloped tiers, also used for cut boughs."""
    from winter_market import loft

    rows = []
    for h, width, wave in (
        (0, 0.84, 1),
        (0.02, 1, 1),
        (0.059, 0.96, 0.8),
        (0.173, 0.59, 0.22),
        (0.292, 0.138, 0),
    ):
        points = []
        for k in range(tips * 4):
            a = tau * k / (tips * 4) + turn
            scallop = 0.5 - 0.5 * cos(a * tips - turn * tips)
            r = radius * width * (1 - 0.131 * wave * scallop)
            points.append(
                (
                    cos(a) * r,
                    sin(a) * r,
                    z + (h + 0.047 * wave * scallop) * (length / 0.292),
                )
            )
        rows.append(points)
    loft(m, "Boughs", role, rows)


def barrow_boughs(m):
    """Two low cuttings under a longer one, leaning on the back of the tray."""
    from winter_decorations import placed, stem

    for base, yaw, pitch, length, radius in (
        ((0.035, 0.115, 0.13), 0.36, 0.43, 0.465, 0.132),
        ((0.04, -0.105, 0.135), -0.28, 0.395, 0.525, 0.128),
        ((-0.012, 0, 0.216), 0.07, 0.31, 0.615, 0.143),
    ):
        axis = Vector((cos(yaw) * cos(pitch), sin(yaw) * cos(pitch), sin(pitch)))
        orientation = axis.to_track_quat("Z", "Y").to_matrix().to_4x4()
        frame = Matrix.Translation(base) @ orientation

        def cutting():
            stem(
                m, "Twig", "trunk", [(0, 0, -0.077), (0, 0, 0.075)], [0.029, 0.024],
                round_start=True,
            )
            fir_skirt(m, radius, 0.025, yaw, tips=4, length=length * 0.57)
            fir_skirt(
                m,
                radius * 0.89,
                length * 0.33,
                yaw + 0.78,
                tips=4,
                length=length * 0.5,
                role="canopy",
            )
            fir_skirt(
                m,
                radius * 0.68,
                length * 0.61,
                yaw,
                tips=4,
                length=length * 0.39,
                role="canopy_light",
            )

        placed(m, cutting, frame)


def wheat_tuft(m):
    """A dense tied sheaf. Shorter shoots outside leave the apple in view."""
    from winter_market import blade, circle, lathe

    lathe(
        m,
        "Tuft",
        "crop_leaf",
        [
            (0.176, 0.125),
            (0.182, 0.2),
            (0.166, 0.242),
            (0.14, 0.295),
            (0.116, 0.34),
            (0.074, 0.38),
            (0, 0.407),
        ],
    )
    for row, (count, root, reach, height) in enumerate(
        ((20, 0.167, 0.198, 0.475), (18, 0.136, 0.151, 0.518), (14, 0.093, 0.099, 0.54))
    ):
        for k, (x, y, angle) in enumerate(circle(count, 1, row * 0.21)):
            top = height + 0.022 * sin(7 * angle + row) + 0.009 * cos(4 * angle)
            lean = 0.014 * sin(5 * angle + row)
            path = []
            for t in (0, 0.44, 0.77, 1):
                r = root + (reach - root) * t * t
                path.append(
                    (x * r - y * lean * t**2, y * r + x * lean * t**2, 0.2 + t * (top - 0.2))
                )
            blade(
                m,
                "Blade",
                "crop_leaf_light" if (k + row) % 3 else "crop_leaf",
                path,
                [0.046, 0.048, 0.034],
                (-y, x, 0),
            )
