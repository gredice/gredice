"""Piece layouts of the three mulch models, as plain data.

`party-pass-terrain.py` turns these pieces into the `MulchWood`,
`MulchCoconut` and `MulchHey` meshes. This file has no Blender imports, so it
also runs on its own and writes a top-down preview of the layouts:

    python3 assets/scripts/mulch_layouts.py /tmp/mulch-layouts.svg

A mulch tile is a low bed in the darker tone with chunky pieces lying on it:
bark chips, coir curls on soft cushions, or bundles of straw. Coordinates are
in tile units: the tile spans -0.5 to 0.5, x to the right and y up in the top
view. Heights are world heights above the ground.

The game draws the bed itself, shaped to the neighbouring tiles
(`entities/raisedBed/mulchPatchGeometry`), and adds the pieces from the
model. On a side with no mulch neighbour the bed stops at 0.39, and every
piece that reaches past `CORE_LIMIT` there is left out. So a layout has two
kinds of pieces:

- core pieces stay inside `CORE_LIMIT` and are always drawn;
- seam pieces reach past it, up to `SEAM_LIMIT`, and fill the strip up to and
  slightly over the tile edge when the neighbour is mulch too.

The game turns the pieces of each tile by its position, so neighbouring tiles
do not repeat (`tile_turns`). Every side therefore needs seam pieces, and no
piece may aim at a corner or line up along a side: over a large bed that
shows as a star or a frame on every tile.
"""

import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import party_style  # noqa: E402

# The bed the game draws under the pieces (`createMulchPatchGeometry`).
BED_TOP = 0.026
BED_HALF_SIZE = 0.39
# Pieces start just under the bed top, so they sit in the bed.
PIECE_FOOT = 0.02
# A piece on an open side may hang over the bed edge by this much, which
# breaks the bed's straight edge up.
CORE_LIMIT = BED_HALF_SIZE + 0.06
# Seam pieces may cross the tile edge a little and lie over the neighbour's.
SEAM_LIMIT = 0.535
# A seam piece is left out as a whole on an open side, so its centre must be
# out here: any closer and it would leave a hole in the bed when it goes.
SEAM_CENTRE_FROM = 0.33
# Tallest allowed piece: props standing on mulch sink in to the block height.
MAX_TOP = 0.06

# Colours as `party_style.screen_to_albedo` takes them: the on-screen colour
# of a sunlit top face. That fit ignores the blue the sky fill adds to a top
# face, which turns a dark warm colour pink in the game, so every tone but
# the shared roles is authored a step warmer than it should look. The
# comments give what the game shows at midday. `bed` is the layer under the
# pieces; `main` is the role colour that `party-pass-terrain.py` lists as
# `mulch_wood`, `mulch_coconut` and `mulch_hay`.
TONES = {
    # Bark chips: warm amber-brown, with darker bark and a few pale cut faces.
    "mulch_wood": {
        "bed": "#a45c15",  # shows about #a4643a
        "main": "#cd8632",  # shows about #ca8954
        "dark": "#bd721d",  # shows about #bb7840
        "light": "#e4a039",  # shows about #dda055
        "pale": "#ecb455",  # shows about #eab56c
    },
    # Coir: rust red-brown, well away from the amber wood and the yellow hay.
    "mulch_coconut": {
        "bed": "#933f0c",  # shows about #934a31
        "main": "#bb5819",  # shows about #b85f3d
        "dark": "#a84b12",  # shows about #a65436
        "light": "#d06f27",  # shows about #cc7449
        "pale": "#e18842",  # shows about #dc8a5e
    },
    # Straw: the seasonal hay role and its shade, over a deeper straw bed.
    "mulch_hay": {
        "bed": "#d29a20",  # shows about #d3a148
        "main": party_style.SEASONAL_ROLES["hay"][0],
        "dark": party_style.SEASONAL_ROLES["hay_shade"][0],
        "light": "#f4d359",  # shows about #f5d56c
        "pale": "#f5d86b",  # shows about #f8dc80
    },
}


def _rotate(u, v, angle):
    cos, sin = math.cos(angle), math.sin(angle)
    return u * cos - v * sin, u * sin + v * cos


