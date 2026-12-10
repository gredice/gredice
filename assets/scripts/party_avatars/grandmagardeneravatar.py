"""Baka vrtlarica (`grandma-gardener`): the grandma in the flowered headscarf.

`packages/ui/src/Avatar/assets/grandma-gardener.webp` as a toy figure. The
headscarf is the silhouette: a burnt-orange kerchief, flat over the crown and
full over the back of the head, its corner hanging in a soft peak down the
nape, scattered with cream flowers (orange hearts) and green leaves, and
tied behind her right ear in a big knot whose two broad tails splay out
beside her cheek and neck. Silver curls come out from under it all round
the face: a low wavy fringe tucked under the scarf's edge and a bunch down
each side to the jaw, in a few big clusters. Round gold-rimmed glasses
whose arms run back into the curls, rosy cheeks, warm tan skin. She wears the gardeners' cream shirt
with its open collar, green bib overalls with gold buckles and brown
wellingtons. No hat: the scarf takes its place.

The scarf and the curls hang from the head and turn with it.
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import outfit_parts as O

PREFIX = "GrandmaGardenerAvatar_"
PORTRAIT = "grandma-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's tan skin, silver curls, red scarf and gold glasses.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#e8a06a", 0.55),
    "Rosy": ("#ee7650", 0.6),
    # silver curls: a warm neutral, never pure grey, and darker than the
    # shirt and the scarf's flowers so they read as hair
    "Hair": ("#d4c8ba", 0.6),
    # burnt orange with cream flowers: a red with white spots is a toadstool
    "Scarf": ("#e06e30", 0.7),
    "ScarfFlower": ("#fbe4c0", 0.7),
    "ScarfHeart": ("#f29a3a", 0.6),
    "ScarfLeaf": ("#379a50", 0.7),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    # buckles and glasses
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

SCARF_C = F.HEAD_C + Vector((0.0, -0.075, 0.06))
# (azimuth from the front toward +X, elevation, turn of the petals): where the scarf's flowers lie
FLOWERS = ((-40, 50, 0.3), (40, 56, 1.1), (-104, 22, 0.0), (112, 30, 0.7), (-160, 62, 0.4), (176, 8, 0.2))
LEAVES = ((0, 66, 1.3), (-74, 52, 0.5), (78, 60, -0.6), (-150, 22, 0.9), (150, 40, -0.3))


def flower(kit, part, mat, heart_part, heart_mat, surface, core, toward, radius, spin=0.0, petals=5, notch=0.46,
           lift=0.022):
    """A flower lying on `surface` where the ray from `core` along `toward`
    meets it: one low dome scalloped into round petals, its edge tucked
    under the surface, and a round heart. 12 triangles to a petal and 18
    for the heart."""
    hit, normal = surface.project(core, core + toward)
    frame = O.surface_frame(hit, normal, (1.0, 0.0, 0.0), spin=spin)

    def on(x, y, height):
        point, n = surface.hit(frame @ Vector((x, y, 0.3)), -normal)
        if point is None:
            point, n = surface.nearest(frame @ Vector((x, y, 0.0)))
        return point + n * height

    count = petals * 4
    verts = [on(0.0, 0.0, lift)]
    for f, height in ((0.6, lift), (1.0, -0.01)):
        for k in range(count):
            a = 2 * math.pi * k / count
            r = f * radius * (1.0 - notch * (0.5 - 0.5 * math.cos(petals * a)) ** 1.5)
            verts.append(on(r * math.cos(a), r * math.sin(a), height))
    faces = []
    for k in range(count):
        n = (k + 1) % count
        faces.append([0, 1 + k, 1 + n])
        faces.append([1 + k, 1 + count + k, 1 + count + n, 1 + n])
    a, b, c = (verts[i] for i in faces[0])
    if (b - a).cross(c - a).dot(normal) < 0:
        faces = [list(reversed(f)) for f in faces]
    part.add(verts, faces, mat)
    kit.pad(heart_part, heart_mat, surface, hit, core, radius * 0.34, radius * 0.34, lift + 0.02, rim=0.0,
            rings=(0.0, 0.7, 1.0), lift=(1.0, 0.82, None), segments=6)


SCARF_TOP = 0.365  # the least that keeps the head's crown (0.40 above its centre) under the cloth


def scarf(fig, m):
    """The kerchief: one soft form, flat over the crown and down over the
    nape, set back so the curls and the face come out in front of it; its
    corner hanging in a peak down the back; flowers and leaves lying on it;
    the knot and two tails behind the right ear."""
    kit = fig.kit
    part = fig.part("Scarf", "HeadPivot")

    def nape(local, direction):
        # the lower edge comes down over the nape, most at the back
        if local.z >= 0.0 or direction.y >= 0.0:
            return local
        return Vector((local.x, local.y, local.z * (1.0 + 0.14 * min(1.0, -direction.y * 1.6))))

    kit.blob(part, m["Scarf"], SCARF_C, 0.5, (0.475, 0.38), (0.37, SCARF_TOP), res=5, ex=0.92, ey=0.92,
             ez=(0.92, 0.8), deform=nape)
    surface = kit.Surface(part)
    # the kerchief's corner: a soft triangle drooping back and down from the back of the head
    O.leaf(kit, fig.part("ScarfPeak", "HeadPivot"), m["Scarf"], Vector((0.02, -0.44, 1.66)),
           Vector((0.05, -0.57, 1.4)), (0.0, -1.0, -0.4), 0.32, 0.11, res=3, point=0.6)
    flowers, hearts, leaves = (fig.part(name, "HeadPivot") for name in ("ScarfFlowers", "ScarfFlowerHearts",
                                                                        "ScarfLeaves"))
    for azimuth, elevation, spin in FLOWERS:
        flower(kit, flowers, m["ScarfFlower"], hearts, m["ScarfHeart"], surface, SCARF_C,
               O.direction(azimuth, elevation), 0.13, spin=spin)
    for azimuth, elevation, spin in LEAVES:
        kit.pad(leaves, m["ScarfLeaf"], surface, SCARF_C + O.direction(azimuth, elevation), SCARF_C, 0.126, 0.066,
                0.016, rim=0.01, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.85, None), segments=8, rotate=spin)

    # the knot stands out past the side curls, and the tails splay from it: one out beside the cheek, one
    # down behind the shoulder, both wider at the tip
    knot = Vector((0.5, -0.15, 1.47))
    kit.blob(fig.part("ScarfKnot", "HeadPivot"), m["Scarf"], knot, 0.13, 0.13, 0.115, res=3)
    tails = fig.part("ScarfTails", "HeadPivot")
    for tip, face in ((Vector((0.7, -0.05, 1.16)), (0.5, 0.8, 0.3)), (Vector((0.58, -0.37, 1.1)), (0.7, -0.5, 0.3))):
        O.leaf(kit, tails, m["Scarf"], knot, tip, face, 0.26, 0.1, point=-0.35)


def curls(fig, mat):
    """Silver curls from under the scarf, in a few clusters of unequal
    lumps that run into each other (equal ones read as a string of beads):
    a low wavy fringe tucked under the scarf's edge, a big one at each
    temple and smaller ones between, and a full bunch down each side, past
    the ear to the jaw."""
    kit, c = fig.kit, F.HEAD_C
    # (x, y, z, rx, ry, rz) from the head's centre: two long waves over the forehead and a bunch at each temple
    O.lumps(kit, fig.part("HairFringe", "HeadPivot"), mat,
            [(x, y, c.z + z, rx, ry, rz) for x, y, z, rx, ry, rz in (
                (-0.13, 0.255, 0.3, 0.19, 0.12, 0.1), (0.13, 0.25, 0.285, 0.16, 0.11, 0.085),
                (-0.32, 0.15, 0.2, 0.15, 0.15, 0.135), (0.31, 0.16, 0.21, 0.135, 0.135, 0.12))], res=3)
    for side, sx in F.SIDES:
        part = fig.part(f"HairSide_{side}", "HeadPivot")
        O.lumps(kit, part, mat, [(0.47, 0.04, c.z - 0.06, 0.155, 0.16, 0.175)], res=3, sx=sx)
        O.lumps(kit, part, mat, [(0.455, 0.03, c.z - 0.28, 0.12), (0.44, -0.13, c.z - 0.18, 0.14)], sx=sx)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])
    # most of the head is under the scarf and the curls
    head = F.head(fig, m["Skin"], shape=dict(F.HEAD, res=7))
    # no brows (the fringe of curls is the brow line), the blush and a small nose clear of the rims, and a
    # small shallow smile: the stroke is already as thin as a part may be
    eyes = O.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], ears=False, blush=(0.35, -0.2),
                  blush_size=(0.11, 0.16), nose=0.042, nose_z=-0.1, smile_z=-0.21, smile_width=0.06,
                  smile_dip=0.02)
    # the rims lie close on the face and short arms run back into the side curls, so they never float
    O.glasses(fig, eyes, m["Brass"], rim=0.134, lift=0.014, arms=F.HEAD_C + Vector((0.45, 0.1, 0.03)))
    scarf(fig, m)
    curls(fig, m["Hair"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
