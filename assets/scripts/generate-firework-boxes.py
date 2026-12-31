"""Builds the seven firework boxes. Run in Blender, optionally with -- <name> ...

    "$BLENDER_BINARY" -b --factory-startup --python-exit-code 1 \
        --python assets/scripts/generate-firework-boxes.py -- FireworkBoxRing

One family: a gold-banded carton, a cream roundel with the firework painted on
it, a fuse on the front corner and a hinged lid. What tells the boxes apart is
the body's colour and shape and the firework that stands on the lid.

Each box has four parts:

- `<name>_Body`: the carton with its roundels, fuse and mortar tubes.
- `<name>_Lid`: the lid and what stands on it. Its origin is the hinge, so the
  game opens the box by turning this node about X.
- `<name>_Glow`: the mouths of the tubes. The game shows it while the box fires.
- `<name>_Spark`: the spark on the end of the fuse, with its origin in its
  middle. The game shows it while the box fires.

Units are game units, Z up. The front is -Y, like the winter props.
"""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.dont_write_bytecode = True
SCRIPTS = Path(__file__).resolve().parent
sys.path.insert(0, str(SCRIPTS))
import autumn_props as props  # noqa: E402
import party_style as style  # noqa: E402

UP = Vector((0, 0, 1))
GOLD = "holiday_gold"
CREAM = "cream"
SATIN = style.ROUGHNESS["satin"]
# A 1 x 1 prop stays inside 0.9 x 0.9 (GAME_ART.md).
REACH = 0.45
WALL = 0.055
DECK = 0.075
LID = 0.085
OVERHANG = 0.022


# ---------------------------------------------------------------- outlines
def rounded(half_width, half_depth, corner=0.07, steps=4):
    """A rounded rectangle; `inset` pulls the whole outline in."""

    def outline(inset, z):
        w, d = half_width - inset, half_depth - inset
        r = max(0.012, min(corner - inset, w, d))
        points = []
        for quarter, (sx, sy) in enumerate(((1, 1), (-1, 1), (-1, -1), (1, -1))):
            for step in range(steps + 1):
                a = math.pi / 2 * (quarter + step / steps)
                points.append(
                    Vector((sx * (w - r) + r * math.cos(a), sy * (d - r) + r * math.sin(a), z))
                )
        return points

    return outline


def circle(radius, steps=28):
    def outline(inset, z):
        return [
            Vector(
                (
                    (radius - inset) * math.cos(math.tau * i / steps),
                    (radius - inset) * math.sin(math.tau * i / steps),
                    z,
                )
            )
            for i in range(steps)
        ]

    return outline


def corner_reach(half_width, half_depth, corner):
    """How far a carton's wall is from the middle, along its diagonal."""
    return math.hypot(half_width - corner, half_depth - corner) + corner - 0.016


def skin(model, outline, profile, colours, cap_start=None, cap_end=None):
    """Stacks one outline along (inset, height) points, a colour per band."""
    bands, caps, _ = model.rings(
        [outline(inset, z) for inset, z in profile],
        cap_start=cap_start is not None,
        cap_end=cap_end is not None,
    )
    for band, colour in zip(bands, colours, strict=True):
        model.paint(band, colour)
    for cap, colour in zip(caps, [c for c in (cap_start, cap_end) if c is not None]):
        model.paint([cap], colour)
    return bands


# ------------------------------------------------------------ carton and lid
def carton(model, outline, low, high, colour, open_top=True):
    """A box body with a gold band at the foot and the rim."""
    profile = [(0.02, low), (0.0, low + 0.02), (0.0, low + 0.05), (0.016, low + 0.062)]
    colours = [GOLD, GOLD, GOLD]
    if not open_top:
        profile += [(0.016, high - 0.04), (0.05, high)]
        skin(model, outline, profile, [*colours, colour, colour], GOLD, colour)
        return
    profile += [
        (0.016, high - 0.072),
        (0.0, high - 0.06),
        (0.0, high - 0.018),
        (0.018, high),
        (WALL - 0.012, high),
        (WALL, high - 0.012),
        (WALL, high - DECK),
    ]
    skin(
        model,
        outline,
        profile,
        [*colours, colour, GOLD, GOLD, GOLD, GOLD, GOLD, "conker"],
        GOLD,
        "conker",
    )


def lid_plate(model, outline, low, colour, height=LID):
    top = low + height
    skin(
        model,
        outline,
        [
            (0.0, low + 0.002),
            (-OVERHANG, low + 0.016),
            (-OVERHANG, low + height * 0.55),
            (-OVERHANG + 0.012, low + height * 0.72),
            (0.02, top),
        ],
        [GOLD, GOLD, colour, colour],
        "conker",
        colour,
    )
    return top


