"""WinterRoeDeer: a spotted roe deer that visits at dawn.

Posed in code (`entities/winterRig.ts`): it walks in from the pines,
pricks its ears and bounds away. The rig and the checks are in `winter.py`.

A tan loaf body with a thick neck, a big head with a cream muzzle, long
legs on hooves (`kit.hoof_profile`), leaf ears with a cream lining
(`kit.slab_leaf_ear`) and a cream scut. The ears lie near level with the
lining up and forward: pointed at the camera's elevation they read as round
bear ears, and steeper they would stand above the deer's 0.89 height. The
flank spots are flat decals (`kit.spot`), three a side.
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
NECK = ((0.0, -0.086, H + 0.027), 0.134, (0.0, -0.164, Z - 0.048), 0.115)
LEG_X, LEG_FRONT, LEG_BACK = 0.095, -0.104, 0.19
EYE = (0.106, -0.311, Z + 0.046)
EYE_H, EYE_W, GLINT = 0.112, 0.086, 0.04
# flank spots: (x, y, z) on the left side, mirrored on the right
SPOTS = ((0.14, -0.005, H + 0.1), (0.125, 0.085, H + 0.125), (0.13, 0.172, H + 0.085))
SPOT = 0.2  # radians seen from the body's middle: 0.066 across


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (0.172, 0.237, 0.186), ex=0.87, ey=0.9, ez=(0.65, 0.9),
               taper={"y": ("x", 0.08)}, res=(6, 7, 6))
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (0.201, 0.158, 0.18), ex=0.87, ez=0.89, res=6)
    return part


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterRoeDeer")
    body = rig.body
    body.extend(body_core(kit))
    torso = kit.Surface(body)
    kit.capsule(body, COAT, NECK[0], NECK[1], NECK[2], NECK[3], segments=12, arc=2)
    for _, sx in winter.SIDES:
        for x, y, z in SPOTS:
            kit.spot(body, "cream", torso, BODY_C, Vector((sx * x, y, z)) - BODY_C, SPOT, segments=10)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    winter.egg(kit, head, "cream", (0.0, -0.304, Z - 0.062), (0.108, 0.089, 0.066), ez=0.85, res=4)
    winter.egg(kit, head, "ink", (0.0, -0.385, Z - 0.029), (0.041, 0.032, 0.031), ez=0.82, res=3)
    winter.eyes(rig, skull, HEAD_C, EYE, EYE_H, EYE_W, GLINT)
    winter.blush(rig, head, skull, HEAD_C, (0.168, -0.265, Z - 0.03), 0.05, 0.066)

    for suffix, sx in winter.SIDES:
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, H))
            winter.hoof(rig, name + suffix, COAT, 0.047, 0.067, 0.064, 0.082)
        base = Vector((sx * 0.115, -0.15, Z + 0.088))
        ear = rig.joint("Ear" + suffix, base, "Head")
        kit.slab_leaf_ear(ear, ear, COAT, "cream", base, (sx * 0.966, 0.0, 0.259), (0.0, -0.55, 1.0), 0.26, 0.135,
                          0.05, inner=(0.74, 0.66), point=0.3, segments=16, inner_segments=14)

    tail = rig.joint("Tail", (0.0, 0.227, H))
    winter.egg(kit, tail, "cream", (0.0, 0.257, H + 0.04), (0.069, 0.07, 0.092), (0.34, 0.0, 0.0), res=4)
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "roe"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
