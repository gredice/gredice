"""Vrtna žabica (`garden-frog`): the frog of the portraits, sitting on four legs.

`packages/ui/src/Avatar/assets/garden-frog.webp` as a real frog that hops
(`figure.HOPPER_RIG`, kind "hopper"), not a figure on two legs. It is the
garden's own frog (`party_animals/frog.py`), bigger and cuter: a squat
pear of a body that sits on its rump with the chest up, and a big wide head
over the front of it. Two round eye domes bulge out of the top of the head,
each a green lid round a cream eye with a big ink pupil and a glint. The
lower face is cream, a big square chin about as tall as the green band over
it, and its top edge is the mouth: a wide ink smile right across the front
of the face, pressed into it so it reads as a line, with two small nostrils
over it. A lighter lime patch lies on each cheek, beside the mouth's corner
and under the eye dome. The cream runs on from the chin down a full chest
between the front legs, one bib from the game camera. Soft darker spots lie
on the back and one on top of each haunch, which is what the game camera
sees from behind, under the hat.

The portrait's leaf-green bucket hat is worn far back, like the gardeners'
sun hats: a big round crown behind the eye domes and a soft brim, much
wider than the head, that flops at the sides. At the front it is a short
lip that stands up behind the domes, so the eyes stay in front of the hat
from the game camera; at the back it is a little shorter and flatter, so
it clears the back and the haunches when the frog looks up. From above the
round brim is the frog's signature.

The short front legs stand under the chin on light green hands, with the
chest low between them. The long hind legs fold beside the body into fat
haunches: a big hip ball high on each flank, the thigh forward and out to a
knee that stands clear of the body (the frog's outline from the front and
from behind), the shin back under it to the heel, and a long webbed foot
that fans out beyond the knee. The foot is arched, heel up and toes on the
ground, with the web cut deep between its three toes, so a kicked foot
reads as a curled webbed foot. Hands and feet are light and end in flat
round toe pads (balls show mostly their shaded sides and go khaki in the
game light).

The code (`gardenAvatarBugRig.ts`) pitches and lifts the body pivot in a
hop, swings each hind leg 0.9 rad back about its hip and each front leg
0.5 rad forward about its shoulder, splays all four 0.5 rad under a crouch,
and nods the head 0.41 rad. Every leg starts in a ball on its pivot, deep
in the body. The body pivot is far back, over the heels, and behind it the
rump's base is a rocker that rises at the angle the frog sits up by: so
sitting up, and the first and last frames of a jump, roll the frog onto
its rump and not into the ground. The hips are high in the flanks, with
the toes no more than 0.4 in front of them, so the kick lifts the feet
clear of the ground at the top of a hop while they still push off at
take-off; each foot's inner edge is under its hip and each hand under its
shoulder, so the splay of a crouch leaves them on the ground. The neck
pivot is low at the back of the head, and the back slopes away steeply
behind it, so the hat's brim clears the back when the frog looks up.
"""

import math

from mathutils import Vector

from party_animals import frog as garden_frog
from party_avatars import bug_parts as B
from party_avatars import figure as F

PREFIX = "GardenFrogAvatar_"
PORTRAIT = "garden-frog"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True
KIND = "hopper"

# On-screen colour of a sunlit face and roughness, per material role. The
# skin is the garden frog's green (`party_animals/frog.py`) warmed toward
# the portrait's yellow-lime at the same value, so it stays darker than the
# grass; the hat is a deeper leaf green, so it stands off both the frog and
# the grass (a yellower one, nearer the portrait's, goes olive drab in the
# game light). The cream is lighter and a little warmer than the garden
# frog's: the chin and chest are mostly seen in the head's shade, which the
# game tints violet.
COLOURS = {
    "Skin": ("#62c43c", 0.5),
    "Cheek": ("#9ce24c", 0.5),  # the lighter lime patch on each cheek
    "Light": ("#bfe45a", 0.5),  # hands and feet
    "Dark": ("#2e9338", 0.55),  # nostrils and the spots on the back and haunches
    "Cream": ("#fae4a6", 0.55),  # lower face, chest and belly
    "Hat": ("#56a636", 0.8),
    "EyeWhite": ("#fbf0d8", 0.4),
    "Ink": ("#5c4590", 0.35),  # pupils and smile
    "Glint": ("#fff4dc", 0.35),
}

