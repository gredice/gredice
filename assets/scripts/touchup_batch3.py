"""Small geometry revisions for the third garden review, called by the asset passes."""

from math import cos, exp, sin, tau

import bmesh
from mathutils import Vector


def horse_shoulders(point, direction):
    # The shoulder stays on the body while the neck pitches down to graze.
    rise = max(0, direction.z) * exp(-((point.y + 0.335) / 0.180) ** 2 - (point.x / 0.205) ** 2)
    point.z += 0.080 * rise
    point.y -= 0.068 * rise + 0.040 * max(0, -direction.y) ** 4 * exp(-((point.z - 0.17) / 0.12) ** 2)
    return point


def horse_neck(kit, part, material, sweep):
    # A broad shoulder buried in the barrel, narrowing as the crest arches
    # towards the poll. The rounded root stays inside the body during Graze.
    # (Y, Z, half width, half depth) in the idle frame.
    sections = [
        (-0.358, 0.960, 0.178, 0.169),
        (-0.399, 1.020, 0.170, 0.169),
        (-0.454, 1.074, 0.164, 0.166),
        (-0.527, 1.120, 0.157, 0.165),
        (-0.600, 1.159, 0.150, 0.152),
    ]
    sweep(kit, part, material, [(0, y, z) for y, z, _, _ in sections],
          [(width, depth) for _, _, width, depth in sections], segments=20)


def horse_mane(kit, part, material, surface, crest):
    # Follow the outer contour from the forelock down to the withers.
    path = [(0, -0.612, 1.440), (0, -0.492, 1.346), (0, -0.372, 1.243),
            (0, -0.284, 1.160), (0, -0.213, 1.051)]
    crest(kit, part, material, surface, Vector((0, -0.415, 1.002)), path,
          [0.065, 0.084, 0.087, 0.073, 0.034],
          [0.050, 0.097, 0.102, 0.078, 0.024],
          segments=8, samples=2, spread=4.2, away=(0.0, 0.75, 0.66))


def rose_petal(bm, centre, phase, scale, inner):
    # Sweep a folded section around the bud. The trailing edge tucks under
    # the next petal and the lip curls back out over the bowl.
    profile = (
        [(0.030, -0.034), (0.087, 0.015), (0.092, 0.066),
         (0.063, 0.111), (0.038, 0.105)]
        if inner else
        [(0.024, -0.077), (0.110, -0.040), (0.146, 0.016),
         (0.154, 0.068), (0.125, 0.062)]
    )
    rows = []
    for u in (-1, -0.67, -0.23, 0.23, 0.67, 1):
        angle = phase + u * (1.39 if inner else 1.03)
        row = []
        for radius, height in profile:
            # Curl in at the corners, with one high and one low shoulder.
            fold = (height + 0.08) / 0.18
            r = radius * scale * (1 - 0.15 * u - 0.145 * u * u)
            z = height - fold * (0.075 * u * u - 0.012 * u + 0.011 * cos(phase + 2 * u))
            row.append(bm.verts.new(centre + Vector((r * cos(angle), r * sin(angle), z))))
        rows.append(row)
    for left, right in zip(rows, rows[1:]):
        for i in range(len(profile)):
            bm.faces.new([left[i - 1], right[i - 1], right[i], left[i]])
    bm.faces.new(rows[0])
    bm.faces.new(rows[-1][::-1])


def rose_blooms(heads, core):
    outer, inner, centres = bmesh.new(), bmesh.new(), bmesh.new()
    for index, head in enumerate(heads):
        centre = Vector(head)
        phase = index * 1.86 + 0.23
        scale = (0.98, 0.94, 1.0, 0.93, 0.86)[index]
        for i in range(4):
            rose_petal(outer, centre, phase + tau * i / 4, scale, False)
        for i in range(3):
            rose_petal(inner, centre, phase + 0.74 + tau * i / 3, scale, True)
        # One solid, softly turning heart from the stem to the last fold.
        core.add_lobed_blob(
            centres, centre + Vector((0, 0, 0.016)), (0.060 * scale, 0.053 * scale, 0.093),
            [((cos(phase), sin(phase), 0.75), 0.14)], subdivisions=2,
        )
    for bm in (outer, inner):
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    return outer, inner, centres


