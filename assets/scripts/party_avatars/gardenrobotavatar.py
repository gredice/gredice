"""Vrtni robot (`garden-robot`): the garden robot of the portraits.

`packages/ui/src/Avatar/assets/garden-robot.webp` as a toy figure. The head
is the silhouette: a rounded ivory helmet, wider than it is tall, with a
dark visor across the face where two tall amber eyes and a small smile
glow, a round green disc with a brass hub on each ear, a green cap panel on
the crown with a sprout growing out of it (a thin stem and two leaves
splayed into a wide V, the big one on the viewer's left), and a small green
hatch on the back of the helmet. The body is a toy robot's, not a
machine's: an ivory chest with a green chest panel, green shoulder pads
with a brass rivet each, green hips, dark brown joints (the upper arms and
thighs, with a ball at every elbow and knee), ivory forearm and shin shells
that flare out of them, green mitten hands and green block feet, and a
brass wind-up key in the middle of the back.

The visor is a dark ink violet, not the portrait's near black, the joints
are the portrait's dark brown neck lifted to the game's values, and the
eyes keep the face kit's shape and glint in the portrait's amber. The
figure is ivory, green and brass; violet is on the visor only. Visor, eyes,
ear discs, cap and sprout hang from the head and turn with it; a shoulder
pad hangs from its arm pivot, centred on it.

The robot parts are the shared ones in `party_avatars/robot_parts.py`.
"""

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import robot_parts as R

PREFIX = "GardenRobotAvatar_"
PORTRAIT = "garden-robot"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Shell": ("#f5e0b6", 0.55),  # the ivory panels: warm enough to stay ivory in shade
    "Armour": ("#379a50", 0.55),  # the green panels: the gardeners' forest green, apart from the lawn
    "Visor": ("#4c3a78", 0.3),  # a warm dark ink: the lit screen, dark enough for the eyes to glow
    "Joint": ("#8a6448", 0.5),  # the portrait's dark brown neck, on every bare joint
    "Glow": ("#ffc41c", 0.35),  # the amber eyes and smile
    "Glint": ("#fff4dc", 0.35),
    "Brass": ("#eeb432", 0.35),
    "Leaf": ("#5fc93a", 0.5),  # the game's crop leaf
    "LeafLight": ("#8fdc48", 0.5),
}

# The helmet: wider than tall and a little squared off.
HEAD_C = Vector((0.0, 0.0, 1.69))
HEAD = dict(rx=0.5, ry=(0.44, 0.425), rz=(0.385, 0.36), ex=0.78, ey=0.84, ez=(0.8, 0.82), res=8)
REACH = HEAD["ry"][1] * 0.94
FOOT = dict(rx=0.158, ry=(0.155, 0.23), rz=0.1, y=0.0, square=0.8)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    # body: ivory chest with a green panel, green hips
    kit.blob(fig.part("Torso", "BodyPivot"), m["Shell"], F.TORSO_C, **F.TORSO)
    torso = kit.Surface(fig.part("Torso"))
    kit.blob(fig.part("Hips", "BodyPivot"), m["Armour"], F.WAIST_C, **F.WAIST)
    core = F.TORSO_C + Vector((0.0, 0.0, 0.05))
    R.plate(fig, "ChestPanel", m["Armour"], torso, Vector((0.0, 0.2, 1.03)), core, 0.125, 0.15, height=0.028,
            power=4.0, segments=24, pivot="BodyPivot")
    R.wind_up_key(fig, m["Brass"], torso, z=1.12, reach=0.185, lobe=0.1)

    R.limbs(fig, m["Shell"], m["Joint"], m["Armour"], m["Armour"], FOOT)
    for side, sx in F.SIDES:
        pad, centre = R.shoulder_pad(fig, side, sx, m["Armour"])
        R.stud(fig, f"ShoulderRivet_{side}", m["Brass"], pad, centre, centre + Vector((sx * 0.45, 1.0, 0.1)), 0.05,
               pivot=f"ArmPivot_{side}")

    # head: the helmet, the visor and the face glowing on it
    head = F.head(fig, m["Shell"], centre=c, shape=HEAD)
    visor = R.plate(fig, "Visor", m["Visor"], head, Vector((0.0, REACH, c.z + 0.01)), c, 0.28, 0.41, height=0.022,
                    power=4.5)
    R.face(fig, visor, c, REACH, m["Glow"], m["Glint"], m["Glow"], eye_x=0.175, eye_z=0.085, eye_size=(0.26, 0.12),
           glint_size=0.058, smile_width=0.07, smile_z=-0.07, smile_dip=0.034)

    for side, sx in F.SIDES:
        at = c + Vector((sx * 0.47, 0.0, -0.02))
        R.disc(fig, f"Ear_{side}", m["Armour"], at, (sx, 0.0, 0.0), 0.2, 0.1, segments=16)
        R.disc(fig, f"EarHub_{side}", m["Brass"], at + Vector((sx * 0.1, 0.0, 0.0)), (sx, 0.0, 0.0), 0.11, 0.055,
               segments=12, inset=0.03, bevel=0.022)

    # the cap panel on the crown and the sprout growing out of it
    cap = R.plate(fig, "Cap", m["Armour"], head, c + Vector((0.0, -0.02, 1.0)), c, 0.2, 0.25, height=0.03,
                  power=4.0, segments=24, u_hint=(0.0, 1.0, 0.0))
    top, _ = cap.project(c, c + Vector((0.0, -0.02, 1.0)))
    tip = top + Vector((0.0, 0.0, 0.2))
    R.sprout(fig, m["Leaf"], top - Vector((0.0, 0.0, 0.05)), tip, (
        (m["Leaf"], (0.29, 0.05, 0.125), 0.23, (-0.4, 0.45, 1.0)),
        (m["LeafLight"], (-0.22, -0.05, 0.1), 0.18, (0.4, 0.45, 1.0)),
    ), bend=(0.012, 0.0, 0.0))
    # a small green hatch on the back of the helmet
    R.plate(fig, "HelmetPanel", m["Armour"], head, c + Vector((0.0, -1.0, -0.03)), c, 0.11, 0.15, height=0.022,
            power=4.0, segments=20)
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Hips", ["Thigh_L", "Thigh_R"], ["Foot_L", "Foot_R"], R.joints())
