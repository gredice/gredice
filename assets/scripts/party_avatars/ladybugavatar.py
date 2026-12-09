"""Bubamara (`ladybug`): the ladybug of the portraits, on six legs.

`packages/ui/src/Avatar/assets/ladybug.webp` as a short, small bug that
crawls on the ground (`figure.CRAWLER_RIG`, kind "crawler"), not a figure on
two legs: a big domed red shell in two halves, highest right behind the
head, with a soft groove down the seam and three large round ink spots on
each half; a round dark head in front of it, a little over half the
shell's width, with the portrait's face (cream eyes with a big ink pupil
and a glint, pink cheeks, a small ink smile between the cheeks), tipped up
toward the game camera; two antennae that rise nearly upright from the top
of the head to small balls; and six short legs with a knee and a ball foot
that peek out under the shell rim, the front pair beside the chin.

The colours are the game ladybug's (`party_animals/ladybug.py`): ripe red,
ink-violet spots and a warm dark plum, which the game shows instead of the
portrait's black: the head in the lighter plum, body, legs and antennae a
shade deeper, so they recede. Ink eyes would disappear on the plum head,
so the eyes have a cream white, like the game ladybug's. The spots are
satin, so they read as markings on the glossy shell.

The code (`gardenAvatarBugRig.ts`) swings the six leg pivots in two tripods
and lifts them, tucks them when the bug rests on its belly, nods the head,
and opens the shell in the air: each half turns 0.85 rad out about the
hinge along the top of the seam and 0.35 rad rear-up. The hinges sit at the
height of the dome's top, so every point of a half is under its hinge and
swings outward, away from the other half. Under the shell the body is a
low dark tent that the open halves clear, with two folded amber wings on
its back that only show while the shell is open, in the gap that widens
toward the rear.

Each foot is a ball 0.23 out from its leg pivot, so the lift that goes
with a crouch (0.25 rad, body 0.04 lower) and with resting (0.5 rad, body
0.15 lower) leaves it within 0.03 of the ground.
"""

import math

from mathutils import Vector

from party_avatars import bug_parts as B
from party_avatars import figure as F

PREFIX = "LadybugAvatar_"
PORTRAIT = "ladybug"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True
KIND = "crawler"

# On-screen colour of a sunlit face and roughness, per material role.
COLOURS = {
    "Shell": ("#f23b2c", 0.35),  # ripe red
    "Dark": ("#8c5a64", 0.7),  # warm dark plum: the head
    "Deep": ("#744a58", 0.7),  # a deeper plum: body, legs, feet and antennae, which recede under the shell
    "Cream": ("#fbe6c4", 0.35),  # eye whites
    "Blush": ("#f59a92", 0.7),
    "Wing": ("#f0a640", 0.4),  # the folded wings under the shell
    "Ink": ("#5c4590", 0.35),  # pupils and smile
    "Spot": ("#5c4590", 0.5),  # the shell's spots: ink, satin, so they read as markings and not as beads
    "Glint": ("#fff4dc", 0.35),
}

BODY_PIVOT = Vector((0.0, 0.0, 0.34))
# Shell: one dome, split at x = 0 into the two halves. Its top is toward
# the front, so it rises steeply behind the head and slopes long to the rear.
SHELL_C = Vector((0.0, -0.04, 0.205))
SHELL = dict(rx=0.45, ry=(0.58, 0.3), rz=(0.045, 0.455), ex=0.9, ey=(0.9, 0.85), ez=(0.45, 0.85), res=10)
SEAM_GAP = 0.002
GROOVE = (0.06, 0.028)  # width, depth of the soft groove along the seam
HINGE = Vector((0.03, SHELL_C.y, SHELL_C.z + SHELL["rz"][1] + 0.01))  # R side, at the top of the seam
# Spots on the R half, seen from above: (x, y) of the centre and the radius.
# They are cast from SPOT_CORE, a point inside the half.
SPOT_CORE = Vector((0.18, -0.12, 0.2))
SPOTS = (((0.17, 0.08), 0.1), ((0.3, -0.2), 0.115), ((0.14, -0.43), 0.1))
# Body under the shell: a low tent that holds the leg roots and the head.
BODY_C = Vector((0.0, -0.12, 0.21))
BODY = dict(rx=0.33, ry=(0.44, 0.46), rz=(0.055, 0.22), ex=1.1, ey=0.95, ez=(0.7, 1.15), res=5)
HEAD_C = Vector((0.0, 0.44, 0.41))
HEAD = dict(rx=0.27, ry=(0.24, 0.24), rz=(0.205, 0.225), ex=0.92, ey=0.92, ez=0.92, res=7,
            taper={"z": ("x", -0.05)})