# Pivots, in the rest pose (R side where there are two).
BODY_PIVOT = Vector((0.0, -0.22, 0.34))
NECK = Vector((0.0, 0.05, 0.42))
SHOULDER = Vector((0.19, 0.17, 0.28))
HIP = Vector((0.27, -0.2, 0.28))

# Body: a pear on its rump. BODY_RISE shears it, chest up and rump down, and
# whatever would go under the ground lies on it.
BODY_C = Vector((0.0, -0.13, 0.27))
BODY = dict(rx=0.34, ry=(0.42, 0.45), rz=(0.27, 0.21), ex=0.92, ey=0.9, ez=(0.7, 0.9), res=8,
            taper={"y": ("x", -0.1)})
BODY_RISE = 0.36
# The underside of the chest rises at this fraction of BODY_RISE, so the
# chest stays full and low between the front legs (the cream bib).
CHEST = 0.3
# The rump's base is a rocker: behind the body pivot it rises at the angle the
# frog sits up by, so sitting up rolls it onto the rump, not into the ground.
ROCKER = 0.12
BELLY = dict(core=(0.0, 0.08, 0.06), direction=(0.0, 1.0, -0.15), radius=0.72, squash=(1.5, 1.0))
# Back spots: (direction from the body centre, angular radius, squash, harmonics)
SPOTS = (((-0.42, -1.0, 0.7), 0.27, (1.0, 1.2), ((2, 0.14, 0.4), (3, 0.08, 1.1))),
         ((0.38, -1.0, 0.3), 0.23, (1.0, 1.15), ((2, 0.15, 1.5), (3, 0.07, 0.3))),
         ((-0.2, -1.0, -0.12), 0.17, (1.0, 1.1), ((2, 0.12, 2.2), (3, 0.06, 0.9))))

# Head: wide and low, the face tipped up a little (the taper).
HEAD_C = Vector((0.0, 0.18, 0.57))
HEAD = dict(rx=0.4, ry=(0.33, 0.3), rz=(0.25, 0.23), ex=0.9, ey=(0.9, 0.86), ez=(0.66, 0.92), res=8,
            taper={"z": ("y", -0.16)})
# Eye domes: balls half set into the top of the head (R side), and the eyes
# on them as exact caps of the ball: (up, across) half angles and the heights
# over the ball at ring fractions EYE_RINGS (the last ring tucks under).
DOME_C = Vector((0.2, 0.33, 0.705))
DOME_R = 0.155
EYE_DIR = Vector((0.2, 1.0, 0.3))  # out, forward, up
EYE_RINGS = (0.0, 0.7, 0.92, 1.0)
WHITE_ANG, WHITE_LIFT = (0.95, 0.9), (0.014, 0.014, 0.01, -0.012)
PUPIL_ANG, PUPIL_LIFT = (0.58, 0.53), (0.03, 0.029, 0.024, 0.006)
# glint: up and toward the viewer's left (+X), as fractions of the pupil's half angles
GLINT_AT, GLINT_ANG, GLINT_LIFT = (0.36, 0.32), (0.2, 0.19), (0.04, 0.039, 0.02)
# Lower face: a cream pad whose top edge is the mouth (in the pad's plane: u
# up, v across; the mouth rises SMILE_K * v^2 to its corners, SMILE_W out,
# and beyond them the cream falls away at CHEEK_FALL round the cheeks).
FACE_AT = Vector((0.0, 1.0, -0.32))  # from the head centre
FACE_U, FACE_V = 0.42, 0.37
SMILE_UP, SMILE_K, SMILE_W = 0.075, 0.85, 0.2
CHEEK_FALL = 0.6
NOSTRIL = (0.05, 0.09, 0.03)  # x, z from the head centre, radius
# The smile is the shared ink tube, pressed into the face: half of it shows.
SMILE_LIFT = -0.012
# Cheek patches (R side): direction from the head centre, angular radius, squash
CHEEK = ((1.0, 0.72, 0.0), 0.19, (1.0, 1.2))

# Bucket hat, worn far back: the frame's origin and how far it is tipped.
HAT_O = Vector((0.0, 0.04, 0.8))
HAT_TILT = 0.36
HAT_CROWN = [(0.285, -0.2), (0.29, 0.0), (0.284, 0.09), (0.264, 0.158), (0.216, 0.204), (0.114, 0.228), (0.0, 0.233)]
# The brim is much wider than the head and flops at the sides; at the front
# it keeps its short standing lip, behind the eye domes; at the back it is
# a little shorter and flatter, so it clears the back when the frog looks up.
HAT_BRIM = dict(inner=0.26, outer=(0.52, 0.445, 0.47), thickness=0.048)  # outer: sides, front, back
HAT_DROOP = (0.15, 0.0, 0.07)  # how far the brim's edge hangs: sides, front, back

