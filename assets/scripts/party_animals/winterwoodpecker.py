"""WinterWoodpecker: a slate woodpecker with a red cap.

Posed in code (`entities/winterRig.ts`, `winterFlight.ts`): it clings to
the hollow tree on its tail, taps the trunk and flies to the feeder. The
rig and the checks are in `winter.py`.

A slate egg body and a big head. The white face (its cheek mark, so it has
no blush), the white belly and the red cap are decals (`kit.decal`); each
wing panel (`kit.wing_panel`) carries two white bars as flat pads; a stiff
tail panel it props itself on, a horn beak (`kit.beak`) and horn feet.
"""

import math

from mathutils import Vector

from . import winter

PREFIX = "WinterWoodpecker_"
FROM_SCRATCH = True
SCALE = 0.54  # in flight and on the trunk
BUDGET = 2000  # a small bird
# The model this one replaced (two shared templates, commit c9288ad6c) at
# SCALE: width x, length y, height z in game units.
REFERENCE = (0.226, 0.3558, 0.3008)

COAT = "slate"
H, W = 0.385, 0.14
BODY_C = Vector((0.0, 0.037, 0.547 * H))
HEAD_C = Vector((0.0, -0.04, H))
HEAD_PIVOT = (0.0, -0.04, H - 0.056)
EYE = (0.064, -0.042 - 0.96 * W, H + 0.018)
EYE_H, EYE_W, GLINT = 0.114, 0.092, 0.045


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (W, W, 0.51 * H), ez=(0.77, 0.94), res=5)
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (1.08 * W, 0.949 * W, 0.977 * W), res=5)
    return part


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterWoodpecker")
    body = rig.body
    body.extend(body_core(kit))
    kit.decal(body, "white", kit.Surface(body), BODY_C, (0.0, -1.0, 0.1), 0.72, squash=(1.12, 0.88), rings=2,
              segments=14, lift=0.012)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    kit.decal(head, "white", skull, HEAD_C, (0.0, -1.0, 0.02), 0.72, harmonics=((2, 0.13, math.pi),),
              squash=(0.9, 1.22), rings=2, segments=16, lift=0.012)
    kit.decal(head, "holiday_red", skull, HEAD_C, (0.0, -0.12, 1.0), 0.6, squash=(1.0, 0.95), rings=2,
              segments=14, lift=0.02, up=(0.0, -1.0, 0.0))
    kit.beak(head, "horn", (0.0, -0.04 - 0.72 * W, H - 0.04), (0.0, -0.04 - W - 0.134, H - 0.056), 0.05, 0.029,
             squash=0.88, samples=3)
    winter.eyes(rig, kit.Surface(head), HEAD_C, EYE, EYE_H, EYE_W, GLINT, glint_raise=0.13, glint_side=0.09,
                segments=12, on_top=True)

    for suffix, sx in winter.SIDES:
        rig.joint("LegF" + suffix, (sx * 0.49 * W, -0.025, 0.066))
        winter.bird_foot(rig, "LegF" + suffix, "horn", 0.032, 0.046, 0.06, 0.105, spread=1.1, segments=8)
        pivot = Vector((sx * 0.86 * W, -0.009, 0.79 * H))
        root = Vector((sx * 0.92 * W, -0.009, 0.79 * H))
        tip = Vector((sx * (W + 0.032), 0.052, 0.17 * H))
        normal = Vector((sx, -0.08, 0.2))
        wing = rig.joint("Wing" + suffix, pivot)
        kit.wing_panel(wing, COAT, root, tip, normal, 1.28 * W, 0.06, root_width=0.5, widest=0.5, segments=12)
        face = kit.Surface(wing)
        for f in (0.5, 0.78):
            winter.stripe(kit, wing, "white", face, root.lerp(tip, f), normal, (0.0, 1.0, 0.0), 0.05, 0.03,
                          segments=8)

    tail = rig.joint("Tail", (0.0, W, 0.43 * H))
    winter.fan(kit, tail, COAT, (0.0, W - 0.05, 0.43 * H), (0.0, W + 0.165, 0.09), (0.0, 0.42, 1.0), 0.13, 0.06,
               segments=12)
    rig.finish()


def check(kit):
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.bird_poses(PREFIX, "woodpecker"), body_core(kit),
                 head_core(kit), ["LegFL", "LegFR"], tails=["Tail"], joints=[("WingL", "Body"), ("WingR", "Body")])
