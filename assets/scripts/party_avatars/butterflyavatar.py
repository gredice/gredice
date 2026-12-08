"""Leptir (`butterfly`): the butterfly of the portraits, flying.

`packages/ui/src/Avatar/assets/butterfly.webp` as a large bug that hovers
(`figure.FLYER_RIG`, kind "flyer"), not a figure on two legs: a round
honey-tan head with the portrait's happy face (ink eyes, short rust brows,
an open smiling mouth), two rust antennae that end in yellow balls, a round
thorax with its nose up, and a plump abdomen of round segments striped
honey and tan that hangs under it. The portrait's four big wings are the
silhouette: a rust border with cream dots round an orange field, a golden
panel in the middle and a turquoise block round its front and inner side.

The wings spread out to each side from the thorax's flanks, and each is
tipped about its span, leading edge down, so its top faces the game camera
in front: there the fore wings frame the face left and right and the hind
wings stand above them. The hind wings are tipped less, so the camera
behind still sees their tops, and so the folded pairs stay apart behind
the body. The head is low, level with the wing roots, so it hides no wing.
Each wing is a closed cushion (the game butterfly's wing lens) whose
colours are rings and sectors of the one mesh, so they meet on shared
edges and both faces carry the pattern; the dots are buttons that stand
through the border, so they show on both faces too. Fore and hind wing of
a side hang from one wing pivot.

The code beats the wing pivots about the bug's long axis (0.4 rad down to
1.0 up from this rest pose) and folds them 1.08 up when the butterfly
perches (`gardenAvatarBugRig.ts`). The fore wing's forward lobe starts
outside the reach of the head, so the wings fold up past it, and the hinges
stand apart, so the two sides never meet over the back. The lowest point
(the tail) hovers 0.32 game units above the ground; perching, 0.3 model
units lower, leaves it 0.11 above the seat.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import bug_parts as B
from party_avatars import figure as F

PREFIX = "ButterflyAvatar_"
PORTRAIT = "butterfly"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True
KIND = "flyer"
WINGS = F.FLYER_WINGS["butterfly"]

# On-screen colour of a sunlit face and roughness, per material role.
COLOURS = {
    "Cream": ("#f6c97c", 0.7),  # head, thorax and abdomen: the portrait's warm honey tan
    "Honey": ("#f6b53c", 0.6),  # abdomen stripes and antenna tips
    "Rust": ("#b9502e", 0.6),  # wing border, antennae, brows and mouth
    "Orange": ("#f6892c", 0.55),
    "Sun": ("#f4b822", 0.55),  # the golden wing panels (any brighter and the tone map bleaches it to peach)
    "Teal": ("#35b890", 0.55),
    "Dot": ("#fbecd0", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# The hover point (the body pivot, in the thorax) and how far the nose
# points up.
HOVER = Vector((0.0, 0.0, 1.1))
PITCH = math.radians(30)
ABDOMEN_PITCH = math.radians(70)  # the abdomen hangs under the thorax, far steeper than it
NECK = Vector((0.0, 0.2, 0.06))
WING_ROOT = Vector((0.14, -0.03, 0.05))
PIVOTS = {
    "BodyPivot": tuple(HOVER),
    "HeadPivot": tuple(NECK),
    "WingPivot_L": (-WING_ROOT.x, WING_ROOT.y, WING_ROOT.z),
    "WingPivot_R": tuple(WING_ROOT),
}

THORAX = dict(rx=0.22, ry=0.23, rz=(0.19, 0.22), ex=0.92, ey=0.92, ez=0.92, res=4)
# Abdomen: plump round segments down its own axis from under the thorax
# (node, colour role, distance down the axis, half width, half length).
ABDOMEN_ROOT = 0.06  # behind the hover point, along the thorax
SEGMENTS = (
    ("Waist", "Honey", 0.14, 0.2, 0.115),
    ("Belly", "Cream", 0.285, 0.192, 0.105),
    ("Hips", "Honey", 0.42, 0.162, 0.1),
    ("Tail", "Cream", 0.535, 0.118, 0.1),
)
HEAD_C = HOVER + Vector((0.0, 0.4, 0.11))
HEAD = dict(rx=0.33, ry=(0.298, 0.306), rz=(0.31, 0.31), ex=0.92, ey=0.94, ez=(0.9, 0.94), res=8,
            taper={"z": ("x", -0.06)})
FACE_TILT = math.radians(16)

# Wings, R side, in the wing plane: a outward from the wing pivot, b
# forward. The plane rises DIHEDRAL toward the tip, and is tipped about its
# span (the outward axis), leading edge down, so the top faces the game
# camera in front: the fore wing by FORE_TILT, the hind wing by less, so
# the folded hind wings of the two sides stay apart behind the body and the
# camera behind still sees their tops.
DIHEDRAL = math.radians(2)
FORE_TILT, HIND_TILT = math.radians(20), math.radians(6)
WING_THICKNESS, WING_EDGE = 0.085, 0.07
FORE = dict(
    outline=[(0.0, 0.02), (0.12, 0.1), (0.25, 0.14), (0.36, 0.23), (0.43, 0.42), (0.52, 0.6), (0.69, 0.665),
             (0.8, 0.52), (0.79, 0.25), (0.73, 0.02), (0.57, -0.115), (0.365, -0.14), (0.16, -0.095)],
    centre=(0.535, 0.21), segments=24, inner=(0.44, 0.68), sector=(40.0, 210.0), dots=(8, 10, 12, 14))
HIND = dict(
    outline=[(0.0, 0.0), (0.18, -0.04), (0.38, -0.057), (0.57, -0.115), (0.7, -0.265), (0.73, -0.495),
             (0.62, -0.71), (0.42, -0.78), (0.24, -0.645), (0.135, -0.38), (0.055, -0.115)],
    centre=(0.42, -0.4), segments=22, inner=(0.44, 0.68), sector=(30.0, 200.0), dots=(7, 9, 11, 13))
HIND_BELOW = 0.035  # the hind wing's plane lies this far under the fore wing's
DOT = (0.036, 0.034)  # a dot's radius in the wing plane and its half thickness


def wing_frame(root, tilt, below=0.0):
    """The R wing's plane at `root`: columns outward, forward and up. The
    plane rises DIHEDRAL toward the tip and `tilt` toward its trailing edge."""
    u = Vector((math.cos(DIHEDRAL), 0.0, math.sin(DIHEDRAL)))
    level = u.cross(Vector((0.0, 1.0, 0.0)))  # the untilted plane's normal
    v = Vector((0.0, 1.0, 0.0)) * math.cos(tilt) - level * math.sin(tilt)
    n = u.cross(v)
    o = root - n * below
    return Matrix(((u.x, v.x, n.x, o.x), (u.y, v.y, n.y, o.y), (u.z, v.z, n.z, o.z), (0.0, 0.0, 0.0, 1.0)))


def cushion(kit, parts, frame, outline, centre, segments, inner, sector, dots, cap=2.6):
    """One wing: a closed cushion over a smooth outline, coloured by rings.

    From the thickest point (`centre`) out: the panel, to `inner[0]` of the
    way to the border; the field, to the border, `WING_EDGE` wide all round;
    the border, over the round rim. Inside `sector` (degrees about the
    centre, 0 = outward, 90 = forward) the field is the accent colour, a
    block from the panel to the border; `inner[1]` is only a ring that keeps
    the cushion round. Both faces get the same colours, and every
    colour gets its own copy of the vertices it shares with its neighbour.
    `parts` maps "panel", "field", "accent", "edge" and "dots" to
    (part, material). `dots` are outline points to put a dot on the border at.
    """
    c = Vector((centre[0], centre[1], 0.0))
    rel = [Vector((p[0] - centre[0], p[1] - centre[1], 0.0)) for p in outline]
    pts = kit._resample_closed(kit._closed_catmull(rel, 4), segments)
    n = len(pts)
    if sum(pts[i].x * pts[(i + 1) % n].y - pts[(i + 1) % n].x * pts[i].y for i in range(n)) < 0:
        pts.reverse()
    half = WING_THICKNESS / 2
    edge = [1.0 - WING_EDGE / p.length for p in pts]

    def height(f):
        return half * max(0.0, 1.0 - min(f, 1.0) ** cap) ** (1.0 / cap)

    verts = []

    def ring(fractions, side):
        ids = []
        for p, f in zip(pts, fractions):
            ids.append(len(verts))
            verts.append(c + Vector((p.x * f, p.y * f, side * height(f))))
        return ids

    def in_sector(j):
        mid = pts[j] + pts[(j + 1) % n]
        angle = math.degrees(math.atan2(mid.y, mid.x)) % 360.0
        return sector[0] <= angle <= sector[1]

    stations = [[inner[0] * e for e in edge], [inner[1] * e for e in edge], edge, [max(0.93, e + 0.07) for e in edge]]
    keys = ["accent", "accent", "edge", "edge"]  # the band outside each station
    faces = []  # (indices, colour key)
    for side in (1.0, -1.0):
        pole = len(verts)
        verts.append(c + Vector((0.0, 0.0, side * half)))
        rings = [ring(fs, side) for fs in stations] + [ring([1.0] * n, 0.0)]
        for j in range(n):
            k = (j + 1) % n
            tri = [pole, rings[0][j], rings[0][k]]
            faces.append((tri if side > 0 else tri[::-1], "panel"))
            for lower, upper, key in zip(rings, rings[1:], keys):
                if key == "accent" and not in_sector(j):
                    key = "field"
                quad = [lower[j], upper[j], upper[k], lower[k]]
                faces.append((quad if side > 0 else quad[::-1], key))
    for key in ("panel", "field", "accent", "edge"):
        part, material = parts[key]
        used = sorted({i for f, owner in faces if owner == key for i in f})
        remap = {i: at for at, i in enumerate(used)}
        part.add([frame @ verts[i] for i in used], [[remap[i] for i in f] for f, owner in faces if owner == key],
                 material)
    part, material = parts["dots"]
    for j in dots:
        p = pts[j % n]
        at = c + p * (1.0 - WING_EDGE * 0.52 / p.length)
        kit.blob(part, material, None, DOT[0], DOT[0], DOT[1], res=2, frame=frame @ Matrix.Translation(at))


def wings(fig):
    kit, m = fig.kit, fig.m
    roles = {"panel": ("WingPanel", "Sun"), "field": ("WingField", "Orange"), "accent": ("WingAccent", "Teal"),
             "edge": ("WingEdge", "Rust"), "dots": ("WingDots", "Dot")}
    root = fig.pivot("WingPivot_R").translation
    right = {key: (fig.part(f"{node}_R", "WingPivot_R"), m[role]) for key, (node, role) in roles.items()}
    cushion(kit, right, wing_frame(root, FORE_TILT), **FORE)
    cushion(kit, right, wing_frame(root, HIND_TILT, HIND_BELOW), **HIND)
    for key, (node, _) in roles.items():
        fig.part(f"{node}_L", "WingPivot_L").extend(B.mirrored(kit, right[key][0]))


def mouth(fig, surface, centre, reach, tilt, material, tongue):
    """The portrait's open smile: a D with its flat edge up, and a tongue."""
    kit = fig.kit

    def d_shape(angle):  # angle 0 is up
        return min(1.0, 0.34 / max(math.cos(angle), 1e-3)) if math.cos(angle) > 0 else 1.0

    at = B.face_point(centre, reach, tilt, 0.0, -0.115)
    kit.pad(fig.part("Mouth", "HeadPivot"), material, surface, at, centre, 0.085, 0.1, 0.008, rim=0.01,
            segments=16, rings=(0.0, 0.75, 1.0), lift=(1.0, 0.8, None), outline=d_shape)
    lip = kit.Surface(fig.part("Mouth"))
    kit.pad(fig.part("Tongue", "HeadPivot"), tongue, lip, B.face_point(centre, reach + 0.3, tilt, 0.0, -0.16),
            B.face_point(centre, reach - 0.2, tilt, 0.0, -0.16), 0.032, 0.052, 0.006, rim=0.006, segments=10,
            rings=(0.0, 0.7, 1.0), lift=(1.0, 0.8, None))


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS, kind=KIND, pivots=PIVOTS)
    m = fig.m
    frame = B.axis_frame(HOVER, PITCH)
    axis = frame.to_3x3() @ Vector((0.0, 1.0, 0.0))

    # body: a round thorax that holds the wing roots, and the abdomen's
    # segments hanging under it
    kit.blob(fig.part("Thorax", "BodyPivot"), m["Cream"], None, frame=frame, **THORAX)
    root = HOVER - axis * ABDOMEN_ROOT
    down = B.axis_frame(root, ABDOMEN_PITCH).to_3x3() @ Vector((0.0, -1.0, 0.0))
    for node, role, along, radius, half in SEGMENTS:
        kit.blob(fig.part(node, "BodyPivot"), m[role], None, radius, half, radius * 0.95, res=4, ex=0.92, ey=0.9,
                 ez=0.92, frame=B.axis_frame(root + down * along, ABDOMEN_PITCH))

    wings(fig)

    kit.blob(fig.part("Head", "HeadPivot"), m["Cream"], HEAD_C, **HEAD)
    head = kit.Surface(fig.part("Head"))
    reach = HEAD["ry"][1] * 0.94
    B.face(fig, head, HEAD_C, reach, m["Ink"], m["Glint"], m["Rosy"], tilt=FACE_TILT, eye=(0.155, 0.04),
           eye_size=(0.2, 0.134), glint_size=0.058, blush=(0.255, -0.09), blush_size=(0.095, 0.135), smile=None,
           brow=m["Rust"], brow_points=((0.11, 0.196), (0.154, 0.21), (0.196, 0.192)))
    mouth(fig, head, HEAD_C, reach, FACE_TILT, m["Rust"], m["Rosy"])
    B.antennae(fig, m["Rust"], m["Honey"], HEAD_C,
               ((0.09, 0.02, 0.2), (0.13, 0.04, 0.36), (0.19, 0.07, 0.48), (0.29, 0.1, 0.54)), ball=0.085)

    fig.finish(party_style)


def poses():
    return F.flyer_poses(PREFIX, WINGS)


def check(kit):
    joints = [("Head", "Thorax"), ("Waist", "Thorax"), ("Belly", "Waist"), ("Hips", "Belly"), ("Tail", "Hips"),
              ("Antenna_L", "Head"), ("Antenna_R", "Head"), ("Antenna_L", "AntennaTip_L"),
              ("Antenna_R", "AntennaTip_R")]
    F.kind_check(kit, PREFIX, KIND, "Thorax", ["WingEdge_L", "WingEdge_R"], ["Tail"], joints, head="Head",
                 wings=WINGS)
    pairs = [(wing, static, None, 0.0) for wing in ("WingEdge_R", "WingField_R", "WingAccent_R", "WingDots_R")
             for static in ("Head", "Waist", "Belly")]
    pairs.append(("WingEdge_R", "Thorax", "WingPivot_R", 0.2))
    B.clearance_report(kit, PREFIX, poses(), pairs, label="wing clearance")
    B.side_report(kit, PREFIX, poses(), ["WingEdge_R", "WingDots_R"])