# Front legs: shoulder ball, wrist, and the hand on the ground (R side).
WRIST = Vector((0.215, 0.31, 0.1))
ARM_R = (0.108, 0.086)
HAND = dict(along=(0.2, 1.0), back=0.06, length=0.2, width=0.2, thickness=0.072, toe=0.036)
# Hind legs: hip ball, knee, heel, and the long webbed foot (R side). The
# toes stay within 0.4 in front of the hip (the kick turns them down).
KNEE = Vector((0.44, 0.1, 0.235))
HEEL = Vector((0.375, -0.22, 0.085))
LEG_R = (0.165, 0.118, 0.085)  # hip, knee, heel
FOOT = dict(along=(0.6, 1.0), back=0.03, length=0.42, width=0.25, thickness=0.08, toe=0.045)
# The foot is arched: its toes lie on the ground, and the first FOOT_ARCH[0]
# of its length curves up to the heel, FOOT_ARCH[1] up at the heel end. So
# when it kicks, it shows as a curled webbed foot, not a flat blade.
FOOT_ARCH = (0.75, 0.075)
# a soft spot on top of each haunch: direction from the middle of the thigh, angular radius
HAUNCH_SPOT = ((0.35, -0.1, 1.0), 0.46)


TOE_FLAT = 0.66  # toe pads are discs, not balls: their tops face the light


def relative(point):
    return tuple(Vector(point) - BODY_PIVOT)


PIVOTS = {"BodyPivot": tuple(BODY_PIVOT), "HeadPivot": relative(NECK)}
for _side, _sx in F.SIDES:
    PIVOTS[f"FrontLegPivot_{_side}"] = relative((_sx * SHOULDER.x, SHOULDER.y, SHOULDER.z))
    PIVOTS[f"HindLegPivot_{_side}"] = relative((_sx * HIP.x, HIP.y, HIP.z))


def side(point, sx):
    """`point` (authored for the R side) on the side `sx`."""
    return Vector((sx * point[0], point[1], point[2]))


def sit(p, d):
    """The body's deform: chest up (its underside less, so it stays full),
    rump down, flat where it meets the ground in front of the body pivot and
    a rocker behind it."""
    rise = BODY_RISE
    if p.y > 0.0:
        t = min(1.0, max(0.0, (p.z + 0.14) / 0.22))
        rise *= CHEST + (1.0 - CHEST) * t * t * (3.0 - 2.0 * t)
    rocker = ROCKER * max(0.0, BODY_PIVOT.y - BODY_C.y - p.y)
    p.z = max(p.z + rise * p.y, rocker - BODY_C.z)
    return p


def mouth(v):
    """The top edge of the cream at `v` across: the smile, then the cheeks."""
    v = abs(v)
    if v <= SMILE_W:
        return SMILE_UP + SMILE_K * v * v
    return SMILE_UP + SMILE_K * SMILE_W * SMILE_W - CHEEK_FALL * (v - SMILE_W)


def face_outline(a):
    """Radius of the lower-face pad at angle `a` (0 up): inside both the
    mouth line and the ellipse under it."""
    cu, sv = math.cos(a), math.sin(a)
    lo, hi = 0.0, 1.0
    for _ in range(40):
        t = (lo + hi) / 2
        u, v = cu * t, sv * t
        inside = (u / FACE_U) ** 2 + (v / FACE_V) ** 2 <= 1.0 and u <= mouth(v)
        lo, hi = (t, hi) if inside else (lo, t)
    return lo


def round_hat(values, angle):
    """A (sides, front, back) brim value at `angle` round the hat (pi / 2 =
    forward)."""
    sides, front, back = values
    forward = math.sin(angle)
    return sides + ((front if forward > 0 else back) - sides) * forward * forward


def brim_shape(u, angle):
    """The bucket hat's soft brim: it hangs all round, except at the front,
    where it stands up behind the eye domes."""
    return -round_hat(HAT_DROOP, angle) * u ** 1.3 + 0.022 * math.sin(3 * angle + 0.6) * u


