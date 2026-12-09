"""Farmerka (`farmer-female`): the farmer's partner from the portraits.

`packages/ui/src/Avatar/assets/farmer-female.webp` as a toy figure: the
gardeners' straw sun hat with its broad green band worn far back, chestnut
hair parted in the middle with a soft fringe to each side, two plaits that
fall in front of the shoulders, the cream shirt with its open collar, green
bib overalls with gold buckles and brown wellingtons.

The reference for every avatar made from scratch (`FROM_SCRATCH`): the rig,
the materials and the nodes come from `party_avatars/figure.py`, and the
module adds only what is its own (here the hair).
"""

from mathutils import Vector

from party_avatars import figure as F

PREFIX = "FarmerFemaleAvatar_"
PORTRAIT = "farmer-female"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Hair": ("#9c5630", 0.55),
    "HairTie": ("#7f4426", 0.55),
    "Straw": ("#f4c152", 0.55),
    "StrawLight": ("#f9d470", 0.55),
    "HatBand": ("#379a50", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}


def plait(fig, side, sx, hair, tie):
    """A plait of four lumps from behind the ear, forward over the shoulder
    to the collarbone, with a tie and a tuft. Its root is close to the head
    pivot's axis, so a nod hardly moves it there."""
    kit = fig.kit
    part = fig.part(f"Plait_{side}", "HeadPivot")
    path = [(0.365, -0.03, 1.6, 0.084), (0.375, 0.045, 1.505, 0.078), (0.355, 0.115, 1.415, 0.072),
            (0.33, 0.165, 1.33, 0.066)]
    for x, y, z, r in path:
        kit.blob(part, hair, Vector((sx * x, y, z)), r * 0.95, r * 0.9, r * 1.08, res=2, ex=0.8, ey=0.8, ez=0.8)
    end = Vector((sx * 0.32, 0.19, 1.262))
    kit.blob(fig.part(f"PlaitTie_{side}", "HeadPivot"), tie, end, 0.048, 0.046, 0.03, res=2)
    kit.blob(fig.part(f"PlaitTip_{side}", "HeadPivot"), hair, end + Vector((0.0, 0.01, -0.052)), 0.05, 0.048,
             0.058, res=2, ex=0.8, ey=0.8, ez=0.8)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])
    head = F.head(fig, m["Skin"])
    F.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"])

    # hair: a cap behind the ears (low at the back, under the brim), a soft
    # fringe parted in the middle, and two plaits
    c = F.HEAD_C
    kit.blob(fig.part("Hair", "HeadPivot"), m["Hair"], c + Vector((0.0, -0.1, -0.08)), 0.495, (0.38, 0.27),
             (0.31, 0.27), res=5, ex=0.92, ey=0.92, ez=0.92)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"HairSide_{side}", "HeadPivot"), m["Hair"], c + Vector((sx * 0.385, 0.07, 0.13)), 0.11,
                 0.15, 0.14, res=3)
        kit.blob(fig.part(f"Fringe_{side}", "HeadPivot"), m["Hair"], c + Vector((sx * 0.15, 0.29, 0.3)), 0.2, 0.13,
                 0.075, res=3)
        plait(fig, side, sx, m["Hair"], m["HairTie"])

    F.sun_hat(fig, m["Straw"], m["HatBand"], m["StrawLight"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
