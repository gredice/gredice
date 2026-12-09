"""Rabbit (`rabbit`): the cream rabbit in the gardener's sun hat.

`packages/ui/src/Avatar/assets/rabbit.webp` as a toy figure on the
gardeners' rig. The ears are the silhouette: two tall slender leaf ears in
warm beige cream with pink linings stand up through the brim of the straw
sun hat, one each side of its crown, splayed into a V like the garden
rabbit's and turned a little outward, so they keep a face toward the
camera from the side as well. The hat is the gardeners' (straw, a broad
green band) with a low crown and a brim small enough to leave most of each
ear in view; the rabbit's head is a little lower and flatter on top than
the gardeners', since the figure may be no taller than the others. The
face is the garden rabbit's: two cheek puffs, paler than the fur, with a
pink nose and a small mouth on their front just under it, big pink blush
and short mid-brown brows. The body is the gardeners': the cream
shirt with its open collar, green bib overalls with gold buckles and brown
wellingtons, with cream paws out of the sleeves and a cotton tail on the
seat of the trousers.

The animal parts are the shared ones in `party_avatars/creature_parts.py`.
"""

import math

from mathutils import Vector

from party_avatars import creature_parts as C
from party_avatars import figure as F

PREFIX = "RabbitAvatar_"
PORTRAIT = "rabbit"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Fur": ("#f0d6b2", 0.8),  # the portrait's warm beige cream: a paler one goes lavender white in the game
    "Puff": ("#fbe9cf", 0.8),  # cheek puffs and the cotton tail
    "Pink": (C.PINK, 0.6),  # ear linings, nose and blush
    "Brow": ("#a8724a", 0.8),  # the portrait's mid brown, so the brows read at game distance
    "Mouth": ("#7a4a3a", 0.5),  # the portrait's brown mouth: ink under a pink nose reads as a goatee
    "Straw": ("#f4c152", 0.55),
    "StrawLight": ("#f9d470", 0.55),
    "HatBand": ("#379a50", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": (C.INK, 0.35),
    "Glint": (C.GLINT, 0.35),
}

# The head: the gardeners', a little lower and flatter on top, so the hat
# sits low and the ears stand tall inside the family's height.
HEAD_C = Vector((0.0, 0.0, 1.67))
HEAD = dict(F.HEAD, rz=(0.42, 0.32))
HAT_O = Vector((0.0, -0.09, 1.935))
HAT_TILT = 0.3  # less than the gardeners': the low crown has to cover the top of the head
EAR_TOP = 2.425  # 1.69 game units, just under the family's 1.70


def hat(fig, straw, band, brim):
    """The gardeners' sun hat with a small low crown between the ears."""
    kit = fig.kit
    axis = Vector((0.0, -math.sin(HAT_TILT), math.cos(HAT_TILT)))
    frame = kit.frame_from(HAT_O, axis, (0.0, 1.0, 0.0))
    kit.lathe(fig.part("HatCrown", "HeadPivot"), straw, frame,
              [(0.262, -0.26), (0.27, 0.0), (0.268, 0.1), (0.25, 0.15), (0.2, 0.185), (0.1, 0.2), (0.0, 0.204)],
              segments=18)
    fig.band("HatBand", band, frame @ Vector((0.0, 0.0, 0.064)), axis, 0.268, 0.058, bulge=0.014, segments=18)
    # a smaller brim than the gardeners', so it hides less of the ears from above
    fig.brim("HatBrim", brim, frame, 0.22, 0.52, 0.042, F.brim_shape, segments=30, rings=3)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Fur"], m["Overalls"], m["Boots"], m["BootSoles"])
    kit.blob(fig.part("Tail", "BodyPivot"), m["Puff"], Vector((0.0, -0.25, 0.72)), 0.1, 0.095, 0.1, res=3)

    head = F.head(fig, m["Fur"], centre=c, shape=HEAD)
    for name, sx in F.SIDES:
        # slender ears, based back by the crown so they stay through the brim
        # at every head pitch, and turned outward so the lining shows from the side
        base = Vector((sx * 0.32, 0.04, 1.76))
        axis = Vector((sx * 0.34, 0.0, 1.0)).normalized()
        C.leaf_ear(fig, name, m["Fur"], m["Pink"], base, axis, (sx * 0.45, 1.0, 0.0), (EAR_TOP - base.z) / axis.z, 0.22,
                   0.1)

    muzzle_c = c + Vector((0.0, 0.355, -0.165))
    muzzle = C.muzzle(fig, m["Puff"], muzzle_c, rx=0.175, ry=(0.1, 0.115), rz=(0.105, 0.09), notch=0.035)
    C.nose(fig, m["Pink"], muzzle, muzzle_c, size=(0.054, 0.042, (0.038, 0.042)), aim=(0.0, 1.0, 0.95))
    C.mouth(fig, m["Mouth"], muzzle, muzzle_c, width=0.04, z=0.024, dip=0.02, reach=0.115)
    C.face(fig, head, m["Ink"], m["Glint"], rosy=m["Pink"], brow=m["Brow"], centre=c, brow_z=-0.01)

    hat(fig, m["Straw"], m["HatBand"], m["StrawLight"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
