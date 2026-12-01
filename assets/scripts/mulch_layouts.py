"""Piece layouts of the three mulch models, as plain data.

`party-pass-terrain.py` turns these pieces into the `MulchWood`,
`MulchCoconut` and `MulchHey` meshes. This file has no Blender imports, so it
also runs on its own and writes a top-down preview of the layouts:

    python3 assets/scripts/mulch_layouts.py /tmp/mulch-layouts.svg

A mulch tile is a low bed in the darker tone with pieces lying on it: chunky
bark chips, shaggy locks of coir on soft cushions, or a dense thatch of fine
straw. Coordinates are in tile units: the tile spans -0.5 to 0.5, x to the
right and y up in the top view. Heights are world heights above the ground.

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
# the shared roles is authored a step warmer than it should look. A
# comment gives what the game shows at midday, where that was measured.
# `bed` is the layer under the pieces; `main` is the role colour that
# `party-pass-terrain.py` lists as `mulch_wood`, `mulch_coconut` and
# `mulch_hay`.
TONES = {
    # Bark chips: warm amber-brown, with darker bark and a few pale cut faces.
    "mulch_wood": {
        "bed": "#a45c15",  # shows about #a4643a
        "main": "#cd8632",  # shows about #ca8954
        "dark": "#bd721d",  # shows about #bb7840
        "light": "#e4a039",  # shows about #dda055
        "pale": "#ecb455",  # shows about #eab56c
    },
    # Coir: chestnut brown, redder and deeper than the amber wood and well
    # away from the yellow hay. No salmon or pink: light curls in those tones
    # read as worms.
    "mulch_coconut": {
        "bed": "#94430f",
        "main": "#be601f",
        "dark": "#a85016",
        "light": "#d07829",
        "pale": "#e09240",
    },
    # Straw: the seasonal hay role with a deeper shade and paler dry
    # stalks, over a deep bed that shows as depth between them. The stalks
    # are flat and all take the same light, so the tones are set wider apart
    # than on chunky pieces: they carry the texture alone.
    "mulch_hay": {
        "bed": "#bf851a",
        "main": party_style.SEASONAL_ROLES["hay"][0],
        "dark": "#d6a23c",
        "light": "#f5d866",
        "pale": "#f9e9a4",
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


def tuft(x, y, heading, lengths, spread, top, tone, width=0.052, base=0.05):
    """A lock of coir: tapered fibres that fan out from one root.

    `lengths` has one entry per fibre and `spread` is the fan's full angle
    around `heading`. The roots sit side by side over `base`, so the lock
    is broad where it starts and ends in loose points. Each fibre is a
    ridge that runs down to its tip.
    """
    count = len(lengths)
    across = math.radians(heading + 90)
    verts, faces = [], []
    for index, length in enumerate(lengths):
        along = index / (count - 1) - 0.5 if count > 1 else 0.0
        angle = math.radians(heading + spread * along)
        dx, dy = math.cos(angle), math.sin(angle)
        root_x = x + math.cos(across) * along * base
        root_y = y + math.sin(across) * along * base
        first = len(verts)
        verts += [
            (root_x - dy * width / 2, root_y + dx * width / 2, PIECE_FOOT),
            (root_x + dx * width * 0.4, root_y + dy * width * 0.4, top),
            (root_x + dy * width / 2, root_y - dx * width / 2, PIECE_FOOT),
            (root_x + dx * length, root_y + dy * length, BED_TOP + 0.004),
        ]
        faces += [
            (first, first + 1, first + 3),
            (first + 1, first + 2, first + 3),
            (first, first + 2, first + 1),
        ]
    xs = [vert[0] for vert in verts]
    ys = [vert[1] for vert in verts]
    centre = ((min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2)
    return {"centre": centre, "verts": verts, "faces": faces, "tone": tone}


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


def scatter(seed):
    """A repeatable stream of numbers from 0 to 1, the same on every machine."""
    state = seed

    def draw():
        nonlocal state
        state = (state * 1103515245 + 12345) % 2147483648
        return state / 2147483648

    return draw


def settle(make, x, y, limit, keep_out=0.0):
    """The piece `make(x, y)` builds, pulled toward the tile's middle until
    it reaches no further than `limit`. A seam piece stops at `keep_out`."""
    for _ in range(40):
        piece = make(x, y)
        if piece_extent(piece) <= limit or max(abs(x), abs(y)) <= keep_out:
            return piece
        x, y = x * 0.985, y * 0.985
    return piece


def stalk(x, y, length, angle, width, top, tone, lift=0.0, lean=0.0):
    """A fine straw centred on (x, y): a thin flat blade lying on the others.
    `lift` raises its far end and `lean` one long edge, so stalks that
    cross do not lie in one plane and each catches the light its own way."""
    angle = math.radians(angle)
    dx, dy = math.cos(angle) * length / 2, math.sin(angle) * length / 2
    nx, ny = -math.sin(angle) * width / 2, math.cos(angle) * width / 2
    verts = [
        (x - dx + nx, y - dy + ny, top - lift + lean),
        (x - dx - nx, y - dy - ny, top - lift - lean),
        (x + dx - nx, y + dy - ny, top + lift - lean),
        (x + dx + nx, y + dy + ny, top + lift + lean),
    ]
    return {"centre": (x, y), "verts": verts, "faces": [(0, 1, 2, 3)], "tone": tone}


def drift_tone(x, y, draw, tones, drifts, share=0.6):
    """A tone for the piece at (x, y). Pieces near the same drift mostly
    share its tone, so the litter shows broad soft patches of tone, like a
    painted texture, instead of an even speckle."""
    nearest = min(
        range(len(drifts)),
        key=lambda index: (x - drifts[index][0]) ** 2 + (y - drifts[index][1]) ** 2,
    )
    pick = draw()
    if draw() < share:
        return tones[nearest % len(tones)]
    return tones[int(pick * len(tones)) % len(tones)]


# Centres of the tone drifts: a loose ring off the tile's middle, sides and
# diagonals.
DRIFTS = (
    (-0.30, 0.24),
    (0.08, 0.34),
    (0.36, 0.08),
    (-0.10, 0.02),
    (-0.36, -0.14),
    (0.22, -0.20),
    (-0.08, -0.38),
)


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


# Coir locks turn around this point, off the tile's middle, like the hair
# on a coconut shell. Tiles are turned a quarter between neighbours, so a
# bed shows whorls and no two neighbours comb the same way.
COIR_WHORL = (0.07, -0.05)


def coir_heading(x, y, draw, wobble=50):
    """Along the whorl at (x, y), with some wobble."""
    around = math.degrees(math.atan2(y - COIR_WHORL[1], x - COIR_WHORL[0]))
    return around + 100 + (draw() - 0.5) * wobble


def coconut_pieces():
    draw = scatter(11)
    tones = ("main", "light", "pale", "dark", "light", "main", "pale")
    pieces = [
        # Low cushions: soft swells of the mat under the locks.
        cushion(-0.200, 0.210, 0.40, 0.34, 25, 0.034, "dark", sides=6),
        cushion(0.215, 0.190, 0.36, 0.32, 110, 0.035, "dark", sides=6),
        cushion(-0.220, -0.210, 0.36, 0.32, 70, 0.035, "dark", sides=6),
        cushion(0.205, -0.220, 0.40, 0.34, -10, 0.034, "dark", sides=6),
    ]
    # Core: shaggy locks combed around the whorl and laid over each other
    # like fur, each a brush of four fibres that ends in loose points.
    index = 0
    for row in range(5):
        for column in range(4):
            x = -0.30 + column * 0.20 + (row % 2) * 0.07 + (draw() - 0.5) * 0.06
            y = -0.32 + row * 0.16 + (draw() - 0.5) * 0.06
            heading = coir_heading(x, y, draw)
            reach = 0.22 + draw() * 0.07
            lengths = (
                (reach * 0.62, reach, reach * 0.86, reach * 0.55),
                (reach * 0.8, reach * 0.94, reach, reach * 0.66),
                (reach * 0.55, reach * 0.9, reach),
            )[index % 3]
            top = 0.047 + ((index * 5) % 4) * 0.0035
            tone = tones[(index * 3 + row) % len(tones)]
            index += 1
            pieces.append(
                settle(
                    lambda px, py: tuft(
                        px, py, heading, lengths, 38, top, tone,
                        width=0.075, base=0.07,
                    ),
                    x - math.cos(math.radians(heading)) * reach * 0.45,
                    y - math.sin(math.radians(heading)) * reach * 0.45,
                    CORE_LIMIT,
                )
            )
    # Seam: three shorter locks over each side, no two sides alike, combed
    # the same way so the fur runs on over the tile edge.
    for side in range(4):
        for step in range(3):
            along = -0.31 + step * 0.31 + (draw() - 0.5) * 0.10
            out = 0.43 + draw() * 0.03
            x, y = ((out, along), (-along, out), (-out, -along), (along, -out))[side]
            heading = coir_heading(x, y, draw, wobble=30)
            reach = 0.15 + draw() * 0.03
            lengths = (reach * 0.8, reach, reach * 0.85)
            top = 0.048 + ((index * 5) % 4) * 0.003
            tone = tones[(index * 3 + side) % len(tones)]
            index += 1
            pieces.append(
                settle(
                    lambda px, py: tuft(
                        px, py, heading, lengths, 34, top, tone,
                        width=0.07, base=0.05,
                    ),
                    x - math.cos(math.radians(heading)) * reach * 0.45,
                    y - math.sin(math.radians(heading)) * reach * 0.45,
                    SEAM_LIMIT,
                    keep_out=0.40,
                )
            )
    return pieces


# A straw is thin against its length, eight times and more: short thick
# ones read as chips of potato, not as straw.
STALK_WIDTH = 0.034
# Straw lies combed: most stalks run within a few degrees of this, off the
# tile's sides and its diagonals. Straw tiles are turned half round between
# neighbours (see `tile_turns`), which keeps the direction, so a bed is
# combed one way from end to end.
STRAW_COMB = 24.0


def trimmed_stalk(x, y, length, angle, top, tone, lift, lean):
    """A stalk cut short enough to lie on the tile: inside the core if its
    middle is there, or over the seam if it lies out at a side."""
    for _ in range(40):
        piece = stalk(x, y, length, angle, STALK_WIDTH, top, tone, lift=lift, lean=lean)
        seam = max(abs(x), abs(y)) >= SEAM_CENTRE_FROM + 0.01
        if piece_extent(piece) <= (SEAM_LIMIT if seam else CORE_LIMIT):
            break
        length *= 0.96
    return piece


def hay_pieces():
    draw = scatter(13)
    tones = ("main", "light", "dark", "pale", "main", "light", "dark")
    pieces = []
    # A thatch of fine straw on a loose grid over the whole tile. Three
    # stalks in four lie close to the comb, the rest fall across it.
    index = 0
    for row in range(15):
        for column in range(12):
            x = -0.46 + column * 0.084 + (row % 2) * 0.04 + (draw() - 0.5) * 0.07
            y = -0.46 + row * 0.066 + (draw() - 0.5) * 0.05
            angle = STRAW_COMB + (draw() - 0.5) * (36 if index % 4 else 130)
            length = 0.24 + draw() * 0.28
            top = 0.034 + draw() * 0.016
            lift = (draw() - 0.5) * 0.006
            lean = (draw() - 0.5) * 0.003
            tone = drift_tone(x, y, draw, tones, DRIFTS, share=0.4)
            index += 1
            pieces.append(
                trimmed_stalk(
                    min(0.46, max(-0.46, x)),
                    min(0.46, max(-0.46, y)),
                    length, angle, top, tone, lift, lean,
                )
            )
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