NECK = Vector((0.0, 0.3, 0.33))
FACE_TILT = math.radians(16)
# Antennae, R side, from the head centre: nearly upright from the top of the
# head, a little out and forward, to a small ball.
ANTENNA = ((0.085, -0.02, 0.1), (0.105, 0.0, 0.24), (0.125, 0.035, 0.33), (0.15, 0.075, 0.39))
ANTENNA_BALL = 0.06
# Legs, R side: (pivot, foot centre). Each foot is 0.23 out from its pivot;
# the leg runs out level under the shell rim to a knee, then down to a ball
# foot. The front pair stands forward, beside the chin.
LEGS = (
    ("1", Vector((0.18, 0.2, 0.2)), Vector((0.41, 0.3, 0.08))),
    ("2", Vector((0.21, -0.13, 0.2)), Vector((0.44, -0.13, 0.08))),
    ("3", Vector((0.18, -0.39, 0.2)), Vector((0.41, -0.46, 0.08))),
)
LEG_R, FOOT_R = 0.052, 0.085
KNEE = 0.8  # the knee, as a fraction of the way out to the foot
# Folded wings on the body's back, R side: the root and the tip from it.
UNDERWING = dict(root=(0.05, 0.02, 0.4), tip=(0.14, -0.55, -0.03), width=0.28)


def relative(point):
    return tuple(Vector(point) - BODY_PIVOT)


PIVOTS = {"BodyPivot": tuple(BODY_PIVOT), "HeadPivot": relative(NECK)}
for _side, _sx in F.SIDES:
    PIVOTS[f"ElytraPivot_{_side}"] = relative((_sx * HINGE.x, HINGE.y, HINGE.z))
    for _k, _pivot, _ in LEGS:
        PIVOTS[f"LegPivot_{_side}{_k}"] = relative((_sx * _pivot.x, _pivot.y, _pivot.z))