def mortars(model, glow, deck, tubes):
    """The tubes the shells leave from: (x, y, radius)."""
    for x, y, r in tubes:
        model.lathe(
            (x, y, deck),
            [(r, 0), (r, 0.046), (r - 0.012, 0.06), (r - 0.026, 0.06), (r - 0.034, 0.044), (0, 0.044)],
            lambda radius, height: CREAM if height > 0.03 and radius > r - 0.032 else "terracotta",
            segments=14,
        )
        glow.lathe((x, y, deck + 0.047), [(r - 0.03, 0), (0, 0.004)], "lamp_warm", segments=12)


def fuse(model, reach, z=0.075, angle=-math.pi / 4):
    """A short fuse that curls out of the front corner; returns its tip.

    The garden's camera looks at that corner, so the fuse stands between the
    pictures on the two sides it sees.
    """
    out = Vector((math.cos(angle), math.sin(angle), 0))
    aside = Vector((-out.y, out.x, 0))

    def at(away, across, height):
        return out * (reach + away) + aside * across + UP * (z + height)

    model.lathe(
        at(-0.02, 0, 0),
        [(0.05, 0), (0.05, 0.022), (0.036, 0.036), (0, 0.036)],
        GOLD,
        segments=12,
        axis=out,
    )
    path = [at(0, 0, 0), at(0.034, 0, 0.006), at(0.06, 0.008, 0.04), at(0.058, 0.026, 0.084), at(0.044, 0.044, 0.122)]
    model.tube(path, 0.022, CREAM, segments=8, caps=("flat", "round"))
    tip = at(0.038, 0.05, 0.136)
    model.blob(tip, (0.03, 0.03, 0.032), "apple_red", segments=8, rings=5)
    return tip


def spark_star(model, radius):
    """A chunky six-armed spark, the same from every side."""
    model.blob((0, 0, 0), (radius * 0.42,) * 3, "lamp_warm", segments=8, rings=5)
    for axis in ((1, 0, 0), (0, 1, 0), (0, 0, 1)):
        for sign in (1, -1):
            model.lathe(
                (0, 0, 0),
                [(radius * 0.3, 0), (radius * 0.2, radius * 0.45), (0, radius)],
                "lamp_warm",
                segments=6,
                axis=Vector(axis) * sign,
            )


# ------------------------------------------------------- pictures on a side
class Side:
    """A flat drawing surface: u to the right, v up, h out of the box."""

    def __init__(self, model, centre, normal):
        self.model = model
        self.centre = Vector(centre)
        self.normal = Vector(normal).normalized()
        self.right = UP.cross(self.normal).normalized()
        self.up = self.normal.cross(self.right)
        self.layer = 0.0

    def over(self, high):
        """Lifts each shape a hair above the last, so crossing strokes never share a plane."""
        self.layer += 0.0012
        return high + self.layer

    def at(self, u, v, h=0.0):
        return self.centre + self.right * u + self.up * v + self.normal * h

    def plate(self, points, colour, low=0.0, high=0.012, ease=0.82):
        """A flat shape that stands a little proud, with an eased edge."""
        cu = sum(p[0] for p in points) / len(points)
        cv = sum(p[1] for p in points) / len(points)
        inner = [(cu + (u - cu) * ease, cv + (v - cv) * ease) for u, v in points]
        high = self.over(high)
        rings = [
            [self.at(u, v, low) for u, v in points],
            [self.at(u, v, high * 0.6 + low * 0.4) for u, v in points],
            [self.at(u, v, high) for u, v in inner],
        ]
        # A fan keeps a heart or a star, which are not convex, whole.
        self.model.rings([*rings, [self.at(cu, cv, high)]], colour)

    def disc(self, u, v, radius, colour, low=0.0, high=0.012, steps=12, squash=1.0):
        self.plate(
            [
                (u + radius * math.cos(math.tau * i / steps), v + radius * squash * math.sin(math.tau * i / steps))
                for i in range(steps)
            ],
            colour,
            low,
            high,
            ease=0.86,
        )

    def ray(self, angle, start, end, width, colour, low=0.0, high=0.012):
        """A drop that widens outward, like a star flying from a burst."""
        out = Vector((math.cos(angle), math.sin(angle)))
        side = Vector((-out.y, out.x))
        length = end - start
        points = [
            out * start,
            out * (start + length * 0.62) - side * width / 2,
            out * (start + length * 0.88) - side * width * 0.36,
            out * end,
            out * (start + length * 0.88) + side * width * 0.36,
            out * (start + length * 0.62) + side * width / 2,
        ]
        self.plate([(p.x, p.y) for p in points], colour, low, high, ease=0.7)

    def strip(self, points, width, colour, low=0.0, high=0.012):
        """A flat stroke along a path."""
        path = [Vector(p) for p in points]
        left, right = [], []
        high = self.over(high)
        for i, point in enumerate(path):
            tangent = (path[min(len(path) - 1, i + 1)] - path[max(0, i - 1)]).normalized()
            side = Vector((-tangent.y, tangent.x)) * width / 2
            left.append(point + side)
            right.append(point - side)
        rows = [
            [self.at(*a, low), self.at(*a, high), self.at(*b, high), self.at(*b, low)]
            for a, b in zip(left, right)
        ]
        _bands, _caps, made = self.model.rings(rows, colour, cap_start=True, cap_end=True)
        # A stroke is ink: it is lit like the label it is painted on.
        for row in made:
            for vert in row:
                self.model.normals[vert] = self.normal

    def roundel(self, radius):
        """The cream label with its gold rim; pictures go on top of it."""
        self.disc(0, 0, radius, GOLD, -0.01, 0.012, steps=24)
        self.disc(0, 0, radius * 0.86, CREAM, 0.0, 0.02, steps=24)
        return radius * 0.86