def chip(x, y, length, width, angle, top, tone, tilt=0.0, roll=0.0, skew=0.0):
    """A flat chunky chip: a block with two cut corners, rounded over its rim.

    `tilt` and `roll` raise one end and one side, so overlapping chips cross
    instead of lying in one plane. `skew` slants the short ends; its sign
    also picks which pair of corners is cut.
    """
    half_length, half_width = length / 2, width / 2
    cut = min(0.07, half_width * 0.85)
    side = -1 if skew < 0 else 1
    outline = [
        (-half_length + cut, -half_width),
        (half_length, -half_width),
        (half_length, half_width - cut),
        (half_length - cut, half_width),
        (-half_length, half_width),
        (-half_length, -half_width + cut),
    ]
    if side < 0:
        outline = [(u, -v) for u, v in reversed(outline)]
    bevel = min(0.026, half_width * 0.4)
    angle = math.radians(angle)
    foot, crown = [], []
    for u, v in outline:
        u += skew * v / half_width
        fx, fy = _rotate(u, v, angle)
        foot.append((x + fx, y + fy, PIECE_FOOT))
        tu = u * (1 - bevel / half_length)
        tv = v * (1 - bevel / half_width)
        tx, ty = _rotate(tu, tv, angle)
        crown.append(
            (x + tx, y + ty, top + tilt * tu / half_length + roll * tv / half_width)
        )
    count = len(outline)
    faces = [
        (i, (i + 1) % count, count + (i + 1) % count, count + i) for i in range(count)
    ]
    faces.append(tuple(range(count, 2 * count)))
    return {"centre": (x, y), "verts": foot + crown, "faces": faces, "tone": tone}


def strand(points, width, tops, tone):
    """A rounded stalk along `points`, with a ridge at `tops` and blunt ends.

    `tops` is one height, or one per point so a stalk can rise over another.
    """
    if isinstance(tops, (int, float)):
        tops = [tops] * len(points)
    verts = []
    last = len(points) - 1
    for index, (px, py) in enumerate(points):
        ax, ay = points[max(0, index - 1)]
        bx, by = points[min(last, index + 1)]
        length = math.hypot(bx - ax, by - ay)
        tx, ty = (bx - ax) / length, (by - ay) / length
        nx, ny = -ty, tx
        # Pull the ridge in at both ends: the end face slopes like a cut straw.
        pull = width * 0.4 * (1 if index == 0 else -1 if index == last else 0)
        verts.append((px + nx * width / 2, py + ny * width / 2, PIECE_FOOT))
        verts.append((px + tx * pull, py + ty * pull, tops[index]))
        verts.append((px - nx * width / 2, py - ny * width / 2, PIECE_FOOT))
    faces = []
    for index in range(last):
        a, b = index * 3, index * 3 + 3
        faces.append((a, a + 1, b + 1, b))
        faces.append((a + 1, a + 2, b + 2, b + 1))
    faces.append((0, 2, 1))
    faces.append((last * 3, last * 3 + 1, last * 3 + 2))
    centre = (
        sum(point[0] for point in points) / len(points),
        sum(point[1] for point in points) / len(points),
    )
    return {"centre": centre, "verts": verts, "faces": faces, "tone": tone}


def straw(x, y, length, angle, width, top, tone, lift=0.0):
    """A straight stalk centred on (x, y). `lift` raises its far end."""
    angle = math.radians(angle)
    dx, dy = math.cos(angle) * length / 2, math.sin(angle) * length / 2
    return strand(
        [(x - dx, y - dy), (x + dx, y + dy)], width, [top - lift, top + lift], tone
    )


def fibre(x, y, length, heading, bend, width, top, tone, segments=4, lift=0.0):
    """A curved fibre through (x, y): `length` long, turning `bend` degrees.

    `heading` is its direction at the middle. `lift` raises its far end.
    """
    turn = math.radians(bend)
    heading = math.radians(heading)
    radius = length / turn
    centre_x = x - math.sin(heading) * radius
    centre_y = y + math.cos(heading) * radius
    points, tops = [], []
    for index in range(segments + 1):
        along = index / segments - 0.5
        angle = heading - math.pi / 2 + turn * along
        points.append(
            (centre_x + math.cos(angle) * radius, centre_y + math.sin(angle) * radius)
        )
        tops.append(top + lift * along * 2)
    return strand(points, width, tops, tone)


