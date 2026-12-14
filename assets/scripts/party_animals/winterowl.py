"""WinterOwl: a brown owl with a pale face and golden eyes.

Posed in code (`entities/winterRig.ts`, `winterFlight.ts`): it sits in the
hollow tree, turns its head to watch a lantern and flies across the garden
at dusk. The rig and the checks are in `winter.py`.

A wide brown egg body and a big head whose two short, blunt ear tufts
square off its top corners. The pale facial disc and the belly are decals
(`kit.decal`), the belly barring is two brown chevrons on it (flat
`winter.stripe` pads, each stroke 0.03 game units thick at SCALE), and the
eyes are golden irises with a small ink pupil raised to the top of the
iris, so the gold shows as a crescent below it (`kit.eye` with `pupil`).
Wing panels and a short tail (`kit.wing_panel`), a horn beak (`kit.beak`)
and horn feet.
"""

import math

from mathutils import Vector

from . import winter

PREFIX = "WinterOwl_"
FROM_SCRATCH = True
SCALE = 0.55  # in flight and in the hollow tree
BUDGET = 3800
# The model this one replaced (two shared templates, commit c9288ad6c) at
# SCALE: width x, length y, height z in game units.
REFERENCE = (0.3064, 0.414, 0.3691)

COAT = "brown"
COLOURS = {"iris": "#f2c040"}
H, W = 0.428, 0.227
BODY_C = Vector((0.0, 0.037, 0.547 * H))
HEAD_C = Vector((0.0, -0.04, H))
HEAD_PIVOT = (0.0, -0.04, H - 0.056)
EYE = (0.104, -0.042 - 1.079 * W, H + 0.024)
EYE_H, EYE_W, GLINT = 0.17, 0.136, 0.046
# The pupil: height and width as fractions of the eye, and how far it is
# raised; it leaves a gold crescent 0.03 game units deep below it at SCALE.
PUPIL = ("ink", 0.62, 0.66, 0.15)
# belly barring: (height of the chevron's point, half length of each stroke)
BARS = ((BODY_C.z - 0.034, 0.058), (BODY_C.z - 0.122, 0.044))
BAR_HALF_WIDTH, BAR_SLOPE = 0.03, 0.18
BELLY_LIFT = 0.014


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (W, W, 0.51 * H), ez=(0.77, 0.94), res=6)
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (1.08 * W, 0.949 * W, 0.977 * W), res=7)
    return part


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterOwl", COLOURS)
    body = rig.body
    body.extend(body_core(kit))
    torso = kit.Surface(body)
    kit.decal(body, "cream", torso, BODY_C, (0.0, -1.0, 0.1), 0.78, squash=(1.08, 1.06), rings=2, segments=18,
              lift=BELLY_LIFT)
    belly = kit.Surface(body)
    front = Vector((0.0, -1.0, 0.12))
    for z, half in BARS:
        for _, sx in winter.SIDES:  # two strokes that meet in a point
            along = Vector((sx, 0.0, BAR_SLOPE)).normalized()
            winter.stripe(kit, body, COAT, belly, Vector((0.0, BODY_C.y - W, z)) + along * (half - 0.012), front,
                          along, half, BAR_HALF_WIDTH, segments=8, square=0.5)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    # the facial disc: one pale decal, pinched at the brow and the chin into two rounds
    kit.decal(head, "cream", kit.Surface(head), HEAD_C, (0.0, -1.0, 0.04), 0.74, harmonics=((2, 0.13, math.pi),),
              squash=(0.92, 1.2), rings=2, segments=22, lift=0.012)
    kit.beak(head, "horn", (0.0, -0.04 - 0.78 * W, H - 0.066), (0.0, -0.04 - W - 0.058, H - 0.09), 0.062, 0.03,
             curl=0.012, squash=0.8)
    face = kit.Surface(head)
    winter.eyes(rig, face, HEAD_C, EYE, EYE_H, EYE_W, GLINT, role="iris", pupil=PUPIL,
                glint_raise=0.24, glint_side=0.05, on_top=True)
    winter.blush(rig, head, face, HEAD_C, (0.19, -0.21, H - 0.075), 0.066, 0.082, on_top=True)
    for _, sx in winter.SIDES:
        # ear tufts: short, blunt and flat, they square off the head's top corners
        kit.capsule(head, COAT, (sx * 0.12, -0.03, H + 0.1), 0.09, (sx * 0.2, -0.02, H + 0.15), 0.052,
                    segments=10, arc=3, y_hint=(0.0, 1.0, 0.0), section=(1.0, 0.6))

    for suffix, sx in winter.SIDES:
        rig.joint("LegF" + suffix, (sx * 0.49 * W, -0.025, 0.066))
        winter.bird_foot(rig, "LegF" + suffix, "horn", 0.04, 0.058, 0.062, 0.118, spread=1.2)
        root = Vector((sx * 0.86 * W, -0.009, 0.79 * H))
        wing = rig.joint("Wing" + suffix, root)
        kit.wing_panel(wing, COAT, (sx * 0.92 * W, -0.009, 0.79 * H), (sx * (W + 0.03), 0.055, 0.17 * H), (sx, -0.08, 0.2), 1.28 * W, 0.062,
                       root_width=0.5, widest=0.5, segments=14)

    tail = rig.joint("Tail", (0.0, W, 0.43 * H))
    winter.fan(kit, tail, COAT, (0.0, W - 0.06, 0.43 * H), (0.0, W + 0.165, 0.105), (0.0, 0.42, 1.0), 0.2, 0.062)
    rig.finish()


def check(kit):
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.bird_poses(PREFIX, "owl"), body_core(kit),
                 head_core(kit), ["LegFL", "LegFR"], tails=["Tail"], joints=[("WingL", "Body"), ("WingR", "Body")])