def brim_reach(angle):
    """The brim's outer radius at `angle` round the hat (pi / 2 = forward)."""
    return round_hat(HAT_BRIM["outer"], angle)


def bucket_brim(part, material, frame, inner, reach, thickness, shape, segments=30, rings=3):
    """`Figure.brim` with an outer radius that changes round the hat:
    `reach(angle)`. A closed annulus with a rolled rim; `shape(u, angle)` is
    its rise at fraction `u` of the way out."""
    half = thickness / 2
    angles = [2 * math.pi * j / segments for j in range(segments)]
    verts, faces, loops = [], [], []

    def loop(u, sign, rim=False):
        ids = []
        for a in angles:
            radius = reach(a) if rim else inner + (reach(a) - half - inner) * u
            ids.append(len(verts))
            verts.append(Vector((radius * math.cos(a), radius * math.sin(a), shape(u, a) + sign * half)))
        loops.append(ids)

    for k in range(rings + 1):  # the top side out to the rim
        loop(k / rings, 1.0)
    loop(1.0, 0.0, rim=True)
    loop(1.0, -1.0)  # the underside, straight back in
    loop(0.0, -1.0)
    for lower, upper in zip(loops, loops[1:]):
        faces.extend([lower[j], lower[(j + 1) % segments], upper[(j + 1) % segments], upper[j]]
                     for j in range(segments))
    a, b, c = (verts[i] for i in faces[0][:3])
    if (b - a).cross(c - a).z < 0:
        faces = [list(reversed(f)) for f in faces]
    part.add([frame @ v for v in verts], faces, material)


def webbed(kit, pad, toes, material, toe_material, sx, anchor, along, back, length, width, thickness, toe,
           arch=None, rings=(0.55, 0.88), web=0.66):
    """A webbed hand or foot flat on the ground: a fan-shaped pillow from a
    narrow heel to three toes with the web between them, and a round toe pad
    on each tip. It runs `along` (x, y) from `back` behind `anchor`, the
    wrist or heel it hangs from (both for the R side). With `arch` (the
    fraction of the length that curves, from the heel; the rise at the heel
    end), the part behind the toes curves up to the heel. `web` is how far
    forward the web reaches between the toes, as a fraction of the half
    length; `rings` are the slab's inner rings."""
    forward = Vector((sx * along[0], along[1], 0.0)).normalized()
    origin = Vector((sx * anchor[0], anchor[1], thickness / 2)) + forward * (length / 2 - back)
    frame = kit.frame_from(origin, (0.0, 0.0, 1.0), forward)  # local y along the foot, z up
    h, w = length / 2, width / 2
    tips = [(-0.86 * w, 0.62 * h), (0.0, h), (0.86 * w, 0.62 * h)]
    outline = [(0.0, -h), (-0.42 * w, -0.8 * h), (-0.66 * w, -0.1 * h), tips[0], (-0.42 * w, web * h), tips[1],
               (0.42 * w, web * h), tips[2], (0.66 * w, -0.1 * h), (0.42 * w, -0.8 * h)]
    first = len(pad.verts), len(toes.verts)
    kit.slab(pad, material, frame, outline, thickness, segments=26, rings=rings)
    for x, y in tips:
        kit.blob(toes, toe_material, frame @ Vector((x * 0.94, y * 0.94, toe * TOE_FLAT - thickness / 2)), toe, toe,
                 toe * TOE_FLAT, res=2)
    if arch:
        curved, rise = arch
        start = origin - forward * h  # the heel end
        for part, begin in zip((pad, toes), first):
            for v in part.verts[begin:]:
                t = 1.0 - (v - start).dot(forward) / (curved * length)
                if t > 0.0:
                    v.z += rise * t * t