def cushion(x, y, length, width, angle, top, tone, sides=8):
    """A low soft mound: one clump of coir."""
    angle = math.radians(angle)
    verts = [(x, y, top)]
    for index in range(sides):
        turn = math.tau * index / sides
        u, v = _rotate(
            math.cos(turn) * length / 2, math.sin(turn) * width / 2, angle
        )
        verts.append((x + u, y + v, PIECE_FOOT))
    faces = [(0, 1 + index, 1 + (index + 1) % sides) for index in range(sides)]
    return {"centre": (x, y), "verts": verts, "faces": faces, "tone": tone}


def wood_pieces():
    return [
        # Core: big chips, laid in every direction and overlapping. The outer
        # ones hang over the bed edge.
        chip(-0.260, 0.275, 0.33, 0.180, 22, 0.049, "main", tilt=0.004),
        chip(0.070, 0.315, 0.27, 0.165, -28, 0.054, "light", tilt=-0.004, skew=0.02),
        chip(0.305, 0.180, 0.26, 0.160, 72, 0.048, "dark", roll=0.003),
        chip(-0.305, -0.010, 0.27, 0.165, 84, 0.052, "dark", tilt=0.004, skew=-0.02),
        chip(-0.020, 0.045, 0.33, 0.185, -12, 0.053, "pale", tilt=0.003, roll=-0.003),
        chip(0.280, -0.110, 0.28, 0.165, 28, 0.051, "main", tilt=-0.004),
        chip(-0.225, -0.285, 0.29, 0.165, -38, 0.048, "light", roll=0.004),
        chip(0.065, -0.285, 0.31, 0.175, 8, 0.054, "main", tilt=0.004, skew=0.02),
        chip(0.320, -0.330, 0.19, 0.135, 58, 0.050, "pale", tilt=0.003),
        chip(-0.065, -0.135, 0.19, 0.125, 48, 0.045, "dark", tilt=-0.003),
        chip(0.150, 0.130, 0.17, 0.120, -55, 0.046, "main", tilt=0.003, skew=-0.02),
        chip(-0.150, 0.150, 0.16, 0.115, 65, 0.044, "light", tilt=-0.003),
        # Seam: smaller chips along each side, up to and over the tile edge.
        chip(0.445, 0.345, 0.17, 0.110, 78, 0.046, "main", tilt=0.004),
        chip(0.455, 0.030, 0.17, 0.110, -70, 0.050, "light", tilt=-0.003),
        chip(0.445, -0.215, 0.17, 0.105, 62, 0.045, "dark", roll=0.003),
        chip(-0.445, -0.345, 0.17, 0.110, -82, 0.047, "main", tilt=-0.004),
        chip(-0.450, -0.020, 0.17, 0.110, 66, 0.046, "pale", tilt=0.003),
        chip(-0.445, 0.235, 0.17, 0.105, -64, 0.050, "light", roll=-0.003),
        chip(-0.330, 0.450, 0.17, 0.110, 12, 0.045, "dark", tilt=0.004),
        chip(-0.030, 0.455, 0.17, 0.110, -16, 0.049, "main", tilt=-0.003),
        chip(0.235, 0.450, 0.17, 0.105, 20, 0.051, "pale", roll=0.003),
        chip(0.330, -0.450, 0.17, 0.110, -12, 0.046, "light", tilt=-0.004),
        chip(0.020, -0.455, 0.17, 0.110, 14, 0.045, "dark", tilt=0.003),
        chip(-0.245, -0.450, 0.17, 0.105, -22, 0.051, "main", roll=-0.003),
    ]


