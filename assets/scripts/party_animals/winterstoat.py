"""WinterStoat: a white winter stoat with a dark tail tip.

Posed in code (`entities/winterRig.ts`): it runs, looks up and tucks itself
in beside cover. The rig and the checks are in `winter.py`.

The coat is the white fur role. Outside winter the game swaps exactly that
vertex colour for the brown coat (`winterAnimalGeometry` in
`entities/winterWildlife.ts`), so the muzzle and paws use the white fur
shade and keep their colour, and the eyes, nose and tail tip stay ink.

This module keeps the build the review found (a big head on a fox-length
body); the stoat's own long, low build is a later pass.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterStoat_"
FROM_SCRATCH = True
SCALE = 1.0
BUDGET = 2000  # a small critter
# The model this one replaced (two shared templates, commit c9288ad6c):
# width x, length y, height z in game units.
REFERENCE = (0.5788, 0.7792, 0.487)

COAT = "white"  # swapped for the brown coat outside winter
PALE = "white_shade"  # muzzle and paws: stays in both coats

H, Z = 0.175, 0.31
BODY_C = Vector((0.0, 0.043, H))
HEAD_C = Vector((0.0, -0.174, Z))
HEAD_PIVOT = (0.0, -0.123, Z - 0.066)
LEG_X, LEG_FRONT, LEG_BACK = 0.069, -0.104, 0.19
EYE = (0.088, -0.311, Z + 0.04)
EYE_H, EYE_W, GLINT = 0.102, 0.076, 0.036
TAIL = ((0.0, 0.227, H), (0.207, 0.323, H + 0.084), (0.36, 0.249, H + 0.229))


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (0.119, 0.237, 0.105), ex=0.87, ey=0.9, ez=(0.65, 0.9),
               taper={"y": ("x", 0.08)}, res=(5, 7, 5))
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (0.163, 0.158, 0.15), ex=0.87, ez=0.89, res=5)
    return part


def tail_radius(t):
    knots = ((0.0, 0.03), (0.33, 0.03), (0.62, 0.04), (0.82, 0.042), (1.0, 0.032))
    for (t0, r0), (t1, r1) in zip(knots, knots[1:]):
        if t <= t1:
            return r0 + (r1 - r0) * (t - t0) / (t1 - t0)
    return knots[-1][1]


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterStoat")
    rig.body.extend(body_core(kit))

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    winter.egg(kit, head, PALE, (0.0, -0.304, Z - 0.06), (0.085, 0.089, 0.064), ez=0.85, res=3)
    winter.egg(kit, head, "ink", (0.0, -0.385, Z - 0.029), (0.041, 0.032, 0.031), ez=0.82, res=3)
    winter.eyes(rig, skull, HEAD_C, EYE, EYE_H, EYE_W, GLINT, segments=12, glint_raise=0.13, glint_side=0.09)
    winter.blush(rig, head, skull, HEAD_C, (0.138, -0.27, Z - 0.03), 0.044, 0.06, segments=8)

    for suffix, sx in winter.SIDES:
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, H))
            winter.paw(rig, name + suffix, COAT, PALE, 0.037, 0.049, 0.05, 0.074, toe=(1.0, 0.012), segments=8)
        base = Vector((sx * 0.093, -0.15, Z + 0.088))
        ear = rig.joint("Ear" + suffix, base, "Head")
        # round ears, steeper than 60 degrees, the pink lining turned forward
        kit.slab_leaf_ear(ear, ear, COAT, "pink", base, (sx * 0.45, 0.0, 0.89), (0.0, -1.0, 0.25), 0.098, 0.114, 0.05,
                          inner=(0.64, 0.62), point=0.1, segments=12, inner_segments=8, rings=(0.8,))

    tail = rig.joint("Tail", TAIL[0])
    kit.sliced_tail(TAIL, tail_radius, [(tail, COAT), (tail, "ink")], lead_in=(0.0, 0.12, H), samples=3,
                    segments=8, collar="ring")
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "stoat"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