INK = (0.018, 0.03)


def star_points(radius, inner, points, turn=math.pi / 2):
    return [
        (
            (radius if i % 2 == 0 else inner) * math.cos(turn + math.pi * i / points),
            (radius if i % 2 == 0 else inner) * math.sin(turn + math.pi * i / points),
        )
        for i in range(points * 2)
    ]


def paint_peony(side, r):
    for i in range(8):
        side.ray(math.tau * i / 8 + math.pi / 8, r * 0.26, r * 0.9, r * 0.36, "holiday_red" if i % 2 else "blossom_pink", *INK)
    side.disc(0, 0, r * 0.22, GOLD, *INK, steps=10)


def paint_willow(side, r):
    top = r * 0.42
    for reach, drop in ((0.0, 0.62), (0.34, 0.6), (-0.34, 0.6), (0.72, 0.24), (-0.72, 0.24)):
        points = [
            (r * reach * math.sin(t * math.pi / 2), top + r * 0.26 * math.sin(t * math.pi) - r * (0.42 + drop) * t * t)
            for t in (0, 0.25, 0.5, 0.75, 1)
        ]
        side.strip(points, r * 0.17, "evergreen", *INK)
        side.disc(points[-1][0], points[-1][1], r * 0.12, GOLD, *INK, steps=8)


def paint_ring(side, r):
    for i in range(10):
        a = math.tau * i / 10
        u, v = r * 0.68 * math.cos(a), r * 0.68 * math.sin(a)
        dot = [(u + r * 0.15 * math.cos(b), v + r * 0.15 * math.sin(b)) for b in (math.tau * k / 8 for k in range(8))]
        side.plate(dot, "enamel_blue" if i % 2 else "halloween_purple", *INK)
    side.disc(0, 0, r * 0.3, GOLD, *INK, steps=12)


def paint_crackle(side, r):
    side.plate(star_points(r * 0.92, r * 0.5, 8), "carrot_orange", *INK, ease=0.86)
    side.plate(star_points(r * 0.5, r * 0.24, 4), "petal_yellow", INK[1] - 0.004, INK[1] + 0.008)


def paint_fountain(side, r):
    for reach, height in ((0.0, 0.7), (0.62, 0.2), (-0.62, 0.2)):
        points = [
            (r * reach * t, r * (-0.78 + (height + 0.78) * math.sin(t * math.pi / 2 * (1.0 if not reach else 1.3))))
            for t in (0.05, 0.4, 0.7, 1)
        ]
        side.strip(points, r * 0.24, "enamel_blue", *INK)
        side.disc(points[-1][0], points[-1][1], r * 0.2, GOLD, *INK, steps=8)


def paint_heart(side, r):
    points = []
    for i in range(18):
        t = math.tau * i / 18
        points.append(
            (
                r * 0.047 * 16 * math.sin(t) ** 3,
                r * 0.047 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) + r * 0.08,
            )
        )
    side.plate(points[::-1], "holiday_red", *INK)


