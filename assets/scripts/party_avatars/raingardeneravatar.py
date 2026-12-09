"""Kišni vrtlar (`rain-gardener`): the gardener dressed for the rain.

`packages/ui/src/Avatar/assets/rain-gardener.webp` as a toy figure, yellow
from hat to hem: a lemon oilskin yellow with a sheen, clear of the farmers'
straw. The sou'wester is the silhouette: a round crown worn a little back
and a wide brim, turned well up at the front, clear of the face, down at
the sides and longest at the back, where the rain runs off behind the
collar. The raincoat is a coat body in the same yellow (a flared skirt to
mid thigh with a rolled hem), a placket a step deeper with two dark buttons
down the front, the hood in a chunky roll round the neck, framing the jaw,
and lying on the back, and two cream drawstrings with dark toggles hanging
from it on the chest. Dark hair comes out under the brim: a fringe parted
in the middle and swept in a wave to each temple, the forehead showing
between, and a bunch of curls down each side to the shoulder. Warm brown
skin, dark brows, rain trousers in the coat's yellow and green wellingtons.

The hat and the hair hang from the head; the coat, the hood and the
drawstrings from the body.
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import outfit_parts as O

PREFIX = "RainGardenerAvatar_"
PORTRAIT = "rain-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"). Oilskin is much smoother than the gardeners'
# cotton, so it catches a highlight, and a greener yellow than their straw.
# Its red stays under full: a yellow asked to show #ff.. on a sunlit face
# needs an albedo past 1, and the tone map washes that out to the straw's
# apricot (`party_style.screen_to_albedo`).
COLOURS = {
    # the oilskin: coat and crown, the lighter brim and hood, and the placket and hem one step deeper
    "Rain": ("#f6dc14", 0.35),
    "RainLight": ("#f8e440", 0.35),
    "RainDeep": ("#f2c810", 0.35),
    "Cord": ("#fbf0d8", 0.8),
    # warm brown, saturated enough to stay clear under the game's violet shade
    "Skin": ("#e8914c", 0.55),
    "Rosy": ("#e8664a", 0.6),
    # dark hair, brows, buttons and toggles: a cool dark brown, never black
    "Hair": ("#6a4038", 0.55),
    "Boots": ("#379a50", 0.45),
    "BootSoles": ("#2f8646", 0.55),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

HAT_O = F.HEAD_C + Vector((0.0, -0.12, 0.31))
HAT_TILT = 0.35  # tipped a little back; the brim's own upturn at the front clears the face
# the crown's wall stops short above the forehead, so the parting shows under it
CROWN = [(0.39, -0.12), (0.405, 0.0), (0.398, 0.11), (0.366, 0.215), (0.285, 0.295), (0.143, 0.335), (0.0, 0.342)]


def brim_reach(angle):
    """How far the brim reaches from the hat's axis: longest at the back."""
    s = math.sin(angle)
    return 0.67 - 0.09 * s * s if s > 0 else 0.67 + 0.1 * s * s


def brim_shape(u, angle):
    """The sou'wester's brim: turned up at the front, clear of the face,
    down at the sides and most at the back."""
    s = math.sin(angle)
    front, back = max(0.0, s), max(0.0, -s)
    return (0.33 * front * front - 0.21 - 0.11 * back * back) * u ** 1.2


def brim(fig, node, mat, frame, inner, reach, thickness, shape, segments=28, rings=3, pivot="HeadPivot"):
    """`Figure.brim` with a reach that changes round the hat: `reach(angle)`
    is the outer radius at `angle` (0 = the hat's +X, pi / 2 = forward)."""
    half = thickness / 2
    angles = [2 * math.pi * j / segments for j in range(segments)]
    verts, faces, loops = [], [], []
    for sign in (1.0, -1.0):  # the top side out to the rim, then the underside back in
        steps = range(rings + 1) if sign > 0 else range(rings, -1, -1)
        for k in steps:
            u = k / rings
            loop = []
            for a in angles:
                radius = inner + (reach(a) - half - inner) * u
                loop.append(len(verts))
                verts.append(Vector((radius * math.cos(a), radius * math.sin(a), shape(u, a) + sign * half)))
            loops.append(loop)
        if sign > 0:
            loop = []
            for a in angles:
                loop.append(len(verts))
                verts.append(Vector((reach(a) * math.cos(a), reach(a) * math.sin(a), shape(1.0, a))))
            loops.append(loop)
    for lower, upper in zip(loops, loops[1:]):
        faces.extend([lower[j], lower[(j + 1) % segments], upper[(j + 1) % segments], upper[j]]
                     for j in range(segments))
    a, b, c = (verts[i] for i in faces[0][:3])
    if (b - a).cross(c - a).z < 0:
        faces = [list(reversed(f)) for f in faces]
    fig.part(node, pivot).add([frame @ v for v in verts], faces, mat)


