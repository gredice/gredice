"""Djed vrtlar (`grandpa-gardener`): the old gardener with the white moustache.

`packages/ui/src/Avatar/assets/grandpa-gardener.webp` as a toy figure. The
moustache is the face: two big white tufts from under a bigger nose, out
past the cheeks, with a small smile under them. Silver hair stands out
either side of the head under the brim of the gardeners' straw sun hat (a
big tuft over each ear and a smaller one behind it, a thin fringe at each
temple, the forehead bare between them), with bushy silver brows, bigger
ears and rosy cheeks. He wears the default figure's cream shirt with its
open collar, green bib overalls with gold buckles over a little belly, and
brown wellingtons.
"""

from party_avatars import figure as F
from party_avatars import gardener_parts as G

PREFIX = "GrandpaGardenerAvatar_"
PORTRAIT = "grandpa-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f48a5c", 0.6),
    # silver hair and brows (a warm neutral, never pure grey), a whiter moustache
    "Hair": ("#cdc3ba", 0.6),
    "Moustache": ("#fff8e8", 0.7),
    "Straw": ("#f4c152", 0.55),
    "StrawLight": ("#f9d470", 0.55),
    "HatBand": ("#379a50", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# a little belly under the bib
WAIST = dict(F.WAIST, ry=(0.215, 0.255))


def bushy_brows(fig, mat, head, centre, at, size, slope):
    """A soft tuft of a brow over each eye, its inner end the higher one
    (`slope` is the fall toward the outer end)."""
    for side, sx in F.SIDES:
        hit, normal = head.project(centre, F.on_face(sx * at[0], centre.z + at[1], centre))
        fig.kit.blob(fig.part(f"Brow_{side}", "HeadPivot"), mat, None, size[0], size[1], size[2], res=2,
                     frame=G.surface_frame(hit, normal, (sx * 0.85, 0.0, -slope), lift=size[2] * 0.3))


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = F.HEAD_C

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"], waist=WAIST)
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"])
    G.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], eye_size=(0.2, 0.135), blush=(0.34, -0.085),
           blush_size=(0.1, 0.14), nose=0.062, nose_z=-0.05, ear_size=0.118, ear_at=(0.45, 0.0, -0.04),
           smile_z=-0.232, smile_dip=0.026, smile_width=0.058)
    bushy_brows(fig, m["Hair"], head, c, at=(0.2, 0.205), size=(0.085, 0.042, 0.04), slope=0.22)
    G.moustache(fig, m["Moustache"], head, c, at=(0.12, -0.118), size=(0.158, 0.08, 0.058), droop=0.3,
                lift=0.015, taper=0.34)

    # hair: the cap behind the ears, a big tuft over each ear and one behind
    # it, and a thin fringe at each temple
    G.hair_cap(fig, m["Hair"], c, res=4)
    for side, sx in F.SIDES:
        G.lumps(fig, f"HairSide_{side}", m["Hair"],
                G.mirrored([(0.42, 0.07, c.z + 0.12, 0.13, 0.16, 0.14), (0.47, -0.08, c.z - 0.02, 0.11, 0.14, 0.13)],
                           sx), res=3)
        G.lumps(fig, f"HairFringe_{side}", m["Hair"],
                G.mirrored([(0.33, 0.2, c.z + 0.27, 0.11, 0.12, 0.08)], sx))

    F.sun_hat(fig, m["Straw"], m["HatBand"], m["StrawLight"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