def paint_carrot(side, r):
    root = ((0.0, -0.82), (0.2, -0.3), (0.32, 0.12), (0.24, 0.32), (0.0, 0.38), (-0.24, 0.32), (-0.32, 0.12), (-0.2, -0.3))
    side.plate([(u * r, v * r) for u, v in root], "carrot_orange", *INK)
    for angle in (0.5, 0.0, -0.5):
        side.strip([(r * 0.1 * math.sin(angle), r * 0.32), (r * 0.62 * math.sin(angle), r * (0.32 + 0.5 * math.cos(angle)))], r * 0.17, "crop_leaf", *INK)


def paint_tomato(side, r):
    side.disc(0, -r * 0.08, r * 0.66, "ripe_red", *INK, steps=16, squash=0.9)
    side.plate([(u, v + r * 0.42) for u, v in star_points(r * 0.4, r * 0.15, 5)], "crop_leaf", INK[1] - 0.004, INK[1] + 0.008)


def paint_leaf(side, r):
    side.plate(
        [(r * u, r * v) for u, v in ((0.0, -0.62), (0.36, -0.36), (0.5, 0.02), (0.34, 0.46), (0.0, 0.84), (-0.34, 0.46), (-0.5, 0.02), (-0.36, -0.36))],
        "canopy",
        *INK,
    )
    side.strip([(0, -r * 0.86), (0, r * 0.46)], r * 0.12, "crop_leaf_light", INK[1] - 0.004, INK[1] + 0.006)


def paint_midnight(side, r):
    """A clock with both hands almost at twelve."""
    side.strip([(0, -r * 0.2), (0, r * 0.72)], r * 0.2, "halloween_purple", *INK)
    side.strip([(-r * 0.06, -r * 0.2), (-r * 0.5, r * 0.34)], r * 0.24, "halloween_purple", *INK)
    side.disc(0, -r * 0.2, r * 0.24, "holiday_red", INK[0], INK[1] + 0.008, steps=10)


def paint_star(side, r):
    side.plate(star_points(r, r * 0.5, 5), GOLD, -0.004, 0.02)


def sides(model, half_width, half_depth, z, inset=0.016):
    """The four faces of a carton: front, right, back, left."""
    w, d = half_width - inset, half_depth - inset
    return [
        Side(model, (0, -d, z), (0, -1, 0)),
        Side(model, (w, 0, z), (1, 0, 0)),
        Side(model, (0, d, z), (0, 1, 0)),
        Side(model, (-w, 0, z), (-1, 0, 0)),
    ]


# -------------------------------------------------------------- the boxes
class Box:
    def __init__(self):
        self.body, self.lid = props.Model(), props.Model()
        self.glow, self.spark = props.Model(), props.Model()
        self.hinge = Vector()
        self.tip = Vector()


def build_peony(box):
    """A square red carton with a round bloom of stars."""
    half, top = 0.31, 0.42
    outline = rounded(half, half)
    carton(box.body, outline, 0, top, "holiday_red")
    for side in sides(box.body, half, half, 0.21):
        paint_peony(side, side.roundel(0.135))
    mortars(box.body, box.glow, top - DECK, [(-0.1, -0.1, 0.085), (0.1, -0.1, 0.085), (-0.1, 0.1, 0.085), (0.1, 0.1, 0.085)])
    lid = lid_plate(box.lid, outline, top, "holiday_red")
    centre = Vector((0, 0, lid + 0.2))
    box.lid.blob(centre, (0.105,) * 3, "holiday_red", segments=12, rings=7)
    rows = ((0, 1, "blossom_pink"), (42, 6, CREAM), (80, 9, "blossom_pink"), (118, 7, CREAM))
    for row, (polar, count, role) in enumerate(rows):
        for i in range(count):
            a, p = math.tau * (i + 0.5 * (row % 2)) / count, math.radians(polar)
            out = Vector((math.sin(p) * math.cos(a), math.sin(p) * math.sin(a), math.cos(p)))
            box.lid.lathe(
                centre + out * 0.08,
                [(0.018, 0), (0.05, 0.075), (0.052, 0.092), (0.036, 0.116), (0, 0.126)],
                lambda _r, h, role=role: GOLD if h < 0.03 else role,
                segments=8,
                axis=out,
            )
    box.lid.lathe((0, 0, lid - 0.01), [(0.09, 0), (0.075, 0.03), (0.05, 0.08)], GOLD, segments=14)
    box.hinge = Vector((0, half, top))
    box.tip = fuse(box.body, corner_reach(half, half, 0.07))