def souwester(fig, m):
    kit = fig.kit
    frame = O.turned(HAT_O, pitch=HAT_TILT)
    kit.lathe(fig.part("HatCrown", "HeadPivot"), m["Rain"], frame, CROWN, segments=20)
    brim(fig, "HatBrim", m["RainLight"], frame, 0.34, brim_reach, 0.046, brim_shape)


def hair(fig, mat):
    """Dark hair under the hat: a cap low round the back of the head, a
    fringe under the brim, parted in the middle and swept in one wave to
    each temple, and a bunch of curls down each side to the shoulder."""
    kit, c = fig.kit, F.HEAD_C

    def spots(curls):
        return [(x, y, c.z + z, r) for x, y, z, r in curls]

    kit.blob(fig.part("Hair", "HeadPivot"), mat, c + Vector((0.0, -0.1, -0.08)), 0.5, (0.4, 0.27), (0.33, 0.27),
             res=4, ex=0.92, ey=0.92, ez=0.92)
    fringe = fig.part("HairFringe", "HeadPivot")
    for side, sx in F.SIDES:
        # a long wave from under the hat beside the parting, down and out past the brow to the temple, and
        # a curl there that joins it to the side curls: one curtain of hair down each side of the face
        kit.blob(fringe, mat, None, 0.17, 0.09, 0.085, res=3,
                 frame=O.turned(c + Vector((sx * 0.2, 0.235, 0.275)), roll=sx * 0.55, yaw=-sx * 0.42))
        O.lumps(kit, fringe, mat, spots(((0.4, 0.12, 0.15, 0.115),)), res=3, soft=1.0, sx=sx)
    O.lumps(kit, fig.part("HairBack", "HeadPivot"), mat,
            spots(((-0.27, -0.4, -0.28, 0.15), (0.0, -0.46, -0.3, 0.15), (0.27, -0.4, -0.28, 0.15))), soft=1.0)
    for side, sx in F.SIDES:
        O.lumps(kit, fig.part(f"HairSide_{side}", "HeadPivot"), mat,
                spots(((0.455, 0.01, 0.03, 0.14), (0.52, -0.03, -0.17, 0.155), (0.49, -0.07, -0.37, 0.14))), res=3,
                soft=1.0, sx=sx)


def raincoat(fig, m):
    """The coat body with its placket and buttons, the hood rolled round
    the neck and lying on the back, and the drawstrings."""
    kit = fig.kit
    body = O.coat(fig, m["Rain"], hem=m["RainDeep"])
    surface, core = body["body"], body["core"]
    O.front_strip(fig, "CoatPlacket", m["RainDeep"], surface, 0.0, 1.25, 0.6, 0.1, 0.034)
    placket = fig.surface("CoatPlacket")
    for z in (1.0, 0.82):  # below the toggles, so those read as hanging cords
        O.button(fig, "CoatButton", m["Hair"], O.on_body(placket, 0.0, z), 0.043, proud=0.8)
    # the hood: a chunky roll round the neck, lower at the front, where the chin comes down over it
    O.ring(kit, fig.part("HoodRoll", "BodyPivot"), m["RainLight"], O.turned(Vector((0.0, 0.0, 1.32)), pitch=-0.2),
           0.25, 0.088, segments=18, sides=6, scale_xy=(1.0, 0.92), squash=0.85)
    kit.blob(fig.part("Hood", "BodyPivot"), m["RainLight"], Vector((0.0, -0.21, 1.27)), 0.24, 0.12, 0.15, res=3,
             ex=0.9, ez=0.9, taper={"z": ("x", 0.25)})
    for side, sx in F.SIDES:
        points = []
        for x, z in ((0.1, 1.275), (0.105, 1.19), (0.1, 1.11)):
            hit, normal = O.on_body(surface, sx * x, z)
            points.append(hit + normal * 0.014)
        kit.tube(fig.part(f"Drawstring_{side}", "BodyPivot"), m["Cord"], points, [0.025] * len(points), segments=6,
                 cap_start=False)
        hit, normal = O.on_body(surface, sx * 0.1, 1.075)
        kit.blob(fig.part(f"Toggle_{side}", "BodyPivot"), m["Hair"], hit + normal * 0.018, 0.036, 0.034, 0.05, res=2)
    return body


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    raincoat(fig, m)
    F.limbs(fig, m["Rain"], m["Skin"], m["Rain"], m["Boots"], m["BootSoles"])
    head = F.head(fig, m["Skin"])
    # the brows a little lower and closer in than the gardeners', clear of the fringe
    O.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], ears=False,
           brow_points=((0.135, 0.186), (0.185, 0.187), (0.232, 0.166)))
    hair(fig, m["Hair"])
    souwester(fig, m)
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "CoatSkirt", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
