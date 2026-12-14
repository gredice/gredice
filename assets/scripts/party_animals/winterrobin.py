"""WinterRobin: a round robin with an orange face and breast.

Posed in code (`entities/winterRig.ts`, `winterFlight.ts`): it hops to the
feeder, tilts its head, perches on gates and fences and flies between
them. The rig and the checks are in `winter.py`.

A tan egg body and a big head, the orange face and breast as two decals
(`kit.decal`; the face is the robin's cheek mark, so it has no blush)
and the pale belly as a third under the breast,
brown wing panels and a short cocked tail (`kit.wing_panel`), a short horn
beak (`kit.beak`) and small horn feet.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterRobin_"
FROM_SCRATCH = True
SCALE = 0.66  # perched on a gate or fence
BUDGET = 2000  # a small bird
# The model this one replaced (two shared templates, commit c9288ad6c) at
# SCALE: width x, length y, height z in game units.
REFERENCE = (0.2348, 0.3647, 0.2601)

COAT = "tan"
H, W = 0.27, 0.127
BODY_C = Vector((0.0, 0.037, 0.547 * H))
HEAD_C = Vector((0.0, -0.04, H))
HEAD_PIVOT = (0.0, -0.04, H - 0.056)
EYE = (0.058, -0.042 - 0.96 * W, H + 0.02)
EYE_H, EYE_W, GLINT = 0.1, 0.08, 0.038


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (W, W, 0.51 * H), ez=(0.77, 0.94), res=5)
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (1.08 * W, 0.949 * W, 0.977 * W), res=6)
    return part


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterRobin")
    body = rig.body
    body.extend(body_core(kit))
    torso = kit.Surface(body)
    # the pale belly, then the breast over its top edge
    kit.decal(body, "cream", torso, BODY_C, (0.0, -1.0, -0.75), 0.72, squash=(1.05, 0.9), rings=2, segments=12,
              lift=0.01)
    kit.decal(body, "orange", torso, BODY_C, (0.0, -1.0, 0.42), 0.8, squash=(1.0, 0.92), rings=2,
              segments=16, lift=0.022)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    kit.decal(head, "orange", kit.Surface(head), HEAD_C, (0.0, -1.0, -0.02), 0.84, squash=(0.98, 1.16), rings=2,
              segments=18, lift=0.012)
    kit.beak(head, "horn", (0.0, -0.04 - 0.74 * W, H - 0.04), (0.0, -0.04 - W - 0.046, H - 0.052), 0.035, 0.024,
             curl=0.004, squash=0.85)
    winter.eyes(rig, kit.Surface(head), HEAD_C, EYE, EYE_H, EYE_W, GLINT, glint_raise=0.13, glint_side=0.09,
                segments=12, on_top=True)

    for suffix, sx in winter.SIDES:
        rig.joint("LegF" + suffix, (sx * 0.49 * W, -0.025, 0.066))
        winter.bird_foot(rig, "LegF" + suffix, "horn", 0.028, 0.04, 0.052, 0.092, spread=1.12, segments=8)
        root = Vector((sx * 0.86 * W, -0.009, 0.79 * H))
        wing = rig.joint("Wing" + suffix, root)
        kit.wing_panel(wing, "brown", (sx * 0.92 * W, -0.009, 0.79 * H), (sx * (W + 0.034), 0.052, 0.17 * H), (sx, -0.08, 0.2), 1.25 * W, 0.058,
                       root_width=0.5, widest=0.5, segments=12)

    tail = rig.joint("Tail", (0.0, W, 0.43 * H))
    winter.fan(kit, tail, "brown", (0.0, W - 0.04, 0.43 * H - 0.01), (0.0, W + 0.168, 0.43 * H + 0.062),
               (0.0, -0.35, 1.0), 0.118, 0.055, segments=12)
    rig.finish()


def check(kit):
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.bird_poses(PREFIX, "robin"), body_core(kit),
                 head_core(kit), ["LegFL", "LegFR"], tails=["Tail"], joints=[("WingL", "Body"), ("WingR", "Body")])