def build_willow(box):
    """A tall green carton under a gold weeping willow."""
    half, top = 0.215, 0.56
    outline = rounded(half, half, corner=0.06)
    carton(box.body, outline, 0, top, "evergreen")
    for side in sides(box.body, half, half, 0.215):
        paint_willow(side, side.roundel(0.13))
    mortars(box.body, box.glow, top - DECK, [(0, 0, 0.11)])
    lid = lid_plate(box.lid, outline, top, "evergreen", height=0.07)
    crown = lid + 0.2
    box.lid.lathe(
        (0, 0, lid - 0.01),
        [(0.085, 0), (0.06, 0.05), (0.055, crown - lid - 0.05), (0.075, crown - lid), (0.05, crown - lid + 0.045), (0, crown - lid + 0.06)],
        GOLD,
        segments=12,
    )
    for i in range(10):
        a = math.tau * (i + 0.5) / 10
        out = Vector((math.cos(a), math.sin(a), 0))
        long = i % 2 == 0
        reach, drop = (0.36, 0.36) if long else (0.3, 0.24)
        points = []
        for t in (0, 0.22, 0.45, 0.68, 0.86, 1):
            points.append(
                out * (0.03 + (reach - 0.03) * math.sin(t * math.pi / 2) ** 0.9)
                + UP * (crown + 0.09 * math.sin(min(1, t * 2.2) * math.pi / 2) - (drop + 0.09) * t**2.1)
            )
        box.lid.tube(points, [0.024, 0.026, 0.027, 0.027, 0.027, 0.03], GOLD if long else "petal_yellow", segments=7)
        box.lid.blob(points[-1] - UP * 0.012, (0.036, 0.036, 0.042), "crop_leaf_light" if long else CREAM, segments=8, rings=5)
    box.hinge = Vector((0, half, top))
    box.tip = fuse(box.body, corner_reach(half, half, 0.06))


def build_ring(box):
    """A blue drum under a planet with its ring."""
    radius, top = 0.32, 0.4
    outline = circle(radius)
    carton(box.body, outline, 0, top, "enamel_blue")
    for i in range(6):
        a = math.tau * (i + 0.5) / 6 - math.pi / 4
        out = Vector((math.cos(a), math.sin(a), 0))
        side = Side(box.body, out * (radius - 0.03) + UP * 0.2, out)
        paint_ring(side, side.roundel(0.118))
    mortars(box.body, box.glow, top - DECK, [(0.15 * math.cos(math.tau * i / 5), 0.15 * math.sin(math.tau * i / 5), 0.062) for i in range(5)] + [(0, 0, 0.062)])
    lid = lid_plate(box.lid, outline, top, "enamel_blue")
    centre = Vector((0, 0, lid + 0.17))
    box.lid.lathe((0, 0, lid - 0.01), [(0.12, 0), (0.1, 0.03), (0.06, 0.07)], GOLD, segments=16)
    box.lid.blob(centre, (0.145,) * 3, "halloween_purple", segments=18, rings=10)
    tilt = Vector((0.18, -0.42, 1)).normalized()
    frame = tilt.to_track_quat("Z", "Y").to_matrix()
    steps, tube = 28, 8
    box.lid.rings(
        [
            [
                centre
                + frame
                @ Vector(
                    (
                        (0.262 + 0.046 * math.cos(b)) * math.cos(a),
                        (0.262 + 0.046 * math.cos(b)) * math.sin(a),
                        0.02 * math.sin(b),
                    )
                )
                for b in (math.tau * k / tube for k in range(tube))
            ]
            for a in (math.tau * i / steps for i in range(steps))
        ],
        GOLD,
        closed=True,
    )
    box.hinge = Vector((0, radius, top))
    box.tip = fuse(box.body, radius - 0.016)


def jack(model, centre, radius, colour, tip=None):
    """A star with six sharp arms and eight short ones."""
    centre = Vector(centre)
    model.blob(centre, (radius * 0.36,) * 3, colour, segments=8, rings=5)
    for axis in ((1, 0, 0), (0, 1, 0), (0, 0, 1)):
        for sign in (1, -1):
            out = Vector(axis) * sign
            model.lathe(centre, [(radius * 0.3, radius * 0.1), (radius * 0.13, radius * 0.62), (0, radius)], colour, segments=6, axis=out)
    for sx in (1, -1):
        for sy in (1, -1):
            for sz in (1, -1):
                out = Vector((sx, sy, sz)).normalized()
                model.lathe(centre, [(radius * 0.22, radius * 0.16), (0, radius * 0.66)], tip or colour, segments=5, axis=out)


