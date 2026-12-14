"""WinterPenguin: a small slate penguin in a red scarf.

Posed in code (`entities/winterRig.ts`, `penguinSlide.ts`): it waddles to
the lake ice and slides across it on its belly. The rig and the checks are
in `winter.py`.

A slate egg body and a big head, with the white belly and the white face
as decals (`kit.decal`), flippers as wing panels (`kit.wing_panel`), an
orange beak (`kit.beak`) and wide webbed feet. The scarf is a band decal
round the neck (`kit.band_decal`) with one end hanging at the front.

The belly slide in `penguinSlide.ts` tips it onto the ice over the front
of its feet and its beak tip: the sole's front edge (0.124 forward of the
origin), the foot's widest ring (0.139 forward, 0.015 up) and the beak tip
(0.305 forward, 0.42 up). Change those numbers there with the feet or the
beak; `winterWildlife.unit.ts` runs the dive on the exported model.
"""

import math

from mathutils import Vector

from . import winter

PREFIX = "WinterPenguin_"
FROM_SCRATCH = True
SCALE = 1.0
BUDGET = 3800
# The model this one replaced (two shared templates, commit c9288ad6c):
# width x, length y, height z in game units.
REFERENCE = (0.5186, 0.5237, 0.6658)

COAT = "slate"
H, W = 0.488, 0.182
BODY_C = Vector((0.0, 0.037, 0.547 * H))
HEAD_C = Vector((0.0, -0.04, H))
HEAD_PIVOT = (0.0, -0.04, H - 0.056)
EYE = (0.082, -0.042 - 0.96 * W, H + 0.018)
EYE_H, EYE_W, GLINT = 0.124, 0.098, 0.042
SCARF = 0.366  # height of the scarf's middle


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (W, W, 0.51 * H), ez=(0.77, 0.94), res=6)
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (1.08 * W, 0.949 * W, 0.977 * W), res=7)
    return part


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterPenguin")
    body = rig.body
    body.extend(body_core(kit))
    torso = kit.Surface(body)
    kit.decal(body, "white", torso, BODY_C, (0.0, -1.0, -0.02), 0.86, squash=(1.12, 0.95), rings=2, segments=20,
              lift=0.012)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    kit.decal(head, "white", skull, HEAD_C, (0.0, -1.0, 0.03), 0.72, harmonics=((2, 0.13, math.pi),),
              squash=(0.9, 1.22), rings=2, segments=22, lift=0.012)
    kit.beak(head, "beak", (0.0, -0.04 - 0.76 * W, H - 0.04), (0.0, -0.04 - W - 0.067, H - 0.058), 0.05, 0.016,
             squash=0.8)
    face = kit.Surface(head)
    winter.eyes(rig, face, HEAD_C, EYE, EYE_H, EYE_W, GLINT, glint_raise=0.15, glint_side=0.1, on_top=True)
    winter.blush(rig, head, face, HEAD_C, (0.13, -0.2, H - 0.052), 0.04, 0.054, on_top=True)

    # the scarf: a band round the neck, where the head sits on the body, and one end at the front
    neck = winter.hull(kit, (torso, skull), (0.0, 0.0, SCARF), (0.0, 0.0, 1.0), 0.09)
    kit.band_decal(body, "holiday_red", kit.Surface(neck), (0.0, 0.0, SCARF), (0.0, 0.0, 1.0), 0.034, lift=0.024,
                   shoulder=0.018, segments=20, rows=1, up=(0.0, 1.0, 0.0))
    winter.stripe(kit, body, "holiday_red", kit.Surface(body), (0.094, -0.15, SCARF - 0.082), (0.42, -1.0, 0.1),
                  (0.0, 0.0, 1.0), 0.07, 0.042, height=0.022, segments=12)

    for suffix, sx in winter.SIDES:
        rig.joint("LegF" + suffix, (sx * 0.49 * W, -0.025, 0.066))
        winter.bird_foot(rig, "LegF" + suffix, "beak", 0.036, 0.052, 0.07, 0.126, spread=1.32, lobes=0.22,
                         segments=12)
        root = Vector((sx * 0.86 * W, -0.009, 0.79 * H))
        wing = rig.joint("Wing" + suffix, root)
        kit.wing_panel(wing, COAT, (sx * 0.92 * W, -0.009, 0.79 * H), (sx * (W + 0.042), 0.04, 0.17 * H), (sx, -0.06, 0.2), 1.02 * W, 0.058,
                       root_width=0.55, widest=0.45, segments=14)
    rig.finish()


def check(kit):
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.bird_poses(PREFIX, "penguin"), body_core(kit),
                 head_core(kit), ["LegFL", "LegFR"], joints=[("WingL", "Body"), ("WingR", "Body")])
