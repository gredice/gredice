"""WinterRoeDeer: a slender roe deer that visits at dawn.

Posed in code (`entities/winterRig.ts`): it walks in from the pines,
pricks its ears and bounds away. The rig and the checks are in `winter.py`.

A slim tan loaf body with a thick neck, a head narrower than the body
with a long tapered cream muzzle and a small nose, long slim legs on
hooves (`kit.hoof_profile`) and leaf ears with a cream lining
(`kit.slab_leaf_ear`). The ears lie near level with the lining up and
forward: pointed at the camera's elevation they read as round bear ears,
and steeper they would stand above the deer's 0.89 height. An adult roe has
no spots: its mark is the cream rump patch (`kit.decal`) round a tail that
is only a nub. The reindeer (`winterreindeer.py`) is the stocky one of the
two; keep this one slender.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterRoeDeer_"
FROM_SCRATCH = True
SCALE = 1.0
BUDGET = 3800
# The model this one replaced (two shared templates, commit c9288ad6c):
# width x, length y, height z in game units.
REFERENCE = (0.651, 0.7467, 0.8825)

COAT = "tan"
H, Z = 0.385, 0.665
BODY_C = Vector((0.0, 0.043, H))
HEAD_C = Vector((0.0, -0.174, Z))
HEAD_PIVOT = (0.0, -0.123, Z - 0.066)
NECK = ((0.0, -0.086, H + 0.027), 0.128, (0.0, -0.164, Z - 0.048), 0.11)
LEG_X, LEG_FRONT, LEG_BACK = 0.092, -0.104, 0.19
EYE = (0.092, -0.311, Z + 0.046)
EYE_H, EYE_W, GLINT = 0.112, 0.086, 0.04


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (0.17, 0.237, 0.182), ex=0.87, ey=0.9, ez=(0.65, 0.9),
               taper={"y": ("x", 0.08)}, res=(6, 7, 6))
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (0.162, 0.158, 0.172), ex=0.88, ez=0.89, taper={"y": ("x", 0.1)}, res=6)
    return part


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterRoeDeer")
    body = rig.body
    body.extend(body_core(kit))
    torso = kit.Surface(body)
    kit.capsule(body, COAT, NECK[0], NECK[1], NECK[2], NECK[3], segments=12, arc=2)
    # the rump patch: wide over the haunches, narrowing down between the legs
    kit.decal(body, "cream", torso, BODY_C, (0.0, 1.0, 0.16), 0.66, harmonics=((2, 0.12, 0.0), (3, 0.06, 0.0)),
              squash=(1.0, 0.9), rings=3, segments=16, lift=0.014)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    winter.egg(kit, head, "cream", (0.0, -0.31, Z - 0.064), (0.088, 0.112, 0.064), ez=0.85,
               taper={"y": ("x", 0.26)}, res=4)
    winter.egg(kit, head, "ink", (0.0, -0.408, Z - 0.036), (0.03, 0.026, 0.025), ez=0.82, res=3)
    winter.eyes(rig, skull, HEAD_C, EYE, EYE_H, EYE_W, GLINT)
    winter.blush(rig, head, skull, HEAD_C, (0.142, -0.268, Z - 0.034), 0.05, 0.066)

    for suffix, sx in winter.SIDES:
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, H))
            winter.hoof(rig, name + suffix, COAT, 0.04, 0.062, 0.056, 0.078)
        base = Vector((sx * 0.1, -0.15, Z + 0.084))
        ear = rig.joint("Ear" + suffix, base, "Head")
        kit.slab_leaf_ear(ear, ear, COAT, "cream", base, (sx * 0.966, 0.0, 0.259), (0.0, -0.55, 1.0), 0.26, 0.135,
                          0.05, inner=(0.74, 0.66), point=0.3, segments=16, inner_segments=14)

    tail = rig.joint("Tail", (0.0, 0.227, H + 0.06))
    winter.egg(kit, tail, "cream", (0.0, 0.262, H + 0.076), (0.038, 0.04, 0.044), (0.34, 0.0, 0.0), res=3)
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "roe"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