def scarecrow_hat_ring(cx, z, rx, ry, curl, sides, shift):
    # The crown, band and brim all tip about the same point on the forehead.
    # A little crosswise tilt and an upturned right edge keep the old slant.
    tilt = 0.35
    ring = []
    for i in range(sides if rx else 1):
        angle = tau * i / sides
        sideways = cos(angle) if rx else 0
        y = ry * sin(angle)
        h = z - 1.225 + 0.014 * sideways + curl * max(0, sideways)
        ring.append(Vector((
            cx + rx * sideways,
            y * cos(tilt) - h * sin(tilt),
            1.225 - shift + y * sin(tilt) + h * cos(tilt),
        )))
    return ring


def scarecrow_straw(straw, straws, tube, shift):
    # Keep the hem and spread each sleeve bundle around its forked hand.
    hem = [part for part in straws if straw.bounds([part])[1].z < 0.7]
    cuffs = [part for part in straws if part not in hem]
    straw.retube(hem, min_radius=0.016, sides=6, taper=False, cap_rings=1)
    straw.remove(cuffs)

    def wisp(start, end):
        faces = tube(straw.out, start, end, 0.022, sides=6, end_radius=0.015, cap_rings=1)
        straw.paint(faces, cuffs)

    for side, height in ((-1, 0.933), (1, 0.886)):
        for y, dz, length in ((-0.049, 0.017, 0.089), (-0.018, -0.041, 0.095),
                              (0.042, -0.023, 0.108), (0.056, 0.033, 0.091)):
            wisp((0.3 * side, 0.7 * y, height + 0.45 * dz - shift),
                 ((0.3 + length) * side, 1.45 * y, height + dz - shift))
        for y, dz, length in ((-0.043, 0.040, 0.149), (0.036, 0.069, 0.142),
                              (0.072, 0.033, 0.161), (0.093, -0.014, 0.135)):
            wisp((-0.045 + 0.057 * side, y * 0.76, 1.035 - shift),
                 (-0.045 + length * side, y * 1.23, 1.035 + dz - shift))


def order_bevel_faces(bm):
    """Blender can emit the corner faces of a bevel in arbitrary order."""
    bm.verts.index_update()
    for i, face in enumerate(sorted(bm.faces, key=lambda f: sorted(v.index for v in f.verts))):
        face.index = i
    bm.faces.sort()


def hollow_tree_bark(m, grid, columns, rings, radius):
    """Continue the grooves below the hollow and warm the bark on their crests."""
    import party_style as style

    trunk, shade, light = (
        Vector(style.seasonal_role_albedo(role)[0])
        for role in ("trunk", "timber_deep", "timber_light")
    )

    def tint(vertex, value):
        colour = trunk.lerp(shade if value < 0 else light, abs(value))
        for loop in vertex.link_loops:
            loop[m.color] = (*colour, 1)

    for row in grid:
        for vertex, (a, furrow, across) in zip(row, columns):
            x, y, z = vertex.co
            r = (x * x + y * y) ** 0.5
            # The centre of the back carries the woodpecker's feet. Only
            # model the channels either side of it and below the owl's sill.
            if furrow:
                strength = max(0, (radius(z) - r) / 0.034)
                wave = sin(6 * z + furrow[-1])
                angle = 0.055 * wave * min(1, z * 3)
                lift = (0.010 if across else -0.003) * strength
                colour = (0.17 + 0.10 * wave) * min(1, z * 3) if across else -strength
            elif not across and z < 0.54:
                depth = sin(z / 0.55 * tau / 2)
                groove = -0.2 < a < -0.16 or 0.35 < a < 0.5
                angle = 0.056 * depth * sin(7 * z + 4 * a)
                lift = depth * (-0.027 if groove else 0.008)
                colour = depth * (-0.98 if groove else 0.19)
            else:
                continue
            vertex.co.xy = Vector((x * cos(angle) - y * sin(angle),
                                   x * sin(angle) + y * cos(angle))) * ((r + lift) / r)
            tint(vertex, colour)

    # Keep a bright rolled lip and shade the turn into the hollow.
    for ring, weight in zip(rings[1:5], (0.05, 0.16, 0.32, 0.16)):
        for vertex in ring:
            tint(vertex, weight)