def coconut_pieces():
    pieces = [
        # Low cushions: soft swells of the mat under the fibres.
        cushion(-0.200, 0.210, 0.40, 0.34, 25, 0.038, "dark"),
        cushion(0.215, 0.190, 0.36, 0.32, 110, 0.039, "dark"),
        cushion(-0.220, -0.210, 0.36, 0.32, 70, 0.039, "dark"),
        cushion(0.205, -0.220, 0.40, 0.34, -10, 0.038, "dark"),
    ]
    # Core: short curled fibres, thick as rope, tangled over the whole bed.
    # Around the edge, every other one points across it instead of along it,
    # so they do not close into a frame.
    for x, y, length, heading, bend, top, tone in (
        (-0.290, 0.300, 0.20, -42, 80, 0.050, "light"),
        (-0.090, 0.325, 0.23, -14, -70, 0.054, "pale"),
        (0.115, 0.300, 0.19, 56, 85, 0.051, "main"),
        (0.300, 0.285, 0.22, -72, -75, 0.055, "light"),
        (-0.300, 0.095, 0.19, 48, -85, 0.055, "pale"),
        (-0.110, 0.120, 0.27, -42, 65, 0.057, "main"),
        (0.100, 0.095, 0.27, 66, -60, 0.053, "light"),
        (0.315, 0.080, 0.23, 98, 80, 0.050, "pale"),
        (-0.310, -0.110, 0.23, -82, 75, 0.051, "main"),
        (-0.095, -0.100, 0.27, 78, 60, 0.054, "pale"),
        (0.120, -0.105, 0.27, -34, -70, 0.057, "light"),
        (0.300, -0.130, 0.19, 126, -85, 0.054, "main"),
        (-0.295, -0.300, 0.22, -24, -75, 0.055, "light"),
        (-0.080, -0.300, 0.19, -42, 85, 0.050, "main"),
        (0.125, -0.325, 0.23, -12, -70, 0.053, "pale"),
        (0.295, -0.295, 0.20, 32, 80, 0.051, "light"),
    ):
        pieces.append(
            fibre(x, y, length, heading, bend, 0.076, top, tone, segments=3)
        )
    # Seam: shorter fibres over each side, no two sides alike.
    for x, y, length, heading, bend, top, tone in (
        (0.450, 0.330, 0.20, 100, 85, 0.052, "pale"),
        (0.442, 0.050, 0.20, 72, -90, 0.049, "main"),
        (0.450, -0.230, 0.20, 106, 85, 0.053, "light"),
        (-0.450, -0.340, 0.20, 78, -85, 0.049, "light"),
        (-0.445, -0.060, 0.20, 104, 90, 0.053, "pale"),
        (-0.450, 0.220, 0.20, 76, -85, 0.051, "main"),
        (-0.330, 0.450, 0.20, 10, 85, 0.049, "main"),
        (-0.050, 0.455, 0.20, -16, -90, 0.053, "light"),
        (0.230, 0.447, 0.20, 14, 85, 0.051, "pale"),
        (0.340, -0.450, 0.20, -12, -85, 0.053, "pale"),
        (0.060, -0.455, 0.20, 16, 90, 0.049, "light"),
        (-0.220, -0.447, 0.20, -14, -85, 0.051, "main"),
    ):
        pieces.append(
            fibre(x, y, length, heading, bend, 0.072, top, tone, segments=2)
        )
    return pieces


def bundle(x, y, length, angle, count, top, tones, lift=0.003, fan=5.0):
    """Straws lying side by side, a little fanned and staggered."""
    straws = []
    across = math.radians(angle + 90)
    for index in range(count):
        offset = (index - (count - 1) / 2) * 0.066
        slide = ((index * 7) % 3 - 1) * 0.03
        along = math.radians(angle)
        straws.append(
            straw(
                x + math.cos(across) * offset + math.cos(along) * slide,
                y + math.sin(across) * offset + math.sin(along) * slide,
                length * (1 - 0.08 * ((index * 5) % 3)),
                angle + (index - (count - 1) / 2) * fan,
                0.068,
                top + 0.0015 * ((index * 3) % 2),
                tones[index % len(tones)],
                lift=lift if index % 2 == 0 else -lift,
            )
        )
    return straws


