"""Flower gardener (`flower-gardener`): the gardener in a flower crown.

`packages/ui/src/Avatar/assets/flower-gardener.webp` as a toy figure: long
wavy dark brown hair parted in the middle, full at the sides and falling
past the shoulders down the back, under a wreath of big white and pink
flowers with yellow centres and green leaves between them. Warm tan skin,
the cream shirt with its open collar, green bib overalls with gold buckles
and brown wellingtons. No hat: the wreath and the hair are the silhouette,
and from the game camera the wreath is a ring of flowers round the crown.

The hair below the ears rests on the shoulders and the back, so it hangs
from the body (`party_avatars/hair_parts.py`): a nod leaves it there.
"""

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import hair_parts as H

PREFIX = "FlowerGardenerAvatar_"
PORTRAIT = "flower-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's tan skin, dark hair and flowers.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#eeaa70", 0.55),
    "Rosy": ("#f08a60", 0.6),
    "Hair": ("#8e4c32", 0.55),
    "PetalWhite": ("#fff1d6", 0.6),
    "PetalPink": ("#ff8f94", 0.6),
    "FlowerCentre": ("#ffc21c", 0.45),
    "Leaf": ("#5fc93a", 0.5),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# The wreath, front first and round toward +X: (azimuth, elevation, petal
# role, radius, petals). Lower at the front, over the fringe; higher behind.
WREATH = ((-26, 43, "PetalWhite", 0.165, 6), (26, 44, "PetalPink", 0.135, 5), (77, 47, "PetalWhite", 0.16, 6),
          (129, 50, "PetalPink", 0.135, 5), (180, 52, "PetalWhite", 0.165, 6), (-129, 50, "PetalPink", 0.135, 5),
          (-78, 47, "PetalWhite", 0.16, 6))
# A leaf in each gap but the front one, over the parting, its tip out and
# down: (azimuth, elevation, turn).
LEAVES = ((52, 44, 0.5), (103, 47, -0.5), (155, 50, 0.4), (-155, 50, -0.4), (-103, 47, 0.5), (-52, 44, -0.5))


def wreath(fig, surface, core):
    kit, m = fig.kit, fig.m
    for i, (azimuth, elevation, role, radius, petals) in enumerate(WREATH):
        hit, normal = H.round_head(surface, core, azimuth, elevation)
        name = "FlowersWhite" if role == "PetalWhite" else "FlowersPink"
        H.flower(kit, fig.part(name, "HeadPivot"), m[role], fig.part("FlowerCentres", "HeadPivot"),
                 m["FlowerCentre"], H.surface_frame(hit, normal, (0.0, 0.0, 1.0), lift=0.04, spin=0.5 * i), radius,
                 petals=petals, thickness=0.075, eye=0.34)
    for azimuth, elevation, lean in LEAVES:
        hit, normal = H.round_head(surface, core, azimuth, elevation)
        H.leaf(kit, fig.part("WreathLeaves", "HeadPivot"), m["Leaf"],
               H.surface_frame(hit, normal, (0.0, 0.0, -1.0), lift=0.024, spin=lean), 0.3, 0.17, 0.06)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])
    head = F.head(fig, m["Skin"])
    H.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"])

    # hair on the head: a full cap, a fringe parted in the middle and swept
    # to each temple, and a wave down past each ear
    c = F.HEAD_C
    hair = m["Hair"]
    H.cap(fig, hair, rx=0.51, ry=(0.48, 0.4), rz=(0.38, 0.42))
    for side, sx in F.SIDES:
        H.lobe(kit, fig.part(f"Fringe_{side}", "HeadPivot"), hair, c + Vector((sx * 0.21, 0.25, 0.315)), 0.23, 0.15,
               0.095, roll=sx * 0.5)
        part = fig.part(f"HairWave_{side}", "HeadPivot")
        kit.blob(part, hair, Vector((sx * 0.46, 0.02, 1.83)), 0.15, 0.21, 0.2, res=3)
        kit.blob(part, hair, Vector((sx * 0.52, -0.04, 1.6)), 0.16, 0.2, 0.17, res=3)
        # ... and on the body: the wave goes on outside the shoulder
        H.lumps(kit, fig.part(f"HairFall_{side}", "BodyPivot"), hair,
                [(sx * 0.5, -0.11, 1.42, 0.16), (sx * 0.45, -0.17, 1.25, 0.135)], squash=(0.95, 1.05, 1.08))
    # the long hair down the back, wavy along its hem
    kit.blob(fig.part("HairBack", "BodyPivot"), hair, Vector((0.0, -0.25, 1.36)), 0.43, 0.15, (0.3, 0.28), res=4,
             ex=0.9, ez=0.9)
    H.lumps(kit, fig.part("HairHem", "BodyPivot"), hair,
            [(x, -0.25 - 0.02 * (i % 2), 1.09 + 0.03 * (i % 2), 0.115)
             for i, x in enumerate((-0.3, -0.1, 0.1, 0.3))])

    wreath(fig, fig.surface("Hair", "Fringe_L", "Fringe_R"), c + Vector((0.0, -0.06, 0.02)))
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