def hollow_tree_snow(m):
    """One wind-shaped mound, with a tucked underside and a rolled, drooping lip."""
    import party_style as style

    # Drops around the sides and back, barely dipping over the owl's brow.
    drifts = ((0.88, 0.151, 0.285), (1.79, 0.090, 0.21), (2.59, 0.115, 0.37),
              (3.81, 0.151, 0.30), (4.72, 0.068, 0.24), (5.53, 0.114, 0.295))
    # Radius, height, share of the drop, share of the swell.
    profile = ((0.193, 1.146, 0.46, 0), (0.245, 1.112, 0.96, 0),
               (0.268, 1.104, 1, 0.36), (0.289, 1.129, 0.94, 0.84),
               (0.299, 1.185, 0.48, 1), (0.268, 1.232, 0.11, 0.94),
               (0.20, 1.272, 0, 0.63), (0.097, 1.302, 0, 0.26))
    rows = [[] for _ in profile]
    for i in range(36):
        a = tau * i / 36
        drop = sum(h * exp((cos(a - centre) - 1) / (width * width))
                   for centre, h, width in drifts)
        swell = 0.013 * sin(3 * a + 0.28) + 0.008 * cos(5 * a) + drop * 0.21
        for row, (radius, z, sag, bulge) in zip(rows, profile):
            r = radius + swell * bulge
            height = z - sag * drop + bulge * (0.024 * sin(3 * a) + 0.012 * cos(a))
            lean = 1 - bulge if z > 1.2 else 0
            row.append(m.bm.verts.new((
                r * sin(a) - 0.046 * lean, -r * cos(a) + 0.02 * lean, height,
            )))
    faces = [m.bm.faces.new((low[i - 1], low[i], high[i], high[i - 1]))
             for low, high in zip(rows, rows[1:]) for i in range(len(low))]
    base = m.bm.verts.new((0, 0, 1.14))
    peak = m.bm.verts.new((-0.06, 0.022, 1.316))
    for i in range(len(rows[0])):
        faces.append(m.bm.faces.new((rows[0][i], rows[0][i - 1], base)))
        faces.append(m.bm.faces.new((rows[-1][i - 1], rows[-1][i], peak)))
    m.part("Crown", "snow", faces)
    snow, ice, light = (
        Vector(style.seasonal_role_albedo(role)[0])
        for role in ("snow", "ice_blue", "rime_light")
    )
    for loop in peak.link_loops:
        loop[m.color] = (*snow.lerp(light, 0.58), 1)
    for row, shade in zip(rows, (-0.32, -0.26, -0.18, -0.1, 0, 0.1, 0.33, 0.52)):
        colour = snow.lerp(ice if shade < 0 else light, abs(shade))
        for vertex in row:
            for loop in vertex.link_loops:
                loop[m.color] = (*colour, 1)


def basket_handle(bm, sweep, profile):
    # Straight legs clear the rim (outer radius 0.325) before the arch
    # turns in. At the top the grip stays at its original height of 0.576.
    radius = 0.352
    path = [(radius, 0, 0.149)]
    for i in range(17):
        angle = tau * i / 32
        path.append((radius * cos(angle), 0, 0.291 + 0.264 * sin(angle)))
    path.append((-radius, 0, 0.149))
    return sweep(bm, path, profile(0.042, 0.066, 0.016, 2), up=(0, 1, 0))


