"""Gljivko (`mushroom-sprite`): the toadstool sprite of the portraits.

`packages/ui/src/Avatar/assets/mushroom-sprite.webp` as a toy figure. The
cap is the silhouette: a tall red toadstool bell with big cream-tan spots,
wider than the shoulders. Its rim arches up over the face, so the game
camera sees the face under it, and hangs to eye level beside and behind it,
where the tan gills show as a band under the red. Under it a round peach
face with no nose or ears, rosy cheeks and a smile; a broad collar of green
leaves over the shoulders, closed by a wooden button; a cream body, arms
and legs, and little wooden-brown shoes.

The cap hangs from the head and turns with it; the leaf collar lies on the
shoulders and stays with the body.
"""

import math

from mathutils import Vector

from party_avatars import costume_parts as C
from party_avatars import figure as F

PREFIX = "MushroomSpriteAvatar_"
PORTRAIT = "mushroom-sprite"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Body": ("#f3deb2", 0.8),
    "Skin": ("#f7c998", 0.6),
    "Rosy": ("#f6a07c", 0.6),
    "Cap": ("#ef3d2c", 0.45),
    "Spots": ("#f1d7a8", 0.55),
    "Gills": ("#e6bc7c", 0.7),
    "Leaf": ("#4ea43c", 0.6),
    "LeafLight": ("#6fc04a", 0.6),
    "Wood": ("#a8603a", 0.55),
    "WoodDark": ("#8f5530", 0.55),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# the head is a little smaller and lower than the gardener's: the bell needs the height
HEAD_C = Vector((0.0, 0.0, 1.63))
HEAD = C.small_head(0.96)
CAP_O = Vector((0.0, -0.02, 1.775))
CAP_TILT = 0.2
CAP_R = 0.63
CAP_H = 0.655
# the rim arches over the face: this much higher, and this fraction shorter, at the front
CAP_ARCH = (0.15, 0.11)
GILL_LIP = 0.095  # the gills hang this far below the red rim at the sides and the back
# short shoes: the shin runs lower and the boot ends at the ankle
LEG = dict(F.LEG, ankle_z=0.14)
SHOE = dict(F.BOOT, top=0.25, toe_cap=(0.08, 0.17))
# the body: one bell from the shoulders out to a rolled hem, like the foot of a stalk
STALK = [(0.0, 0.52), (0.25, 0.52), (0.325, 0.542), (0.345, 0.585), (0.335, 0.65), (0.302, 0.8), (0.274, 0.98),
         (0.262, 1.12), (0.24, 1.24), (0.17, 1.32), (0.0, 1.345)]
# spots as (angle from the top of the cap, angle round it with 90 = front, angular radius)
SPOTS = ((0.3, 105, 0.34), (1.0, 32, 0.3), (1.04, 150, 0.31), (0.96, 212, 0.29), (1.04, 275, 0.31), (0.98, 338, 0.28))


