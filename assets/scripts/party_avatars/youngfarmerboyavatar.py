"""Mali farmer (`young-farmer-boy`): the farmer's boy.

`packages/ui/src/Avatar/assets/young-farmer-boy.webp` as a toy figure. A
child on the shared rig: the head is bigger and the body under it smaller
(a narrower chest and waist, thinner arms and legs, smaller hands, shorter
boots), with bigger eyes, a small nose, a wide grin and three freckles on
each cheek. His sandy hair is tousled: pointed locks swept across the
forehead under the brim, a lock sticking out in front of each ear and one
behind it. He wears the gardeners' straw sun hat far back (it grows with
the head, so it looks a size too big on him), the cream shirt with its open
collar, green bib overalls with gold buckles and brown wellingtons.
"""

import math

from mathutils import Vector

from party_avatars import figure as F
from party_avatars import gardener_parts as G

PREFIX = "YoungFarmerBoyAvatar_"
PORTRAIT = "young-farmer-boy"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Freckles": ("#d67a45", 0.6),
    "Hair": ("#c6883f", 0.55),  # sandy brown
    "Brows": ("#a5673a", 0.55),
    "Straw": ("#f4c152", 0.55),
    "StrawLight": ("#f9d470", 0.55),
    "HatBand": ("#379a50", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# a child's proportions on the shared pivots: a bigger head on a smaller body
HEAD_SCALE = 1.07
HEAD_C = Vector((0.0, 0.0, 1.71))
HEAD = dict(F.HEAD, rx=F.HEAD["rx"] * HEAD_SCALE, ry=tuple(r * HEAD_SCALE for r in F.HEAD["ry"]),
            rz=tuple(r * HEAD_SCALE for r in F.HEAD["rz"]))
REACH = HEAD["ry"][1] * 0.94  # the face plane, for `figure.on_face`
TORSO = dict(F.TORSO, rx=0.25)
WAIST = dict(F.WAIST, rx=0.268, ry=(0.2, 0.22))
ARM = dict(F.ARM, shoulder=0.103, elbow=0.09, wrist=0.085, hand=0.1)
LEG = dict(F.LEG, hip=0.136, knee=0.122, ankle=0.11)
BOOT = dict(F.BOOT, top=0.3, radius=0.132, rim=0.139)


def sun_hat(fig, straw, band, brim, centre, scale):
    """`figure.sun_hat` for a head `scale` times the size at `centre`: the
    whole hat grows with the head, so it sits on it as the default's does."""
    kit, n, s = fig.kit, F.NAMES, scale
    axis = Vector((0.0, -math.sin(F.HAT_TILT), math.cos(F.HAT_TILT)))
    frame = kit.frame_from(centre + (F.HAT_O - F.HEAD_C) * s, axis, (0.0, 1.0, 0.0))
    crown = ((0.335, -0.3), (0.34, 0.0), (0.335, 0.16), (0.312, 0.24), (0.245, 0.298), (0.125, 0.324), (0.0, 0.33))
    kit.lathe(fig.part(n["crown"], "HeadPivot"), straw, frame, [(r * s, z * s) for r, z in crown], segments=20)
    fig.band(n["band"], band, frame @ Vector((0.0, 0.0, 0.1 * s)), frame.to_3x3() @ Vector((0.0, 0.0, 1.0)),
             0.338 * s, 0.072 * s, bulge=0.014 * s, segments=20)
    fig.brim(n["brim"], brim, frame, 0.29 * s, 0.6 * s, 0.042 * s, lambda u, angle: F.brim_shape(u, angle) * s,
             segments=30, rings=3)


def lock_on(fig, part, mat, head, centre, root, tip, width, thickness, lift=0.25, point=0.5):
    """A pointed lock lying on the head: `root` and `tip` are (x, z)
    offsets from `centre` on the face plane, cast onto the head; the lock
    stands `lift` of its thickness clear of it."""
    hits = [head.project(centre, F.on_face(x, centre.z + z, centre, REACH)) for x, z in (root, tip)]
    normal = (hits[0][1] + hits[1][1]).normalized()
    start, end = (hit + normal * (thickness * lift) for hit, _ in hits)
    G.tuft(fig.kit, part, mat, start, end, width, thickness, face=normal, point=point)


def hair(fig, mat, head, c):
    """Tousled hair: the cap behind the ears, four big locks of different
    lengths swept across the forehead toward his left, and locks sticking
    out round each ear."""
    kit = fig.kit
    G.hair_cap(fig, mat, c, scale=HEAD_SCALE, res=4)
    fringe = fig.part("HairFringe", "HeadPivot")
    for root, tip, width in (((-0.2, 0.38), (-0.36, 0.235), 0.25), ((0.0, 0.39), (-0.17, 0.275), 0.25),
                             ((0.2, 0.39), (0.04, 0.25), 0.26), ((0.36, 0.34), (0.25, 0.265), 0.22)):
        lock_on(fig, fringe, mat, head, c, root, tip, width, 0.12)
    for side, sx in F.SIDES:
        part = fig.part(f"HairSide_{side}", "HeadPivot")
        kit.blob(part, mat, c + Vector((sx * 0.42, 0.06, 0.09)), 0.12, 0.16, 0.125, res=2, ex=0.85, ey=0.85, ez=0.85)
        # a lock in front of the ear and one behind it, pointing out and down
        G.tuft(kit, part, mat, c + Vector((sx * 0.43, 0.13, 0.07)), c + Vector((sx * 0.57, 0.17, -0.1)), 0.17,
               0.12, face=(sx, 0.3, 0.0))
        G.tuft(kit, part, mat, c + Vector((sx * 0.44, -0.1, 0.04)), c + Vector((sx * 0.585, -0.16, -0.15)), 0.18,
               0.12, face=(sx, -0.3, 0.0))


def freckles(fig, mat, head, c):
    """Three round freckles on each cheek, under the eye."""
    kit = fig.kit
    for side, sx in F.SIDES:
        part = fig.part(f"Freckles_{side}", "HeadPivot")
        for x, z in ((0.255, -0.135), (0.33, -0.105), (0.325, -0.185)):
            kit.pad(part, mat, head, F.on_face(sx * x, c.z + z, c, REACH), c, 0.029, 0.029, 0.008, rim=0.008,
                    segments=8, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.75, None))


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"], torso=TORSO, waist=WAIST)
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"], arm=ARM, leg=LEG, boot=BOOT)

    head = F.head(fig, m["Skin"], centre=c, shape=HEAD)
    G.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Brows"], centre=c, reach=REACH,
           eye_x=0.215, eye_z=0.01, eye_size=(0.235, 0.158), glint_size=0.064, blush=None, nose=0.04,
           nose_z=-0.085, ear_size=0.105, ear_at=(0.475, 0.0, -0.06), smile_width=0.064, smile_z=-0.185,
           smile_dip=0.036, brow_points=((0.165, 0.178), (0.22, 0.18), (0.268, 0.158)))
    freckles(fig, m["Freckles"], head, c)
    hair(fig, m["Hair"], head, c)

    sun_hat(fig, m["Straw"], m["HatBand"], m["StrawLight"], c, HEAD_SCALE)
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
