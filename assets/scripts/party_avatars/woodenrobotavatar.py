"""Drveni robot (`wooden-robot`): the wooden robot of the portraits.

`packages/ui/src/Avatar/assets/wooden-robot.webp` as a toy figure. It is a
wooden toy built from planks: a blocky head with rounded corners in warm
honey wood with tapered grain, a paler face panel with oval eyes set into
bevelled sockets, short arched brows and a smile, a six-sided wooden bolt
with a dark hub on each ear, and dark plank strips that mark its plates,
one down each front corner between the face and the ear, one over the
crown from front to back and its pair down the back of the head. A paler
plate is let into the crown, olive moss grows on it in lumpy cushions and over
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

import bmesh
import bpy
from mathutils import Vector

from party_avatars import figure as F
from party_avatars import robot_parts as R
from touchup_garden import vertex_colour

PREFIX = "WoodenRobotAvatar_"
PORTRAIT = "wooden-robot"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Wood": ("#e9aa48", 0.55),  # honey wood: the game's light timber, a little paler
    "WoodLight": ("#f2bd68", 0.55),  # the face panel, the crown plate and the chest plate: end grain
    "WoodDark": ("#bf6e2e", 0.55),  # plank strips, bolts, hands and feet
    "Dowel": ("#8c4128", 0.55),  # joints, neck, hubs and brows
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
EYE_X, EYE_Z = 0.16, 0.03
EYE_SIZE = (0.236, 0.164)


def sockets(fig, panel):
    """A sloping cut around each eye, rising from the ink to a rolled honey lip."""
    for _, sx in F.SIDES:
        core = HEAD_C + Vector((sx * 0.05, 0.0, 0.0))
        target = HEAD_C + Vector((sx * EYE_X, REACH, EYE_Z))
        fig.kit.pad(fig.part("Head"), fig.m["Wood"], panel, target, core,
                    EYE_SIZE[0] / 2 + 0.032, EYE_SIZE[1] / 2 + 0.032, 0.018,
                    rings=(0.65, 0.855, 1.0), lift=(None, 1.0, None), rim=0.008, segments=16)


def streak(bm, colour, tint, axis, offset, low, high, width, bend, back=False):
    """Cut a tapered streak into a panel, leaving the outline unchanged.
    The two sides of the streak meet the same edges of the original mesh."""
    def along(p):
        return 2 * (p.z - low) / (high - low) - 1

    def distance(p):
        t = along(p)
        return p[axis] - offset - bend * (1 - t * t + 0.4 * t)

    cuts = {}
    for edge in list(bm.edges):
        a, b = sorted(edge.verts, key=lambda v: distance(v.co))
        left, right = distance(a.co), distance(b.co)
        if not left < 0 < right:
            continue
        centre = a.co.lerp(b.co, -left / (right - left))
        t = along(centre)
        if abs(t) >= 1 or (back and centre.y > -0.3):
            continue
        half = min(-left * 0.9, right * 0.9, width * (1 - t * t) / 2)
        _, first = bmesh.utils.edge_split(edge, a, (-half - left) / (right - left))
        _, last = bmesh.utils.edge_split(edge, first, 2 * half / (right + half))
        for face in edge.link_faces:
            cuts.setdefault(face, []).append((first, last))

    for face, hits in cuts.items():
        a, b = hits[0]
        tip = len(hits) == 1
        if tip:
            # Close the tip on an original vertex of the opposite edge.
            opposite = [v for v in face.verts if v not in (a, b)
                        and not bm.edges.get((v, a)) and not bm.edges.get((v, b))]
            c = d = max(opposite, key=lambda v: abs(v.co.z - a.co.z))
        else:
            c, d = hits[1]
        split, _ = bmesh.utils.face_split(face, a, c)
        strip = split if b in split.verts else face
        outside, _ = bmesh.utils.face_split(strip, b, d)
        if a in outside.verts:
            strip = outside
        for loop in strip.loops:
            if tip and loop.vert == c:
                continue
            fade = max(0, 1 - along(loop.vert.co) ** 2)
            loop[colour] = loop[colour].lerp(tint, fade)


def grain(fig, party_style):
    """Keep the grain on the panels through animation and simplification."""
    dark = Vector(party_style.role_albedo("timber_deep")[0])
    # All parts sharing either wood material need a Color layer, including
    # the plain plates. Keep the original portrait colours between streaks.
    timber = {}
    for role in ("Wood", "WoodLight"):
        material = bpy.data.materials[fig.m[role]]
        timber[material.name] = Vector(party_style.flat_colour(material))
        vertex_colour(material)

    # Each streak gives its cross-axis, offset, Z range, width and bow in mesh space.
    x, y = 0, 1
    strips = {
        "Head": [
            (y, -0.24, -0.2, 0.48, 0.044, 0.032),
            (y, 0.235, -0.15, 0.45, 0.039, -0.03),
            (x, -0.19, -0.19, 0.53, 0.048, 0.048, True),
            (x, -0.105, 0.04, 0.51, 0.025, 0.026, True),
            (x, 0.145, -0.12, 0.43, 0.04, -0.033, True),
        ],
        "ChestPlate": [(x, -0.123, 0.89, 1.17, 0.027, 0.015), (x, 0.12, 0.87, 1.13, 0.024, -0.015)],
    }
    for side, sx in F.SIDES:
        strips[f"Forearm_{side}"] = [(x, sx * 0.048, -0.257, 0.015, 0.027, -sx * 0.015)]
        strips[f"Shin_{side}"] = [(x, sx * 0.061, -0.35, 0.035, 0.036, -sx * 0.02)]

    for name in fig.parts:
        obj = bpy.data.objects[name]
        if obj.active_material.name not in timber:
            continue
        node = name.removeprefix(PREFIX)
        base = dark if node == "Hips" else timber[obj.active_material.name]
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        colour = bm.loops.layers.float_color.new("Color")
        for face in bm.faces:
            for loop in face.loops:
                loop[colour] = (*base, 1.0)
        tint = Vector((*base.lerp(dark, 0.6), 1.0))
        for strip in strips.get(node, ()):
            streak(bm, colour, tint, *strip)
        bm.to_mesh(obj.data)
        bm.free()


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    # body: a honey block with a paler plate and the leaf emblem, dark hips, a dowel neck; the plate sits low
    # enough that the face clears it when the head looks down
    kit.blob(fig.part("Torso", "BodyPivot"), m["Wood"], F.TORSO_C, **TORSO)
    torso = kit.Surface(fig.part("Torso"))
    kit.blob(fig.part("Hips", "BodyPivot"), m["Wood"], F.WAIST_C, **WAIST)
    R.neck(fig, m["Dowel"], Vector((0.0, 0.0, 1.265)), 0.135, 0.1)
    core = F.TORSO_C + Vector((0.0, 0.0, 0.05))
    chest = R.plate(fig, "ChestPlate", m["WoodLight"], torso, Vector((0.0, 0.2, 1.03)), core, 0.125, 0.16,
                    height=0.026, power=4.0, segments=20, pivot="BodyPivot")
    for side, sx in F.SIDES:
        kit.pad(fig.part("Emblem", "BodyPivot"), m["Leaf"], chest, Vector((sx * 0.055, 0.25, 1.03)), core, 0.082,
                0.045, 0.014, rim=0.008, segments=10, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.8, None),
                rotate=-sx * 0.42)
    # the key is short: its bow ends just behind the back of the head
    R.wind_up_key(fig, m["WoodDark"], torso, z=1.03, reach=0.16, lobe=0.115, thickness=0.06)

    R.limbs(fig, m["Wood"], m["Dowel"], m["WoodDark"], m["WoodDark"], FOOT,
            arm=dict(R.ARM, segments=8), leg=dict(R.LEG, segments=10))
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
    sockets(fig, panel)
    R.face(fig, panel, c, REACH, m["Ink"], m["Glint"], m["Ink"], eye_x=EYE_X, eye_z=EYE_Z, eye_size=EYE_SIZE,
           glint_size=0.065, dome=0.007, smile_width=0.09, smile_z=-0.14, smile_dip=0.038, brow=m["Dowel"],
           brow_points=((0.112, 0.212), (0.17, 0.222), (0.23, 0.2)), brow_width=0.05, cheek=m["Rosy"],
           cheek_at=(0.246, -0.117), cheek_size=(0.08, 0.105))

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
            power=4.0, segments=16, u_hint=(0.0, 1.0, 0.0))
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
    grain(fig, party_style)


def check(kit):
    # the head sits on the neck, the neck in the chest
    joints = [j for j in R.joints() if j != ("Head", "Torso")] + [("Head", "Neck"), ("Neck", "Torso")]
    F.check(kit, PREFIX, "Hips", ["Thigh_L", "Thigh_R"], ["Foot_L", "Foot_R"], joints)