def revolve(part, mat, frame, profile, segments, rim):
    """`kit.lathe` whose rings follow the rim: `profile` is (radius, z,
    weight) and `rim(angle)` returns (rise, fraction to pull in), applied
    by each ring's weight. A radius of 0 makes a pole."""
    verts, faces, rings = [], [], []
    for radius, z, weight in profile:
        if radius <= 1e-9:
            rings.append([len(verts)])
            verts.append(Vector((0.0, 0.0, z)))
            continue
        ring = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            rise, pull = rim(a)
            r = radius * (1.0 - weight * pull)
            ring.append(len(verts))
            verts.append(Vector((r * math.cos(a), r * math.sin(a), z + weight * rise)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        if len(upper) == 1:
            faces.extend([lower[j], lower[(j + 1) % segments], upper[0]] for j in range(segments))
        else:
            faces.extend([lower[j], lower[(j + 1) % segments], upper[(j + 1) % segments], upper[j]]
                         for j in range(segments))
    part.add([frame @ v for v in verts], faces, mat)


def cap(fig, red, spots, gills):
    """The toadstool cap: a tall bell with a rolled rim that arches over
    the face and hangs to eye level beside it; the gills, a funnel from the
    rim in to the head whose edge hangs below the red as a pale band at the
    sides and the back; and the spots."""
    kit = fig.kit
    frame = C.tilted(CAP_O, CAP_TILT)
    r, h = CAP_R, CAP_H

    def front(a):
        return max(0.0, math.sin(a)) ** 2

    def arch(a):
        return CAP_ARCH[0] * front(a), CAP_ARCH[1] * front(a)

    bell = [(r - 0.045, -0.08, 1.0), (r - 0.008, -0.045, 1.0), (r, 0.0, 1.0), (r - 0.02, 0.08, 0.85),
            (r - 0.1, 0.24, 0.5), (r - 0.24, 0.45, 0.15), (r - 0.4, 0.6, 0.0), (r - 0.55, h - 0.01, 0.0),
            (0.0, h, 0.0)]
    revolve(fig.part("Cap", "HeadPivot"), red, frame, bell, 24, arch)
    # the gills: from inside the head out and down to their edge, then up its outside to under the rim
    under = [(0.33, -0.06, 0.0, 0.6), (r - 0.17, -0.075, 0.7, 0.9), (r - 0.082, -0.07, 1.0, 1.0),
             (r - 0.052, -0.076, 1.0, 1.0), (r - 0.03, -0.06, 0.9, 1.0), (r - 0.03, -0.035, 0.0, 1.0)]

    def gill_ring(k):
        _, _, hang, follow = under[k]

        def rim(a):
            up, pull = arch(a)
            down = GILL_LIP * (1.0 - max(0.0, math.sin(a)) ** 1.5)
            return up * follow - down * hang, pull * follow
        return rim

    part = fig.part("CapGills", "HeadPivot")
    verts, faces, rings = [], [], []
    for k, (radius, z, _, _) in enumerate(under):
        rim = gill_ring(k)
        ring = []
        for j in range(24):
            a = 2 * math.pi * j / 24
            up, pull = rim(a)
            ring.append(len(verts))
            verts.append(Vector((radius * (1.0 - pull) * math.cos(a), radius * (1.0 - pull) * math.sin(a), z + up)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        faces.extend([lower[j], lower[(j + 1) % 24], upper[(j + 1) % 24], upper[j]] for j in range(24))
    part.add([frame @ v for v in verts], faces, gills)

    surface = kit.Surface(fig.part("Cap"))
    core = frame @ Vector((0.0, 0.0, 0.2))
    part = fig.part("CapSpots", "HeadPivot")
    for polar, around, radius in SPOTS:
        a = math.radians(around)
        direction = frame.to_3x3() @ Vector((math.sin(polar) * math.cos(a), math.sin(polar) * math.sin(a),
                                              math.cos(polar)))
        kit.spot(part, spots, surface, core, direction, radius, lift=0.014, tuck=0.014, segments=12)


def leaf_collar(fig, leaf, light, wood):
    """Six leaves round the neck, the two front ones long and pointing down
    and out over the chest, and the wooden button that closes them."""
    kit = fig.kit
    # (angle round the neck with 90 = front, reach, drop, width)
    leaves = ((60, 0.29, 0.36, 0.32), (120, 0.29, 0.36, 0.32), (8, 0.4, 0.2, 0.3), (172, 0.4, 0.2, 0.3),
              (-55, 0.34, 0.23, 0.3), (235, 0.34, 0.23, 0.3), (-90, 0.26, 0.3, 0.3))
    for index, (around, reach, drop, width) in enumerate(leaves):
        a = math.radians(around)
        out = Vector((math.cos(a), math.sin(a) * 0.82, 0.0))
        root = Vector((0.0, 0.0, 1.335)) + out * 0.09
        tip = Vector((0.0, 0.0, 1.335 - drop)) + out * (0.11 + reach)
        kit_part = fig.part("LeafCollar" if index % 2 == 0 else "LeafCollarLight", "BodyPivot")
        C.leaf(kit, kit_part, leaf if index % 2 == 0 else light, root, tip, out + Vector((0.0, 0.0, 1.2)), width,
               0.07, res=3, point=0.5, belly=0.035)
    kit.blob(fig.part("Button", "BodyPivot"), wood, Vector((0.0, 0.272, 1.185)), 0.062, 0.04, 0.062, res=2)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    # the stalk: a cream body, arms and legs, wooden shoes
    kit.lathe(fig.part("Torso", "BodyPivot"), m["Body"], C.Matrix.Identity(4), STALK, segments=20,
              scale_xy=(1.0, 0.8))
    F.limbs(fig, m["Body"], m["Body"], m["Body"], m["Wood"], m["WoodDark"], leg=LEG, boot=SHOE)
    leaf_collar(fig, m["Leaf"], m["LeafLight"], m["Wood"])

    head = F.head(fig, m["Skin"], centre=c, shape=HEAD)
    C.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], brow=m["Wood"], centre=c, reach=HEAD["ry"][1] * 0.94,
           nose=None, ears=False, smile_width=0.06, smile_z=-0.15, smile_dip=0.034,
           brow_points=((0.15, 0.166), (0.205, 0.168), (0.255, 0.146)))
    cap(fig, m["Cap"], m["Spots"], m["Gills"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Torso", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
