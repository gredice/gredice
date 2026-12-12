"""Drveni robot (`wooden-robot`): the wooden robot of the portraits.

`packages/ui/src/Avatar/assets/wooden-robot.webp` as a toy figure. It is a
wooden toy built from planks: a blocky head with rounded corners in warm
honey wood, a paler face panel with round carved eyes, short arched brows
and a smile, a six-sided wooden bolt with a dark hub on each ear, and dark
plank strips that mark its plates, one down each front corner between the
face and the ear, one over the crown from front to back and its pair down
the back of the head. A paler plate
is let into the crown, olive moss grows on it in lumpy cushions and over
the front edge, and a sprout with two leaves grows from the crown on the
viewer's left. The body is built of blocks too: a honey chest with a paler
plate that carries the two-leaf emblem, a short dark neck, chunky block
shoulder pads that show past the head, with a bolt on the front of each and
moss on top, dark wooden hips, dowel joints (the upper arms and thighs,
with a ball at every elbow and knee), honey forearm and shin blocks that
flare out of them, dark wooden hands and block feet, and a short wooden
wind-up key in the back.

The eyes and the smile are ink violet, like every face in the game, not the
portrait's dark brown. Face panel, planks, ear bolts, moss and sprout hang
from the head and turn with it; a shoulder pad, its bolt and its moss hang
from the arm pivot, centred on it. The head stands on the neck, clear of
the chest, so the check joins the head to the neck and the neck to the
chest.

The robot parts are the shared ones in `party_avatars/robot_parts.py`.
"""

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import robot_parts as R

PREFIX = "WoodenRobotAvatar_"
PORTRAIT = "wooden-robot"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Wood": ("#e9aa48", 0.55),  # honey wood: the game's light timber, a little paler
    "WoodLight": ("#f2bd68", 0.55),  # the face panel, the crown plate and the chest plate: end grain
    "WoodDark": ("#bf6e2e", 0.55),  # plank strips, bolts, hips, hands and feet
    "Dowel": ("#8e4f2e", 0.55),  # joints, neck, hubs and brows
    "Rosy": ("#f08a4c", 0.6),
    "Moss": ("#93b83a", 0.6),  # olive, apart from the sprout's leaf green
    "Leaf": ("#43b93a", 0.5),  # the game's canopy green
    "LeafLight": ("#6fd040", 0.5),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# The head: a block with rounded corners, as deep as it is wide.
