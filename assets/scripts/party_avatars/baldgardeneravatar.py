"""Bald gardener (`bald-gardener`): the bald gardener in round glasses.

`packages/ui/src/Avatar/assets/bald-gardener.webp` as a toy figure: a bare
round head with a low horseshoe of dark brown hair from ear to ear round
the back and a tuft in front of each ear, heavy brows, round green-rimmed
glasses, and a red-orange neckerchief: a roll round the neck, its corner
down the chest over the bib, knotted at the back with two tails. The cream
shirt with its open collar, green bib overalls with gold buckles and brown
wellingtons. No hat: the bare crown, the glasses and the neckerchief are
the silhouette.

The glasses are open rims round the eyes, standing a little off the face,
with nothing over the eyes (GAME_ART.md, "Avatar").
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import hair_parts as H

PREFIX = "BaldGardenerAvatar_"
PORTRAIT = "bald-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's dark hair, green glasses and red-orange neckerchief.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#f4b078", 0.55),
    "Rosy": ("#f58e64", 0.6),
    "Hair": ("#8e4c32", 0.55),
    "Glasses": ("#379a50", 0.4),
    "Neckerchief": ("#f4592e", 0.7),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

HEAD = dict(F.HEAD, rz=(0.44, 0.43))  # a taller bare crown
RIM, RIM_TUBE, RIM_LIFT = 0.142, 0.024, 0.03  # a rim's radius, its section radius, its height off the eye


def glasses(fig, eyes, mat):
    """Round rims round the eyes, a bridge over the nose and an arm back to
    each ear. `eyes` is {side: (centre, normal)} from `hair_parts.face`."""
    kit = fig.kit
    part = fig.part("Glasses", "HeadPivot")
    rims = {}
    for side, _ in F.SIDES:
        centre, normal = eyes[side]
        # local +X is the wearer's +X, local -Y is up
        rims[side] = H.surface_frame(centre, normal, (1.0, 0.0, 0.0), lift=RIM_LIFT)
        H.ring(kit, part, mat, rims[side], RIM, RIM_TUBE, segments=14, sides=5)
    a, b = rims["L"] @ Vector((RIM * 0.97, -0.035, 0.0)), rims["R"] @ Vector((-RIM * 0.97, -0.035, 0.0))
    kit.tube(part, mat, [a, (a + b) / 2 + Vector((0.0, 0.012, 0.012)), b], [RIM_TUBE] * 3, segments=6)
    for side, sx in F.SIDES:
        start = rims[side] @ Vector((sx * RIM * 0.97, -0.03, 0.0))
        curve, _ = kit.catmull_rom([start, Vector((sx * 0.462, 0.2, start.z)),
                                    F.HEAD_C + Vector((sx * 0.475, 0.03, 0.035))], samples=3)
        kit.tube(fig.part(f"GlassesArm_{side}", "HeadPivot"), mat, curve, [RIM_TUBE] * len(curve), segments=6)


def neckerchief(fig, mat, chest, core):
    """A roll round the neck, a corner down the chest and a knot with two
    tails at the back, toward +X."""
    kit = fig.kit
    H.ring(kit, fig.part("Neckerchief", "BodyPivot"), mat, H.turned(Vector((0.0, 0.01, 1.305)), pitch=-0.1), 0.222,
           0.068, segments=18, sides=6, scale_xy=(1.0, 0.9), squash=0.85)
    # the corner: a triangle from the roll (its top edge) to a point between the buckles
    fig.panel("NeckerchiefFront", mat, chest, Vector((0.0, 0.2, 1.215)), core, 0.2, 0.145, height=0.046,
              segments=18, rim=0.02, outline=F.polygon(3, math.pi, 0.25), drape=True)
    knot = Vector((0.14, -0.225, 1.335))
    kit.blob(fig.part("NeckerchiefKnot", "BodyPivot"), mat, knot, 0.075, 0.07, 0.065, res=2)
    tails = fig.part("NeckerchiefTails", "BodyPivot")
    for tip in (Vector((0.4, -0.36, 1.3)), Vector((0.16, -0.5, 1.24))):
        along = tip - knot
        H.leaf(kit, tails, mat, H.surface_frame(knot, (0.0, -0.3, 1.0), along), along.length, 0.17, 0.06, point=-0.45,
               res=2)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    body = F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])
    head = F.head(fig, m["Skin"], shape=HEAD)
    # heavy brows over the rims, the blush and the nose clear of them, bigger ears
    eyes = H.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], blush=(0.35, -0.2),
                  nose=0.05, nose_z=-0.1, ear_size=0.112, ear_at=(0.452, 0.0, -0.05), smile_z=-0.215,
                  brow_points=((0.13, 0.243), (0.205, 0.25), (0.28, 0.215)), brow_width=0.062)
    glasses(fig, eyes, m["Glasses"])

    # hair: a horseshoe low round the back of the head, from ear to ear,
    # and a tuft in front of each ear
    c = F.HEAD_C
    kit.blob(fig.part("Hair", "HeadPivot"), m["Hair"], c + Vector((0.0, -0.12, -0.1)), 0.487, (0.335, 0.2),
             (0.26, 0.2), res=5, ex=0.92, ey=0.92, ez=0.92)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"Sideburn_{side}", "HeadPivot"), m["Hair"], c + Vector((sx * 0.43, 0.085, 0.0)), 0.05,
                 0.075, 0.105, res=3)

    neckerchief(fig, m["Neckerchief"], body["chest"], body["core"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