def split_dome(kit, halves, material, centre, groove, gap, **shape):
    """One soft dome cut at x = 0 into two closed halves.

    The full blob is built once (even `res`, so a vertex column lies on the
    seam), a soft groove is pressed along the top of the seam, and each half
    (part, side sign) is capped with a flat wall and moved `gap / 2` off the
    seam, so the two walls never coincide.
    """
    width, depth = groove

    def press(p, d):
        if p.z > 0:
            p.z -= depth * math.exp(-(p.x / width) ** 2) * min(1.0, p.z / 0.15)
        return p

    whole = kit.Part("dome")
    kit.blob(whole, material, centre, deform=press, **shape)
    eps = 1e-6
    for part, sx in halves:
        keep = sorted(i for i, v in enumerate(whole.verts) if v.x * sx >= -eps)
        index = {i: k for k, i in enumerate(keep)}
        verts = [whole.verts[i] + Vector((sx * gap / 2, 0.0, 0.0)) for i in keep]
        faces = [[index[i] for i in f] for f, _ in whole.faces if all(i in index for i in f)]
        # cap: the seam ring, ordered round the dome centre
        ring = [index[i] for i in keep if abs(whole.verts[i].x) <= eps]
        ring.sort(key=lambda k: math.atan2(verts[k].z - centre.z, verts[k].y - centre.y))
        hub = len(verts)
        verts.append(Vector((sx * gap / 2, centre.y, centre.z)))
        cap = [[hub, ring[j], ring[(j + 1) % len(ring)]] for j in range(len(ring))]
        a, b, c = (verts[k] for k in cap[0])
        if (b - a).cross(c - a).x * sx > 0:  # the wall faces the seam
            cap = [list(reversed(f)) for f in cap]
        part.add(verts, faces + cap, material)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS, kind=KIND, pivots=PIVOTS)
    m = fig.m

    # shell: one dome in two halves, three big spots on each
    halves = [(fig.part(f"Elytra_{side}", f"ElytraPivot_{side}"), sx) for side, sx in F.SIDES]
    split_dome(kit, halves, m["Shell"], SHELL_C, GROOVE, SEAM_GAP, **SHELL)
    for side, sx in F.SIDES:
        shell = kit.Surface(fig.part(f"Elytra_{side}"))
        core = Vector((sx * SPOT_CORE.x, SPOT_CORE.y, SPOT_CORE.z))
        for k, ((x, y), radius) in enumerate(SPOTS, start=1):
            at, _ = shell.hit(Vector((sx * x, y, 2.0)), (0.0, 0.0, -1.0))
            kit.decal(fig.part(f"ElytraSpot_{side}{k}", f"ElytraPivot_{side}"), m["Spot"], shell, core, at - core,
                      math.atan2(radius, (at - core).length), rings=2, segments=18, inner_segments=9, lift=0.01,
                      tuck=0.012, shoulder=0.035)

    # body: a low dark tent under the shell, with the folded wings on its back
    kit.blob(fig.part("Body", "BodyPivot"), m["Deep"], BODY_C, **BODY)
    for side, sx in F.SIDES:
        x, y, z = UNDERWING["root"]
        tx, ty, tz = UNDERWING["tip"]
        root = Vector((sx * x, y, z))
        kit.wing_panel(fig.part("Underwings", "BodyPivot"), m["Wing"], root, root + Vector((sx * tx, ty, tz)),
                       (sx * 0.5, 0.1, 1.0), UNDERWING["width"], 0.045, root_width=0.5, widest=0.55, segments=12,
                       rings=(0.7,))

    # legs: six short pegs from a ball on the leg pivot to a knee and down
    # into a ball foot, wider than the leg
    for side, sx in F.SIDES:
        for k, pivot, foot in LEGS:
            part = fig.part(f"Leg_{side}{k}", f"LegPivot_{side}{k}")
            top = Vector((sx * pivot.x, pivot.y, pivot.z))
            end = Vector((sx * foot.x, foot.y, foot.z))
            knee = top.lerp(end, KNEE)
            knee.z = top.z - 0.01
            B.stub_leg(kit, part, m["Deep"], top, LEG_R, knee, LEG_R)
            B.stub_leg(kit, part, m["Deep"], knee, LEG_R, end, LEG_R)
            kit.blob(part, m["Deep"], end, FOOT_R, FOOT_R, FOOT_R, res=3)

    # head: one big round dark form in front of the dome, its face tipped up
    kit.blob(fig.part("Head", "HeadPivot"), m["Dark"], HEAD_C, **HEAD)
    head = kit.Surface(fig.part("Head"))
    B.face(fig, head, HEAD_C, HEAD["ry"][1] * 0.94, m["Ink"], m["Glint"], m["Blush"], tilt=FACE_TILT,
           eye=(0.105, 0.04), eye_size=(0.18, 0.135), glint_size=0.046, white=m["Cream"], pupil=(0.8, 0.8, 0.03),
           blush=(0.19, -0.055), blush_size=(0.065, 0.09), smile=(0.052, -0.07, 0.02), smile_radius=0.022)
    B.antennae(fig, m["Deep"], m["Deep"], HEAD_C, ANTENNA, radius=0.032, ball=ANTENNA_BALL, ball_res=2)

    fig.finish(party_style)


def poses():
    return F.crawler_poses(PREFIX)


def check(kit):
    legs = [f"Leg_{side}{k}" for side in "LR" for k in "123"]
    joints = [("Head", "Body"), ("Underwings", "Body"), ("Antenna_L", "Head"), ("Antenna_R", "Head"),
              ("Antenna_L", "AntennaTip_L"), ("Antenna_R", "AntennaTip_R")]
    F.kind_check(kit, PREFIX, KIND, "Body", legs, legs, joints, head="Head")
    pairs = [("Elytra_R", static, None, 0.0) for static in ("Head", "Body")]
    pairs += [("Body", "Elytra_R", None, 0.0), ("Head", "Elytra_R", None, 0.0)]
    B.clearance_report(kit, PREFIX, {"in the air": poses()["in the air"]}, pairs, label="open shell clearance")
    B.side_report(kit, PREFIX, poses(), ["Elytra_R", "ElytraSpot_R1", "ElytraSpot_R2", "ElytraSpot_R3"],
                  label="shell sides")
