"""Bradati farmer (`bearded-farmer`): the farmer with the big beard.

`packages/ui/src/Avatar/assets/bearded-farmer.webp` as a toy figure. The
beard is the silhouette: one big rounded chestnut form over chin, jaw and
the lower cheeks, with a sideburn up each cheek to the hair in front of the
ear. A valley in its top, under the nose, holds a darker moustache of two
tufts and the small smile below it. The red gingham shirt is the colour:
the torso and the sleeves are checked in three tones (red, pink, cream), a
check to every two quads of the mesh, so the `Torso`, `UpperArm_*` and
`Forearm_*` nodes each carry three materials. He wears the gardeners' straw
sun hat far back, a curly fringe under its brim, green bib overalls with
gold buckles and brown wellingtons.

The beard hangs from the head and turns with it; it covers the cheeks, so
the blush is smaller and sits beside the eyes.
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import gardener_parts as G

PREFIX = "BeardedFarmerAvatar_"
PORTRAIT = "bearded-farmer"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    # the gingham shirt: where two red stripes cross, where one crosses cream, cream
    "ShirtRed": ("#e9483a", 0.8),
    "ShirtPink": ("#f58e7c", 0.8),
    "ShirtCream": ("#fbe9d0", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Hair": ("#9c5630", 0.55),
    "Moustache": ("#844526", 0.55),
    "Straw": ("#f4c152", 0.55),
    "StrawLight": ("#f9d470", 0.55),
    "HatBand": ("#379a50", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

GINGHAM = ("ShirtRed", "ShirtPink", "ShirtCream")
ARM = dict(F.ARM, segments=12)  # two segments to a check, six checks round
TORSO = dict(F.TORSO, res=6)  # two cells to a check, three checks to a side


# A gingham check has three tones: where two dark stripes cross, where a
# dark stripe crosses a light one, and where two light ones cross. The
# checks are whole quads of the mesh they are on, so they cost no triangles
# and their edges are the mesh's own.
def gingham_blob(part, tones, res, cell=2, first=0):
    """Recolour a `kit.blob` of `res` cells per cube edge (its faces start
    at `first` in the part) as gingham, `cell` quads to a check. `tones` are
    the (dark, middle, light) materials. The checks run round the body in
    rows, so they meet across the four sides."""
    slots = [part.slot(tone) for tone in tones]
    per = res * res
    for k in range(6 * per):
        face, _ = part.faces[first + k]
        axis = k // per // 2
        a, b = (k % per) // res // cell, (k % per) % res // cell
        if axis == 0:  # the +-X sides: a runs along y, b up z
            col, row = a + 1, b
        elif axis == 1:  # front and back: a runs up z, b along x
            row, col = a, b
        else:  # top and bottom
            col, row = a, b + 1
        part.faces[first + k] = (face, slots[row % 2 + col % 2])


def gingham_lathe(part, tones, segments, rows, cell=2, first=0):
    """Recolour a `kit.lathe` (a limb) as gingham: `rows` gives the check
    row of every band of its profile, and `cell` segments make a column."""
    slots = [part.slot(tone) for tone in tones]
    for band, row in enumerate(rows):
        for j in range(segments):
            k = first + band * segments + j
            face, _ = part.faces[k]
            part.faces[k] = (face, slots[row % 2 + (j // cell) % 2])


def gingham_shirt(fig, tones, segments):
    """Turn the shirt of the figure (the torso of `figure.overalls`, the
    arms of `figure.limbs` with `segments` round) into gingham."""
    gingham_blob(fig.part("Torso"), tones, TORSO["res"])
    for side, _ in F.SIDES:
        # the upper arm's profile runs from the elbow ball up to the shoulder ball
        gingham_lathe(fig.part(f"UpperArm_{side}"), tones, segments, (1, 1, 1, 0, 1, 0, 0, 0))
        # the forearm's from the wrist up to the ball inside the elbow
        gingham_lathe(fig.part(f"Forearm_{side}"), tones, segments, (1, 1, 0, 0, 1, 1))


def beard(fig, mat, c):
    """The beard: one big form over chin, jaw and the lower cheeks, with a
    valley in its top under the nose for the moustache and the mouth, and a
    sideburn up each cheek to the hair in front of the ear."""
    kit = fig.kit

    def valley(local, direction):
        if local.z <= 0.0:
            return local
        dip = 0.56 * math.exp(-(local.x / 0.135) ** 2)
        return Vector((local.x, local.y, local.z * (1.0 - dip)))

    kit.blob(fig.part("Beard", "HeadPivot"), mat, c + Vector((0.0, 0.1, -0.3)), 0.44, (0.3, 0.345),
             (0.185, 0.225), res=5, ex=0.9, ey=0.9, ez=(0.85, 0.9), taper={"z": ("x", 0.08)}, deform=valley)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"BeardSide_{side}", "HeadPivot"), mat, c + Vector((sx * 0.4, 0.11, -0.13)), 0.09,
                 0.15, 0.17, res=2, taper={"z": ("y", -0.25)})


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = F.HEAD_C
    tones = [m[name] for name in GINGHAM]

    F.overalls(fig, m["ShirtRed"], m["Overalls"], m["Pocket"], m["Brass"], m["ShirtCream"], torso=TORSO)
    F.limbs(fig, m["ShirtRed"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"], arm=ARM)
    gingham_shirt(fig, tones, ARM["segments"])

    head = F.head(fig, m["Skin"])
    G.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], blush=(0.31, -0.085),
           blush_size=(0.075, 0.1), nose=0.05, nose_z=-0.05, smile_z=-0.168, smile_dip=0.028, smile_width=0.058)
    beard(fig, m["Hair"], c)
    G.moustache(fig, m["Moustache"], head, c, at=(0.095, -0.108), size=(0.105, 0.05, 0.05), droop=0.32, lift=0.012)

    # hair: the cap behind the ears, a lock in front of each ear down to the
    # sideburn, and a curly fringe of four lumps under the brim
    G.hair_cap(fig, m["Hair"], c, res=4)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"HairSide_{side}", "HeadPivot"), m["Hair"], c + Vector((sx * 0.39, 0.08, 0.14)), 0.11,
                 0.15, 0.13, res=3)
    G.lumps(fig, "HairFringe", m["Hair"],
            [(-0.26, 0.25, c.z + 0.285, 0.12, 0.12, 0.075), (-0.09, 0.3, c.z + 0.31, 0.12, 0.12, 0.075),
             (0.09, 0.3, c.z + 0.31, 0.12, 0.12, 0.075), (0.26, 0.25, c.z + 0.285, 0.12, 0.12, 0.075)])

    F.sun_hat(fig, m["Straw"], m["HatBand"], m["StrawLight"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