def hay_pieces():
    pieces = []
    # Core: bundles laid across each other, lower ones first.
    pieces += bundle(-0.205, 0.215, 0.36, 12, 3, 0.043, ("main", "dark", "light"))
    pieces += bundle(0.215, -0.205, 0.36, 24, 3, 0.043, ("dark", "main", "pale"))
    pieces += bundle(0.205, 0.205, 0.36, -62, 3, 0.048, ("light", "main", "dark"))
    pieces += bundle(-0.215, -0.205, 0.36, -52, 3, 0.048, ("main", "pale", "dark"))
    pieces += bundle(0.000, 0.000, 0.42, 74, 3, 0.053, ("pale", "light", "main"))
    # Loose straws in the gaps between the bundles. They point every which
    # way: four alike around the middle would frame it like a box.
    pieces += [
        straw(0.020, 0.335, 0.24, 38, 0.066, 0.046, "light", lift=0.002),
        straw(0.320, 0.010, 0.23, 14, 0.066, 0.051, "main", lift=-0.002),
        straw(-0.030, -0.330, 0.24, -52, 0.066, 0.046, "pale", lift=0.002),
        straw(-0.325, -0.015, 0.23, 72, 0.066, 0.051, "light", lift=-0.002),
    ]
    # Seam: pairs of straws lying over each side, no two sides alike.
    for x, y, length, angle, top, tones in (
        (0.425, 0.225, 0.25, 62, 0.045, ("main", "light")),
        (0.405, -0.190, 0.24, 118, 0.049, ("pale", "dark")),
        (-0.425, -0.235, 0.25, 68, 0.049, ("dark", "pale")),
        (-0.430, 0.180, 0.24, 112, 0.045, ("main", "light")),
        (-0.225, 0.425, 0.25, 152, 0.046, ("pale", "main")),
        (0.190, 0.422, 0.24, 28, 0.048, ("dark", "light")),
        (0.235, -0.425, 0.25, 158, 0.048, ("light", "dark")),
        (-0.180, -0.418, 0.24, 22, 0.045, ("main", "pale")),
    ):
        pieces += bundle(x, y, length, angle, 2, top, tones, lift=0.002)
    # One straw over the middle of each side, between the pairs.
    pieces += [
        straw(0.452, 0.015, 0.21, 72, 0.066, 0.052, "pale", lift=0.002),
        straw(-0.448, -0.020, 0.21, 112, 0.066, 0.047, "main", lift=-0.002),
        straw(-0.015, 0.450, 0.21, 164, 0.066, 0.052, "dark", lift=0.002),
        straw(0.020, -0.452, 0.21, 22, 0.066, 0.047, "light", lift=-0.002),
    ]
    # A pair of straws across each corner, each at its own angle. Straw tiles
    # are turned half round like a chessboard (see `tile_turns`), so where
    # four tiles meet, the four different corners come together and their
    # pairs cross into a heap.
    for x, y, angle, top, tones in (
        (0.405, 0.405, 128, 0.051, ("light", "main")),
        (-0.410, 0.400, 18, 0.047, ("main", "pale")),
        (-0.415, -0.405, 152, 0.049, ("pale", "dark")),
        (0.400, -0.395, 74, 0.053, ("dark", "light")),
    ):
        pieces += bundle(x, y, 0.19, angle, 2, top, tones, lift=0.002)
    return pieces


LAYOUTS = {
    "mulch_wood": wood_pieces,
    "mulch_coconut": coconut_pieces,
    "mulch_hay": hay_pieces,
}


def piece_extent(piece):
    """Half-size of the centred square that contains the piece."""
    return max(max(abs(x), abs(y)) for x, y, _ in piece["verts"])


def piece_triangles(piece):
    return sum(len(face) - 2 for face in piece["faces"])


def is_seam_piece(piece):
    return piece_extent(piece) > CORE_LIMIT


def check_layout(role):
    """Raises if a piece breaks the limits; returns (core, seam, triangles)."""
    pieces = LAYOUTS[role]()
    problems = []
    for index, piece in enumerate(pieces):
        extent = piece_extent(piece)
        top = max(z for _, _, z in piece["verts"])
        centre_x, centre_y = piece["centre"]
        where = f"{role} piece {index} at ({centre_x:.3f}, {centre_y:.3f})"
        if extent > SEAM_LIMIT:
            problems.append(f"{where} reaches {extent:.3f}")
        if top > MAX_TOP:
            problems.append(f"{where} is {top:.3f} tall")
        if piece["tone"] not in TONES[role]:
            problems.append(f"{where} has no tone {piece['tone']}")
        if is_seam_piece(piece) and max(abs(centre_x), abs(centre_y)) < SEAM_CENTRE_FROM:
            problems.append(
                f"{where} reaches {extent:.3f}: pull it inside the core or"
                " move it out to the seam"
            )
    if problems:
        raise ValueError("\n".join(problems))
    seam = sum(1 for piece in pieces if is_seam_piece(piece))
    return len(pieces) - seam, seam, sum(piece_triangles(piece) for piece in pieces)