def basket_lugs(bm, box):
    # Woven bosses bridge the gap from the side wall to the two pivots.
    faces = []
    for side in (-1, 1):
        cx = side * 0.309
        faces.extend(box(bm, (cx - 0.035, -0.048, 0.141),
                         (cx + 0.035, 0.048, 0.226), 0.022, segments=2))
    order_bevel_faces(bm)
    return faces


def basket_pins(bm, lathe, frame):
    # A shallow button head outside the handle, with its shank in the lug.
    profile = [(0, 0.322), (0.022, 0.322), (0.027, 0.372),
               (0.023, 0.382), (0.015, 0.385), (0, 0.386)]
    faces = []
    for side in (-1, 1):
        faces.extend(lathe(bm, profile, 10, matrix=frame((side, 0, 0))))
    for vertex in bm.verts:
        vertex.co.z += 0.187
    return faces


def hand_lantern(rebuild, box, frustum, tube, lathe):
    """Raise the lintel, keeping the flame around the game's fixed light at 0.2475."""
    sill, lintel = 0.08, 0.468
    roof = lintel + 0.051
    socket = roof + 0.052
    span = 0.117

    def frame(bm):
        faces = box(bm, (-0.199, -0.135, 0), (0.199, 0.135, sill), 0.027)
        # Wider front panes keep the nearest post off the flame at all four
        # quarter turns. Recess each rounded post end into its rail.
        for x in (-0.169, 0.169):
            for y in (-0.087, 0.087):
                faces += box(bm, (x - 0.025, y - 0.025, sill - 0.028),
                             (x + 0.025, y + 0.025, lintel + 0.026), 0.015)
        faces += box(bm, (-0.199, -0.135, lintel), (0.199, 0.135, roof + 0.012), 0.023)
        faces += frustum(bm, (-0.205, -0.151, roof), (0.205, 0.151, roof + 0.08),
                         (0.43, 0.35), 0.021)
        order_bevel_faces(bm)
        return faces

    def handle(bm):
        path = [(span * cos(tau * i / 32), 0, socket + 0.151 * sin(tau * i / 32))
                for i in range(17)]
        return tube(bm, path, 0.028, sides=10, caps=("flat", "flat"))

    def metal(bm):
        # Both sockets reach into the pitched roof. The latch straddles the
        # edge of the rear post instead of sitting outside the frame.
        faces = []
        for x in (-span, span):
            faces += lathe(bm, [(0, -0.035, 0), (0.045, -0.035, 0),
                                (0.044, 0.018, 0.014), (0.034, 0.038, 0.01),
                                (0, 0.038, 0)], center=(x, 0, socket), segments=12)
        faces += box(bm, (0.155, -0.141, 0.188), (0.194, -0.099, 0.26), 0.014)
        order_bevel_faces(bm)
        return faces

    def glass(bm):
        return box(bm, (-0.165, -0.086, sill - 0.014), (0.165, 0.086, lintel + 0.014), 0.018)

    def glow(bm):
        # A low candle and one teardrop, with a bent tip visible below the
        # roof in the oblique game camera. Both use the same emissive mesh.
        faces = lathe(bm, [
            (0, 0.074, 0), (0.071, 0.074, 0.011), (0.07, 0.155, 0.012),
            (0.021, 0.169, 0.009), (0.054, 0.218, 0.018), (0.052, 0.245, 0),
            (0.035, 0.274, 0), (0.018, 0.296, 0), (0.010, 0.316, 0),
            (0, 0.329, 0),
        ], segments=12)
        for vertex in bm.verts:
            t = max(0, (vertex.co.z - 0.229) / 0.125)
            vertex.co.x -= 0.008 * t * t
            vertex.co.y += 0.002 * t
        return faces

    rebuild("WoodenHandLantern_Frame", frame)
    rebuild("WoodenHandLantern_Handle", handle)
    rebuild("WoodenHandLantern_Metal", metal)
    rebuild("WoodenHandLantern_Glass", glass)
    rebuild("WoodenHandLantern_Glow", glow, weighted=False)