HEAD_C = Vector((0.0, 0.0, 1.72))
HEAD = dict(rx=0.455, ry=(0.46, 0.43), rz=(0.385, 0.37), ex=0.64, ey=0.68, ez=(0.66, 0.68), res=8)
REACH = HEAD["ry"][1] * 0.94
BLOCK = 0.68  # the squareness of the body's blocks
# the chest stops short of the head, so the neck shows between them
TORSO = dict(F.TORSO, rx=0.25, rz=(0.27, 0.25), ex=0.72, ey=0.76, ez=(0.74, 0.76))
WAIST = dict(F.WAIST, ex=0.74, ey=0.78, ez=(0.66, 0.78), res=4)
FOOT = dict(rx=0.15, ry=(0.15, 0.225), rz=0.1, y=0.0, square=0.62)
PAD = dict(size=(0.19, 0.17, 0.17), offset=(0.07, 0.0, 0.02))  # the block shoulder pads


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    # body: a honey block with a paler plate and the leaf emblem, dark hips, a dowel neck; the plate sits low
    # enough that the face clears it when the head looks down
    kit.blob(fig.part("Torso", "BodyPivot"), m["Wood"], F.TORSO_C, **TORSO)
    torso = kit.Surface(fig.part("Torso"))
    kit.blob(fig.part("Hips", "BodyPivot"), m["WoodDark"], F.WAIST_C, **WAIST)
    R.neck(fig, m["Dowel"], Vector((0.0, 0.0, 1.265)), 0.135, 0.1)
    core = F.TORSO_C + Vector((0.0, 0.0, 0.05))
    chest = R.plate(fig, "ChestPlate", m["WoodLight"], torso, Vector((0.0, 0.2, 1.03)), core, 0.125, 0.16,
                    height=0.026, power=4.0, segments=24, pivot="BodyPivot")
    for side, sx in F.SIDES:
        kit.pad(fig.part("Emblem", "BodyPivot"), m["Leaf"], chest, Vector((sx * 0.055, 0.25, 1.03)), core, 0.082,
                0.045, 0.014, rim=0.008, segments=10, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.8, None),
                rotate=-sx * 0.42)
    # the key is short: its bow ends just behind the back of the head
    R.wind_up_key(fig, m["WoodDark"], torso, z=1.03, reach=0.16, lobe=0.115, thickness=0.06)

    R.limbs(fig, m["Wood"], m["Dowel"], m["WoodDark"], m["WoodDark"], FOOT)
    for side, sx in F.SIDES:
        # block pads that show past the head, a bolt on the front of each
        pad, centre = R.shoulder_pad(fig, side, sx, m["Wood"], square=BLOCK, **PAD)
        front = centre + Vector((sx * 0.015, PAD["size"][1] - 0.012, -0.005))
        R.bolt(fig, f"ShoulderBolt_{side}", m["WoodDark"], front, (0.0, 1.0, 0.0), 0.092, 0.042, inset=0.03,
               bevel=0.018, pivot=f"ArmPivot_{side}")
        R.disc(fig, f"ShoulderHub_{side}", m["Dowel"], front + Vector((0.0, 0.042, 0.0)), (0.0, 1.0, 0.0), 0.044,
               0.028, segments=8, inset=0.02, bevel=0.014, pivot=f"ArmPivot_{side}")
        # moss on the pads: a cushion on the viewer's left, a tuft on the other
        up = centre + Vector((0.0, 0.0, 1.0))
        clumps = ((up + Vector((0.12, 0.2, 0.0)), 0.1), (up + Vector((-0.3, -0.25, 0.0)), 0.075, 2)) if sx > 0 else \
            ((up + Vector((0.2, -0.1, 0.0)), 0.085, 2),)
        R.moss(fig, f"ShoulderMoss_{side}", m["Moss"], pad, centre, clumps, pivot=f"ArmPivot_{side}")

    # head: the block, the face panel and the face on it
    head = F.head(fig, m["Wood"], centre=c, shape=HEAD)
    panel = R.plate(fig, "FacePanel", m["WoodLight"], head, Vector((0.0, REACH, c.z)), c, 0.3, 0.35, height=0.02,
                    power=3.6)
    R.face(fig, panel, c, REACH, m["Ink"], m["Glint"], m["Ink"], eye_x=0.17, eye_z=0.045, eye_size=(0.18, 0.126),
           glint_size=0.052, smile_width=0.078, smile_z=-0.15, smile_dip=0.038, brow=m["Dowel"],
           brow_points=((0.12, 0.2), (0.175, 0.212), (0.235, 0.19)), brow_width=0.05, cheek=m["Rosy"],
           cheek_at=(0.26, -0.105), cheek_size=(0.09, 0.12))

    for side, sx in F.SIDES:
        at = c + Vector((sx * 0.43, 0.0, -0.03))
        R.bolt(fig, f"Ear_{side}", m["WoodDark"], at, (sx, 0.0, 0.0), 0.185, 0.1)
        R.disc(fig, f"EarHub_{side}", m["Dowel"], at + Vector((sx * 0.1, 0.0, 0.0)), (sx, 0.0, 0.0), 0.08, 0.045,
               segments=8, inset=0.03, bevel=0.02)
        # a plank strip down the corner of the block, between the face and the ear
        R.plank(fig, f"CheekPlank_{side}", m["WoodDark"], head, c + Vector((0.0, 0.3, 0.0)), (sx, 0.0, -0.95),
                (sx, 0.0, 1.05), steps=8)
    # and one over the crown from front to back, beside the crown plate on the viewer's right
    R.plank(fig, "CrownPlank", m["WoodDark"], head, c + Vector((-0.31, 0.0, 0.0)), (0.0, 1.0, 1.05),
            (0.0, -1.0, -0.2), steps=12)
    # its pair down the back of the head, so the back is three boards
    R.plank(fig, "BackPlank", m["WoodDark"], head, c + Vector((0.31, 0.0, 0.0)), (0.0, -1.0, 0.95),
            (0.0, -1.0, -0.2), steps=5)

    # a paler plate let into the crown, moss on it, and the sprout on the viewer's left
    up = c + Vector((0.0, 0.0, 1.0))
    R.plate(fig, "CrownPlate", m["WoodLight"], head, up + Vector((0.0, -0.02, 0.0)), c, 0.21, 0.25, height=0.022,
            power=4.0, segments=24, u_hint=(0.0, 1.0, 0.0))
    R.moss(fig, "Moss", m["Moss"], head, c, (
        (up + Vector((0.36, 0.5, 0.0)), 0.125), (up + Vector((0.66, 0.34, 0.0)), 0.1),
        (up + Vector((0.2, 0.9, 0.0)), 0.095), (up + Vector((-0.4, -0.12, 0.0)), 0.115),
        (up + Vector((-0.2, -0.4, 0.0)), 0.09, 2),
    ))
    top, _ = head.project(c, up + Vector((0.22, -0.05, 0.0)))
    tip = top + Vector((0.03, 0.0, 0.11))
    R.sprout(fig, m["Leaf"], top - Vector((0.0, 0.0, 0.05)), tip, (
        (m["Leaf"], (0.2, 0.02, 0.2), 0.2, (-0.5, 0.3, 1.0)),
        (m["LeafLight"], (-0.13, 0.04, 0.2), 0.16, (0.6, 0.3, 1.0)),
    ), bend=(-0.01, 0.0, 0.0))
    fig.finish(party_style)


def check(kit):
    # the head sits on the neck, the neck in the chest
    joints = [j for j in R.joints() if j != ("Head", "Torso")] + [("Head", "Neck"), ("Neck", "Torso")]
    F.check(kit, PREFIX, "Hips", ["Thigh_L", "Thigh_R"], ["Foot_L", "Foot_R"], joints)