# ----------------------------------------------------------------- preview
def _shade(hex_value, normal_z, side):
    channels = [int(hex_value[i : i + 2], 16) for i in (1, 3, 5)]
    light = 0.72 + 0.28 * normal_z + 0.10 * side
    return "#" + "".join(f"{round(min(255, c * light)):02x}" for c in channels)


def _face_normal(points):
    (ax, ay, az), (bx, by, bz), (cx, cy, cz) = points[0], points[1], points[2]
    ux, uy, uz = bx - ax, by - ay, bz - az
    vx, vy, vz = cx - ax, cy - ay, cz - az
    normal = (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)
    length = math.sqrt(sum(value * value for value in normal)) or 1.0
    normal = [value / length for value in normal]
    return normal if normal[2] >= 0 else [-value for value in normal]


def _draw_tile(role, origin_x, origin_y, size, turns=0, seams=True, bed_half=0.5):
    """SVG for one tile, `turns` quarter turns round, at `size` pixels."""
    tones = TONES[role]

    def place(x, y):
        for _ in range(turns % 4):
            x, y = -y, x
        return origin_x + (x + 0.5) * size, origin_y + (0.5 - y) * size

    left = origin_x + (0.5 - bed_half) * size
    top = origin_y + (0.5 - bed_half) * size
    radius = 0.15 * size if bed_half < 0.5 else 0
    parts = [
        f'<rect x="{left:.1f}" y="{top:.1f}" width="{2 * bed_half * size:.1f}"'
        f' height="{2 * bed_half * size:.1f}" rx="{radius:.1f}"'
        f' fill="{tones["bed"]}"/>'
    ]
    faces = []
    for piece in LAYOUTS[role]():
        if not seams and is_seam_piece(piece):
            continue
        for face in piece["faces"]:
            points = [piece["verts"][index] for index in face]
            normal = _face_normal(points)
            height = sum(point[2] for point in points) / len(points)
            faces.append((height, points, normal, tones[piece["tone"]]))
    for _, points, normal, tone in sorted(faces, key=lambda face: face[0]):
        path = " ".join(
            "{:.1f},{:.1f}".format(*place(x, y)) for x, y, _ in points
        )
        side = -normal[0] * 0.7 + normal[1] * 0.7
        parts.append(
            f'<polygon points="{path}" fill="{_shade(tone, normal[2], side)}"/>'
        )
    return parts


def write_preview(path, size=300):
    """Each mulch: alone, a connected tile, and a 3x3 bed with turned tiles."""
    gap = 30
    width = gap + (size + gap) * 2 + size * 3 + gap
    height = gap + (size * 3 + gap) * len(LAYOUTS)
    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}">',
        f'<rect width="{width}" height="{height}" fill="#7bd03a"/>',
    ]
    for row, role in enumerate(LAYOUTS):
        y = gap + row * (size * 3 + gap)
        parts += _draw_tile(role, gap, y, size, seams=False, bed_half=BED_HALF_SIZE)
        parts += _draw_tile(role, gap + size + gap, y, size)
        left = gap + (size + gap) * 2
        for tile_x in range(3):
            for tile_y in range(3):
                parts += _draw_tile(
                    role,
                    left + tile_x * size,
                    y + tile_y * size,
                    size,
                    turns=tile_turns(role, tile_x, tile_y),
                )
    parts.append("</svg>")
    with open(path, "w", encoding="utf-8") as file:
        file.write("\n".join(parts))


def tile_turns(role, x, y):
    """The quarter turns the game gives the tile at (x, y), as
    `getMulchPatchPieceTurns` in `mulchPatchGeometry.ts`: quarter turns
    between neighbours for chips and coir, half turns for straw."""
    return 2 * ((x + y) % 2) if role == "mulch_hay" else (x + 3 * y) % 4


if __name__ == "__main__":
    for name in LAYOUTS:
        try:
            core, seam, triangles = check_layout(name)
        except ValueError as error:
            print(error)
            continue
        print(f"{name}: {core} core + {seam} seam pieces, {triangles} triangles")
    if len(sys.argv) > 1:
        write_preview(sys.argv[1])
        print(f"wrote {sys.argv[1]}")
