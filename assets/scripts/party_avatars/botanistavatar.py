"""Botaničarka (`botanist`): the botanist with the big curls and a leaf in them.

`packages/ui/src/Avatar/assets/botanist.webp` as a toy figure. The hair is
the silhouette: a full, wavy bob of dark brown curls, about a third wider
than the face and down to the jaw: a few big soft curls swelling out of
one smooth head of hair, locks hanging round the sides and the back, and a
fringe swept from a parting on her right down to her left temple, the
forehead showing under it. One broad green leaf with a darker midrib lies
on the curls above her right ear. Round brown glasses under dark brows. In
place of the overalls she wears a field outfit: an olive sage utility vest,
open down the front over the cream shirt, the shirt's wide collar points
spread over it, with two big chest pockets (a darker flap and a brass
button each) and a hem over the hips, khaki trousers and brown boots.

The curls and the leaf hang from the head and turn with it; they end above
the shoulders, clear of the body.
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import outfit_parts as O

PREFIX = "BotanistAvatar_"
PORTRAIT = "botanist"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's sage vest, khaki trousers and dark brown curls.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    # olive sage, clear of the grass's green; the pockets a step darker and their flaps darker again
    "Vest": ("#8aa55a", 0.8),
    "VestPocket": ("#6f9345", 0.8),
    "VestTrim": ("#5a8236", 0.8),
    "Trousers": ("#c9a464", 0.8),  # a cooler khaki than the skin, so the hands stand out on it
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Hair": ("#9a5a38", 0.55),  # a darker, cooler brown than the gardeners' chestnut
    "Glasses": ("#b0643a", 0.4),
    "Leaf": ("#5fc93a", 0.5),
    "LeafRib": ("#3f9a2e", 0.5),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

HAIR_C = F.HEAD_C + Vector((0.0, -0.1, 0.06))
# Seen from the hair's centre: (azimuth from the front toward +X, elevation, radius, height).
# Big curls over the crown and the back of the head.
CURLS = ((-20, 70, 0.25, 0.11), (160, 55, 0.25, 0.11), (82, 40, 0.23, 0.1), (-92, 42, 0.24, 0.1),
         (180, 5, 0.25, 0.1), (135, 22, 0.22, 0.09), (-135, 22, 0.22, 0.09))
# Locks hanging side by side round the sides and the back, from the temple to the jaw: (azimuth, half
# length, half width, drop of the centre below the hair's). Her right front one is tucked behind the ear.
LOCKS = ((-62, 0.24, 0.125, 0.16), (-100, 0.23, 0.12, 0.2), (-134, 0.22, 0.12, 0.2), (-166, 0.21, 0.115, 0.21),
         (84, 0.22, 0.12, 0.2), (112, 0.23, 0.12, 0.2), (140, 0.22, 0.12, 0.2), (168, 0.21, 0.115, 0.21))
# The fringe, seen from the head's centre: (azimuth, elevation, half length, half width, height, turn).
# Swept from the parting on her right down to her left temple.
FRINGE = ((20, 61, 0.13, 0.11, 0.07, 1.2), (-10, 57, 0.2, 0.12, 0.085, 1.05), (-46, 47, 0.17, 0.115, 0.085, 0.55))


def hair(fig, mat, head):
    """The curls: one smooth bob bigger than the head, set back from the
    face and fullest at the jaw; a few big curls swelling out of it over
    the crown; locks side by side round the sides and the back; and the
    swept fringe on the forehead (`head` is the head's surface)."""
    kit = fig.kit
    cap = fig.part("Hair", "HeadPivot")
    kit.blob(cap, mat, HAIR_C, 0.53, (0.5, 0.4), (0.44, 0.41), res=4, ex=0.92, ey=0.92, ez=(0.7, 0.92),
             taper={"z": ("x", -0.12)})
    surface = kit.Surface(cap)
    curls = fig.part("HairCurls", "HeadPivot")
    for azimuth, elevation, radius, height in CURLS:
        O.dome(kit, curls, mat, surface, HAIR_C, O.direction(azimuth, elevation), radius, height)
    locks = fig.part("HairLocks", "HeadPivot")
    for azimuth, length, width, drop in LOCKS:
        # half sunk in the hair, narrow at the top and full at the bottom, the bottom a little out
        out = O.direction(azimuth, 0)
        at = HAIR_C + Vector((out.x * 0.52, out.y * (0.39 if out.y > 0 else 0.46), -drop))
        kit.blob(locks, mat, None, width, width, length, res=(2, 2, 3),
                 frame=kit.frame_from(at, Vector((0.0, 0.0, 1.0)) - out * 0.14, out), taper={"z": ("x", -0.25)})
    fringe = fig.part("HairFringe", "HeadPivot")
    for azimuth, elevation, length, width, height, turn in FRINGE:
        O.dome(kit, fringe, mat, head, F.HEAD_C, O.direction(azimuth, elevation), length, height, across=width,
               spin=turn)


def leaf(fig, m):
    """The leaf: broad, pointed, tucked in above her right ear and lying
    against the curls, its face to the front and its tip up and out, with
    a darker midrib."""
    kit, c = fig.kit, F.HEAD_C
    root, tip = c + Vector((0.38, 0.23, 0.05)), c + Vector((0.6, 0.12, 0.33))
    axis = tip - root
    # local z along the leaf, local y its face: to the front, a little out and up
    frame = kit.frame_from(root + axis * 0.5, axis, Vector((0.3, 0.9, 0.3)))
    face = frame.to_3x3() @ Vector((0.0, 1.0, 0.0))
    width, thickness = 0.21, 0.07
    kit.blob(fig.part("HairLeaf", "HeadPivot"), m["Leaf"], None, width / 2, thickness / 2, axis.length / 2, res=3,
             frame=frame, ex=0.9, ez=(0.9, 1.35), taper={"z": ("x", -0.3)})
    rib = [root + axis * t + face * (thickness * 0.5 - 0.004) for t in (0.14, 0.5, 0.84)]
    kit.tube(fig.part("HairLeafRib", "HeadPivot"), m["LeafRib"], rib, [0.026, 0.026, 0.024], segments=6)


POCKET_X, POCKET_Z = 0.178, 0.985  # a chest pocket's centre


def vest(fig, m):
    """The utility vest over the shirt: the torso and a short skirt over
    the hips in sage, the shirt showing in a V down the front, its
    collar points spread wide over the vest, and a big chest pocket each
    side with a darker flap and a button."""
    kit = fig.kit
    body = O.coat(fig, m["Vest"], skirt=dict(hem=0.83, waist=0.268, flare=0.31, depth=0.82, segments=16),
                  names=("Torso", "VestHem", "VestHemRoll"))
    surface, core = body["body"], body["core"]
    fig.panel("ShirtFront", m["Shirt"], surface, Vector((0.0, 0.2, 1.125)), core, 0.17, 0.135, height=0.016,
              segments=18, outline=F.polygon(3, math.pi, 0.3), drape=True)
    chest = fig.surface("Torso", "ShirtFront")
    for sx in (-1.0, 1.0):
        # each point lies down and out along the vest's opening
        fig.panel("Collar", m["Collar"], chest, Vector((sx * 0.128, 0.19, 1.235)), core, 0.085, 0.1, height=0.026,
                  segments=12, outline=F.polygon(3, math.pi - sx * 0.75, 0.25), drape=True)
    for side, sx in F.SIDES:
        fig.panel("VestPocket", m["VestPocket"], body["torso"], Vector((sx * POCKET_X, 0.2, POCKET_Z)), core, 0.1,
                  0.09, height=0.022, power=4.0, segments=12, rim=0.012)
        pocket = fig.surface("Torso", "VestPocket")
        fig.panel("VestPocketFlap", m["VestTrim"], pocket, Vector((sx * POCKET_X, 0.2, POCKET_Z + 0.062)), core,
                  0.046, 0.1, height=0.024, power=4.0, segments=12, rim=0.012, drape=True)
        flap = fig.surface("Torso", "VestPocket", "VestPocketFlap")
        at = Vector((sx * POCKET_X, 0.2, POCKET_Z + 0.045))
        O.button(fig, "VestButton", m["Brass"], flap.hit(core + (at - core) * 3.0, core - at), 0.04, proud=0.8)
    return body


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    vest(fig, m)
    kit.blob(fig.part("Trousers", "BodyPivot"), m["Trousers"], F.WAIST_C, **F.WAIST)
    F.limbs(fig, m["Shirt"], m["Skin"], m["Trousers"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"], shape=dict(F.HEAD, res=7))  # most of the head is under the hair
    # heavy brows over the rims, the blush and the nose clear of them, the smile well up from the chin; her
    # right ear stands in front of the hair tucked behind it, the left one is under the curls
    eyes = O.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], blush=(0.35, -0.2),
                  nose=0.046, nose_z=-0.09, ears="R", ear_at=(0.47, 0.1, -0.05), ear_size=0.105, smile_z=-0.175,
                  smile_dip=0.028,
                  brow_points=((0.13, 0.225), (0.205, 0.232), (0.275, 0.2)), brow_width=0.056)
    O.glasses(fig, eyes, m["Glasses"], rim=0.134, arms=F.HEAD_C + Vector((0.44, 0.12, 0.03)))
    hair(fig, m["Hair"], head)
    leaf(fig, m)
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