def build_crackle(box):
    """A low, wide orange carton with a jagged lid and sharp stars."""
    half, top = 0.375, 0.28
    outline = rounded(half, half, corner=0.06)
    carton(box.body, outline, 0, top, "carrot_orange")
    for side in sides(box.body, half, half, 0.135):
        for u in (-0.2, 0.0, 0.2):
            spot = Side(box.body, side.at(u, 0), side.normal)
            if u == 0:
                paint_crackle(spot, spot.roundel(0.092))
            else:
                spot.plate(star_points(0.062, 0.026, 4), "petal_yellow", -0.004, 0.016)
    mortars(box.body, box.glow, top - DECK, [(x, y, 0.07) for x in (-0.18, 0, 0.18) for y in (-0.18, 0, 0.18)])
    lid = lid_plate(box.lid, outline, top, "carrot_orange")
    # A row of teeth hangs over the rim, like the crackle it is named after.
    for side in sides(box.lid, half + OVERHANG, half + OVERHANG, top + 0.03, inset=0.004):
        for i in range(5):
            u = -0.3 + 0.15 * i
            side.plate([(u - 0.075, 0.012), (u, -0.1), (u + 0.075, 0.012)], "petal_yellow", -0.006, 0.016)
    jack(box.lid, (0, 0, lid + 0.19), 0.24, "petal_yellow", "apple_red")
    for x in (-0.245, 0.245):
        for y in (-0.245, 0.245):
            jack(box.lid, (x, y, lid + 0.078), 0.108, CREAM)
    box.hinge = Vector((0, half, top))
    box.tip = fuse(box.body, corner_reach(half, half, 0.06), 0.07)


def build_garden(box):
    """A timber crate with a sunflower, and the garden painted round it."""
    half, depth, top = 0.33, 0.3, 0.4
    outline = rounded(half, depth, corner=0.045)
    carton(box.body, outline, 0, top, "timber_dark")
    painters = (paint_heart, paint_carrot, paint_leaf, paint_tomato)
    faces = sides(box.body, half, depth, 0.2)
    for side, painter, width in zip(faces, painters, (half, depth, half, depth)):
        # Light slats left and right of the label make it a crate.
        for sign in (-1, 1):
            u = sign * (width - 0.085)
            side.plate([(u - 0.034, -0.125), (u + 0.034, -0.125), (u + 0.034, 0.125), (u - 0.034, 0.125)], "timber_light", -0.004, 0.014, ease=0.86)
        painter(side, side.roundel(0.13))
    mortars(box.body, box.glow, top - DECK, [(-0.15, -0.1, 0.07), (0.15, -0.1, 0.07), (0, 0, 0.07), (-0.15, 0.1, 0.07), (0.15, 0.1, 0.07)])
    lid = lid_plate(box.lid, outline, top, "canopy")
    axis = Vector((0.12, -0.62, 0.78)).normalized()
    centre = Vector((0, -0.02, lid + 0.19))
    box.lid.tube([(0, 0.06, lid - 0.01), (0, 0.075, lid + 0.07), (0, 0.04, lid + 0.15)], [0.045, 0.036, 0.036], "crop_leaf", segments=8)
    frame = axis.to_track_quat("Z", "Y").to_matrix()
    for ring, (count, start, length, width, lift, role) in enumerate(
        ((10, 0.085, 0.165, 0.052, -0.012, "petal_yellow_shade"), (10, 0.085, 0.14, 0.05, 0.02, "petal_yellow"))
    ):
        for i in range(count):
            a = math.tau * (i + 0.5 * ring) / count
            out = frame @ Vector((math.cos(a), math.sin(a), 0))
            across = axis.cross(out)
            middle = centre + axis * lift + out * (start + length / 2)
            matrix = Matrix((out, across, axis)).transposed()
            box.lid.blob(middle, (length / 2, width, 0.02), role, segments=8, rings=5, matrix=matrix)
    box.lid.lathe(centre, [(0.0, -0.045), (0.09, -0.04), (0.112, 0.0), (0.108, 0.034), (0.08, 0.055), (0.0, 0.062)], lambda r, h: "crop_leaf" if h < -0.01 else ("conker" if r > 0.07 else "nut_caramel"), segments=16, axis=axis)
    for sign in (-1, 1):
        root = Vector((sign * 0.05, 0.02, lid + 0.005))
        out = Vector((sign, -0.25, 0.35)).normalized()
        across = UP.cross(out).normalized()
        face = out.cross(across)
        matrix = Matrix((out, across, face)).transposed()
        box.lid.blob(root + out * 0.12, (0.13, 0.068, 0.02), "crop_leaf_light", segments=10, rings=5, matrix=matrix)
    box.hinge = Vector((0, depth, top))
    box.tip = fuse(box.body, corner_reach(half, depth, 0.045), angle=-math.atan2(depth, half))