def dome_eye(kit, fig, name, sx):
    """An eye dome: a green ball (the lid), a cream eye, a big ink pupil and
    a glint at the viewer's upper left, each an exact cap of the ball."""
    m = fig.m
    centre = side(DOME_C, sx)
    kit.blob(fig.part(f"EyeLid_{name}", "HeadPivot"), m["Skin"], centre, DOME_R, DOME_R, DOME_R, res=5)
    look = side(EYE_DIR, sx).normalized()
    cap = garden_frog.sphere_cap
    cap(kit, fig.part(f"EyeWhite_{name}", "HeadPivot"), m["EyeWhite"], centre, look, DOME_R, *WHITE_ANG, EYE_RINGS,
        WHITE_LIFT, segments=20)
    cap(kit, fig.part(f"Eye_{name}", "HeadPivot"), m["Ink"], centre, look, DOME_R, *PUPIL_ANG, EYE_RINGS, PUPIL_LIFT,
        segments=16)
    up = Vector((0.0, 0.0, 1.0)) - look * look.z
    up.normalize()
    left = Vector((1.0, 0.0, 0.0)) - look * look.x - up * up.x
    left.normalize()
    axis = (look + up * math.tan(PUPIL_ANG[0] * GLINT_AT[0]) + left * math.tan(PUPIL_ANG[1] * GLINT_AT[1])).normalized()
    cap(kit, fig.part(f"EyeGlint_{name}", "HeadPivot"), m["Glint"], centre, axis, DOME_R, *GLINT_ANG, (0.0, 0.7, 1.0),
        GLINT_LIFT, segments=10)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS, kind=KIND, pivots=PIVOTS)
    m = fig.m

    # body: a pear on its rump, the cream chest and belly, two soft spots on the back
    kit.blob(fig.part("Body", "BodyPivot"), m["Skin"], BODY_C, deform=sit, **BODY)
    body = kit.Surface(fig.part("Body"))
    kit.decal(fig.part("Belly", "BodyPivot"), m["Cream"], body, BODY_C + Vector(BELLY["core"]), BELLY["direction"],
              BELLY["radius"], squash=BELLY["squash"], rings=5, segments=24, inner_segments=16, lift=0.016,
              tuck=0.012, shoulder=0.03)
    for direction, radius, squash, harmonics in SPOTS:
        kit.decal(fig.part("BackSpots", "BodyPivot"), m["Dark"], body, BODY_C, direction, radius, squash=squash,
                  harmonics=harmonics, rings=2, segments=14, inner_segments=7, lift=0.012, tuck=0.012, shoulder=0.03)

    # front legs: shoulder ball to the wrist, and a webbed hand
    for name, sx in F.SIDES:
        kit.capsule(fig.part(f"FrontLeg_{name}", f"FrontLegPivot_{name}"), m["Skin"], side(SHOULDER, sx), ARM_R[0],
                    side(WRIST, sx), ARM_R[1], segments=10, arc=3, mid=1)
        webbed(kit, fig.part(f"Hand_{name}", f"FrontLegPivot_{name}"),
               fig.part(f"HandToes_{name}", f"FrontLegPivot_{name}"), m["Light"], m["Light"], sx, WRIST,
               rings=(0.72,), **HAND)

    # hind legs: thigh forward from the hip ball to the knee, shin back to
    # the heel, and the long webbed foot along the ground
    for name, sx in F.SIDES:
        leg = fig.part(f"HindLeg_{name}", f"HindLegPivot_{name}")
        kit.capsule(leg, m["Skin"], side(HIP, sx), LEG_R[0], side(KNEE, sx), LEG_R[1], segments=12, arc=3, mid=1)
        kit.capsule(leg, m["Skin"], side(KNEE, sx), LEG_R[1] * 0.92, side(HEEL, sx), LEG_R[2], segments=10, arc=3,
                    mid=1)
        webbed(kit, fig.part(f"HindFoot_{name}", f"HindLegPivot_{name}"),
               fig.part(f"HindToes_{name}", f"HindLegPivot_{name}"), m["Light"], m["Light"], sx, HEEL,
               arch=FOOT_ARCH, web=0.46, **FOOT)
        direction, radius = HAUNCH_SPOT
        kit.decal(fig.part(f"HaunchSpot_{name}", f"HindLegPivot_{name}"), m["Dark"], kit.Surface(leg),
                  (side(HIP, sx) + side(KNEE, sx)) / 2, side(direction, sx), radius, squash=(1.25, 1.0), rings=2,
                  segments=14, inner_segments=7, lift=0.012, tuck=0.012, shoulder=0.03)

    # head, its cream lower face, the smile along the top of the cream, nostrils
    kit.blob(fig.part("Head", "HeadPivot"), m["Skin"], HEAD_C, **HEAD)
    head = kit.Surface(fig.part("Head"))
    at, normal = head.hit(HEAD_C, FACE_AT)
    up = Vector((0.0, 0.0, 1.0)) - normal * normal.z
    up.normalize()
    across = normal.cross(up).normalized()
    kit.pad(fig.part("Muzzle", "HeadPivot"), m["Cream"], head, at, HEAD_C, 1.0, 1.0, 0.016, u_hint=(0, 0, 1),
            rim=0.012, segments=30, rings=(0.0, 0.22, 0.42, 0.6, 0.76, 0.9, 1.0),
            lift=(1.0, 1.0, 1.0, 1.0, 0.95, 0.6, None), outline=face_outline)
    face = fig.surface("Head", "Muzzle")
    points = [face.project(HEAD_C, at + up * mouth(t * SMILE_W) + across * (t * SMILE_W))[0]
              for t in (-1.0, -0.75, -0.5, -0.25, 0.0, 0.25, 0.5, 0.75, 1.0)]
    kit.smile(fig.part("Smile", "HeadPivot"), m["Ink"], face, points, F.SMILE_R, lift=SMILE_LIFT,
              segments=F.SMILE_SEGMENTS)
    x, z, radius = NOSTRIL
    for name, sx in F.SIDES:
        kit.pad(fig.part("Nostrils", "HeadPivot"), m["Dark"], head, HEAD_C + Vector((sx * x, 0.6, z)), HEAD_C,
                radius * 0.85, radius, 0.008, rim=0.008, segments=10, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.8, None))

    # a lighter lime patch on each cheek, beside the mouth's corner and under the eye dome
    direction, radius, squash = CHEEK
    for name, sx in F.SIDES:
        kit.decal(fig.part(f"Cheek_{name}", "HeadPivot"), m["Cheek"], head, HEAD_C, side(direction, sx), radius,
                  squash=squash, rings=2, segments=12, inner_segments=6, lift=0.01, tuck=0.012, shoulder=0.03)

    # eye domes with their eyes
    for name, sx in F.SIDES:
        dome_eye(kit, fig, name, sx)

    # bucket hat, far back on the head
    axis = Vector((0.0, -math.sin(HAT_TILT), math.cos(HAT_TILT)))
    frame = kit.frame_from(HAT_O, axis, (0.0, 1.0, 0.0))
    kit.lathe(fig.part("HatCrown", "HeadPivot"), m["Hat"], frame, HAT_CROWN, segments=24)
    bucket_brim(fig.part("HatBrim", "HeadPivot"), m["Hat"], frame, HAT_BRIM["inner"], brim_reach,
                HAT_BRIM["thickness"], brim_shape, segments=30, rings=3)

    fig.finish(party_style)


