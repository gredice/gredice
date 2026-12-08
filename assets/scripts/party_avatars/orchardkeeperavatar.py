"""Voćarka (`orchard-keeper`): the orchard keeper with the apple on her hat.

`packages/ui/src/Avatar/assets/orchard-keeper.webp` as a toy figure. Two
things carry her: a red apple with a stem and a leaf on the band of the
gardeners' straw sun hat, at her right front, and long dark curly hair, big
round curls from the temples down either side of the face to the shoulders
and along the bottom of the hair down her back, as wide as the hat's brim.
She has warm brown skin, a light green shirt with an open collar, green bib
overalls with gold buckles and brown wellingtons.

The hair hangs from the head and turns with it; its lowest curls rest just
above the shoulders, clear of the arms. It hides the ears, so she has none.
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import gardener_parts as G

PREFIX = "OrchardKeeperAvatar_"
PORTRAIT = "orchard-keeper"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Shirt": ("#c2e090", 0.8),  # light green
    "Collar": ("#daefb2", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#c98656", 0.55),  # warm brown
    "Rosy": ("#e0714c", 0.6),
    "Hair": ("#7c4330", 0.55),  # dark brown, a dark accent as on the animals
    "Straw": ("#f4c152", 0.55),
    "StrawLight": ("#f9d470", 0.55),
    "HatBand": ("#379a50", 0.55),
    "Apple": ("#ec3c3a", 0.3),
    "AppleLeaf": ("#5fc93a", 0.5),
    "AppleStem": ("#8f5530", 0.6),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# The curls of her right side as (x, y, z, radius); the left side mirrors
# them: from the temple down in front of the ear to the shoulder.
SIDE_CURLS = ((0.4, 0.13, 1.9, 0.125), (0.475, 0.06, 1.74, 0.14), (0.485, 0.11, 1.565, 0.145),
              (0.46, 0.05, 1.39, 0.135))
# along the bottom of the hair at the back, from the middle out
BACK_CURLS = ((0.0, -0.44, 1.37, 0.155), (0.26, -0.39, 1.43, 0.14), (0.43, -0.2, 1.39, 0.145))
# Her head is the gardener's with fewer cells: hair and hat hide all of it but the face.
HEAD = dict(F.HEAD, res=7)


def hair(fig, mat, c):
    """Long curly hair: a cap that falls down the back, big round curls
    down each side and along its bottom, and three curls of a fringe under
    the brim."""
    G.hair_cap(fig, mat, c, scale=1.03, drop=0.08, res=4)
    for side, sx in F.SIDES:
        G.lumps(fig, f"HairSide_{side}", mat, G.mirrored(SIDE_CURLS, sx), res=3, soft=1.0)
    back = list(BACK_CURLS) + [spot for spot in G.mirrored(BACK_CURLS, -1.0) if spot[0] != 0.0]
    G.lumps(fig, "HairBack", mat, back, res=3, soft=1.0)
    G.lumps(fig, "HairFringe", mat,
            [(-0.2, 0.27, c.z + 0.3, 0.12, 0.12, 0.085), (0.0, 0.31, c.z + 0.325, 0.12, 0.12, 0.08),
             (0.2, 0.27, c.z + 0.3, 0.12, 0.12, 0.085)])


def apple(fig, hat, red, leaf, stem):
    """The apple on the hat band, at her right front: it sits on the brim
    against the band, with a short stem and a leaf."""
    kit = fig.kit
    angle = math.radians(52)  # round the hat from its +X toward the front
    out = Vector((math.cos(angle), math.sin(angle), 0.0))
    centre = hat @ (out * 0.415 + Vector((0.0, 0.0, 0.1)))
    up = (hat.to_3x3() @ (Vector((0.0, 0.0, 1.0)) + out * 0.35)).normalized()
    kit.blob(fig.part("Apple", "HeadPivot"), red, None, 0.108, 0.108, 0.098, res=3,
             frame=kit.frame_from(centre, up, (0.0, 1.0, 0.0)), ez=(0.85, 0.9))
    top = centre + up * 0.085
    kit.capsule(fig.part("AppleStem", "HeadPivot"), stem, top, 0.024, top + up * 0.065 + Vector((0.01, 0.0, 0.0)),
                0.024, segments=6, arc=2)
    G.tuft(kit, fig.part("AppleLeaf", "HeadPivot"), leaf, top + up * 0.02,
           top + up * 0.07 + Vector((0.13, 0.03, 0.02)), 0.1, 0.05, face=up, point=0.5)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = F.HEAD_C

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"], shape=HEAD)
    G.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], brow=m["Hair"], ears=False, blush=(0.31, -0.125),
           blush_size=(0.1, 0.14))
    hair(fig, m["Hair"], c)

    hat = F.sun_hat(fig, m["Straw"], m["HatBand"], m["StrawLight"])
    apple(fig, hat, m["Apple"], m["AppleLeaf"], m["AppleStem"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