def build_fountain(box):
    """A striped cone on a low blue carton."""
    half, shoulder = 0.33, 0.27
    outline = rounded(half, half)
    carton(box.body, outline, 0, shoulder, "water", open_top=False)
    for side in sides(box.body, half, half, 0.155):
        paint_fountain(side, side.roundel(0.1))
        for sign in (-1, 1):
            Side(box.body, side.at(sign * 0.2, 0), side.normal).disc(0, 0, 0.034, CREAM, -0.004, 0.014, steps=10)
    steps, low, high = 24, shoulder - 0.005, 0.66
    wide, narrow = 0.255, 0.13

    def cone(z):
        return wide + (narrow - wide) * (z - low) / (high - low)

    profile = [(wide + 0.02, low), (wide + 0.026, low + 0.02), (wide + 0.018, low + 0.045)]
    profile += [(cone(z), z) for z in (low + 0.05, 0.4, 0.53, high - 0.045)]
    rim = cone(high)
    profile += [(rim + 0.018, high - 0.04), (rim + 0.018, high - 0.012), (rim + 0.004, high), (rim - 0.03, high), (rim - 0.036, high - 0.05), (0, high - 0.05)]
    def turned(i, z):
        # The stripes lean round the cone, a quarter turn from foot to mouth.
        return math.tau * i / steps + 0.9 * max(0, min(1, (z - low) / (high - low)))

    bands, _caps, _ = box.body.rings(
        [
            [Vector((r * math.cos(turned(i, z)), r * math.sin(turned(i, z)), z)) for i in range(steps)]
            if r
            else [Vector((0, 0, z))]
            for r, z in profile
        ]
    )
    for index, band in enumerate(bands):
        if index in (3, 4, 5):
            for i, face in enumerate(band):
                box.body.paint([face], "water" if (i // 2) % 2 else CREAM)
        else:
            box.body.paint(band, "conker" if index >= len(bands) - 2 else GOLD)
    box.glow.lathe((0, 0, high - 0.046), [(rim - 0.034, 0), (0, 0.004)], "lamp_warm", segments=14)
    # The cap: the tip of the cone, with three drops that spray from it.
    top = high + 0.002
    box.lid.lathe(
        (0, 0, 0),
        [(0, top), (rim + 0.012, top), (rim + 0.024, top + 0.014), (rim + 0.02, top + 0.036), (rim - 0.012, top + 0.045), (0.066, top + 0.13), (0.045, top + 0.165), (0, top + 0.172)],
        lambda _r, z: GOLD if z < top + 0.042 else "water",
        segments=20,
    )
    tip = top + 0.15
    for i in range(6):
        a = math.tau * i / 6 + 0.3
        out = Vector((math.cos(a), math.sin(a), 0))
        reach = 0.15
        points = [out * (0.02 + reach * t) + UP * (tip + 0.15 * math.sin(t * math.pi * 0.62) - 0.02 * t) for t in (0, 0.3, 0.6, 0.85, 1)]
        box.lid.tube(points, [0.022, 0.022, 0.022, 0.022, 0.024], "ice_blue" if i % 2 else CREAM, segments=6)
        box.lid.blob(points[-1] - UP * 0.01, (0.034, 0.034, 0.04), GOLD, segments=8, rings=5)
    box.lid.blob((0, 0, tip + 0.17), (0.045, 0.045, 0.062), GOLD, segments=10, rings=6)
    box.lid.tube([(0, 0, tip), (0, 0, tip + 0.14)], 0.024, CREAM, segments=6)
    box.hinge = Vector((0, rim, high))
    box.tip = fuse(box.body, corner_reach(half, half, 0.07))


def build_finale(box):
    """Two purple tiers under a gold crown, with a clock at midnight."""
    lower, step = rounded(0.385, 0.385, corner=0.06), 0.28
    upper, top = rounded(0.27, 0.27, corner=0.06), 0.55
    carton(box.body, lower, 0, step, "halloween_purple", open_top=False)
    for side in sides(box.body, 0.385, 0.385, 0.152):
        for u, r in ((-0.235, 0.07), (0, 0.088), (0.235, 0.07)):
            paint_star(Side(box.body, side.at(u, -0.004), side.normal), r)
    carton(box.body, upper, step - 0.012, top, "halloween_purple")
    for side in sides(box.body, 0.27, 0.27, step + 0.135):
        paint_midnight(side, side.roundel(0.108))
    mortars(box.body, box.glow, top - DECK, [(0.13 * math.cos(math.tau * i / 6), 0.13 * math.sin(math.tau * i / 6), 0.058) for i in range(6)] + [(0, 0, 0.058)])
    lid = lid_plate(box.lid, upper, top, "holiday_red", height=0.075)
    # The crown: a band whose upper edge climbs to eight points.
    points = 8
    steps = points * 4
    heights = (0.095, 0.13, 0.205, 0.13)

    def band(radius, flare, at):
        return [
            Vector(
                (
                    (radius + flare * heights[i % 4]) * math.cos(math.tau * i / steps),
                    (radius + flare * heights[i % 4]) * math.sin(math.tau * i / steps),
                    lid - 0.006 + at(heights[i % 4]),
                )
            )
            for i in range(steps)
        ]

    base = 0.178
    box.lid.rings(
        [
            band(base, 0, lambda _h: 0),
            band(base + 0.008, 0, lambda _h: 0.03),
            band(base, 0.22, lambda h: h - 0.012),
            band(base - 0.017, 0.22, lambda h: h),
            band(base - 0.036, 0.22, lambda h: h - 0.012),
            band(base - 0.036, 0, lambda _h: 0.0),
        ],
        GOLD,
    )
    box.lid.blob((0, 0, lid + 0.0), (0.142, 0.142, 0.13), "halloween_purple", segments=16, rings=8, floor=lid - 0.004)
    for i in range(points):
        a = math.tau * (i * 4 + 2) / steps
        r = base + 0.22 * heights[2] - 0.017
        box.lid.blob((r * math.cos(a), r * math.sin(a), lid + heights[2] + 0.012), (0.034,) * 3, "holiday_red" if i % 2 else CREAM, segments=8, rings=5)
    # One star stands above it all, the same from the front and the back.
    centre = Vector((0, 0, lid + 0.245))
    box.lid.tube([(0, 0, lid + 0.1), (0, 0, lid + 0.18)], 0.03, GOLD, segments=8)
    outline = star_points(0.125, 0.06, 5)
    turn = Matrix.Rotation(math.radians(45), 3, "Z")
    ring = [centre + turn @ Vector((u, 0, v)) for u, v in outline]
    box.lid.rings([[centre + turn @ Vector((0, -0.05, 0))], ring, [centre + turn @ Vector((0, 0.05, 0))]], "petal_yellow")
    box.hinge = Vector((0, 0.27, top))
    box.tip = fuse(box.body, corner_reach(0.385, 0.385, 0.06))


BOXES = {
    "FireworkBoxPeony": build_peony,
    "FireworkBoxWillow": build_willow,
    "FireworkBoxRing": build_ring,
    "FireworkBoxCrackle": build_crackle,
    "FireworkBoxGarden": build_garden,
    "FireworkBoxFountain": build_fountain,
    "FireworkBoxFinale": build_finale,
}


def paint_material(name):
    material = bpy.data.materials.new(name)
    shader = style.principled(material)
    style.set_surface(material, SATIN)
    colour = material.node_tree.nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "Color"
    material.node_tree.links.new(colour.outputs["Color"], shader.inputs["Base Color"])
    return material


def build(name):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    box = Box()
    BOXES[name](box)
    spark_star(box.spark, 0.085)
    material = paint_material("Material.FireworkBox")
    total = 0
    for suffix, model, origin in (
        ("Body", box.body, Vector()),
        ("Lid", box.lid, box.hinge),
        ("Glow", box.glow, Vector()),
        ("Spark", box.spark, box.tip),
    ):
        mesh = bpy.data.meshes.new(f"{name}_{suffix}")
        mesh.color_attributes.new("Color", "FLOAT_COLOR", "CORNER")
        obj = bpy.data.objects.new(mesh.name, mesh)
        bpy.context.collection.objects.link(obj)
        mesh.materials.append(material)
        if suffix == "Lid":
            low, high = model.bounds()
            for vert in model.bm.verts:
                vert.co -= origin
        else:
            low, high = model.bounds()
        if suffix != "Spark":
            reach = max(abs(value) for value in (low.x, low.y, high.x, high.y))
            if reach > REACH or low.z < -1e-6:
                raise ValueError(f"{mesh.name} reaches {reach:.3f} and starts at {low.z:.4f}")
        total += model.commit(obj)
        obj.location = origin
    print(f"{name}: {total} triangles")
    bpy.ops.wm.save_as_mainfile(
        filepath=str(SCRIPTS.parent / "game-assets" / f"{name}.blend"), compress=True
    )


if __name__ == "__main__":
    chosen = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for entry in chosen or BOXES:
        build(entry)