def poses():
    """The hopper's motion extremes. A hop has no walk, so the two walk
    tiles of the preview sheets (`party-avatar-preview.py`) show the top of
    a hop and the take-off."""
    motion = F.hopper_poses(PREFIX)
    return {**motion, "walk +": motion["top of a hop"], "walk -": motion["take-off"]}


def check(kit):
    legs = [f"{leg}_{name}" for leg in ("FrontLeg", "HindLeg") for name in "LR"]
    feet = [f"{foot}_{name}" for foot in ("Hand", "HindFoot") for name in "LR"]
    joints = [("Head", "Body"), ("HatCrown", "Head"), ("HatBrim", "HatCrown"), ("EyeLid_L", "Head"),
              ("EyeLid_R", "Head")]
    for name in "LR":
        joints += [(f"Hand_{name}", f"FrontLeg_{name}"), (f"HindFoot_{name}", f"HindLeg_{name}"),
                   (f"HandToes_{name}", f"Hand_{name}"), (f"HindToes_{name}", f"HindFoot_{name}"),
                   (f"HaunchSpot_{name}", f"HindLeg_{name}")]
    F.kind_check(kit, PREFIX, KIND, "Body", legs, feet, joints, head="Head")
    # the brim over the back and the haunches when the head nods; the legs past the body and the chin
    pairs = [("HatBrim", "Body", None, 0.0), ("HatBrim", "HindLeg_R", None, 0.0),
             ("HindFoot_R", "Body", None, 0.0), ("HindToes_R", "Body", None, 0.0), ("Hand_R", "Body", None, 0.0),
             ("Hand_R", "Head", None, 0.0), ("HandToes_R", "Head", None, 0.0),
             # the cream belly under a kicking hind leg; the brim over the eyes
             ("Belly", "HindLeg_R", None, 0.0), ("HatBrim", "EyeWhite_R", None, 0.0)]
    B.clearance_report(kit, PREFIX, poses(), pairs)
