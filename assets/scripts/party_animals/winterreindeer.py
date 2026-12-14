"""WinterReindeer: a small brown reindeer with a red collar and a bell.

Posed in code (`entities/winterRig.ts`): it walks to a gift box and bows
to sniff it. The rig and the checks are in `winter.py`.

A brown loaf body with a thick neck, a big head with a cream muzzle, long
legs on hooves (`kit.hoof_profile`), near-level leaf ears with a cream
lining (`kit.slab_leaf_ear`) under forked antlers in the horn role, and a
cream scut. The collar is a band decal round the neck (`kit.band_decal`)
with a gold bell at the front. It shares its build with the roe deer; its
own stockier build is a later pass.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterReindeer_"
FROM_SCRATCH = True
SCALE = 1.0
BUDGET = 3800
# The model this one replaced (two shared templates, commit c9288ad6c):
# width x, length y, height z in game units.
REFERENCE = (0.6836, 0.7467, 1.0714)

COAT = "brown"
H, Z = 0.385, 0.665
BODY_C = Vector((0.0, 0.043, H))
HEAD_C = Vector((0.0, -0.174, Z))
HEAD_PIVOT = (0.0, -0.123, Z - 0.066)
NECK = (Vector((0.0, -0.086, H + 0.027)), 0.134, Vector((0.0, -0.164, Z - 0.048)), 0.115)
COLLAR = 0.6  # where the collar sits along the neck, 0 to 1
LEG_X, LEG_FRONT, LEG_BACK = 0.095, -0.104, 0.19
EYE = (0.106, -0.311, Z + 0.046)
EYE_H, EYE_W, GLINT = 0.112, 0.086, 0.04
ANTLER_SEGMENTS = 6


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (0.172, 0.237, 0.186), ex=0.87, ey=0.9, ez=(0.65, 0.9),
               taper={"y": ("x", 0.08)}, res=(6, 7, 6))
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (0.201, 0.158, 0.18), ex=0.87, ez=0.89, res=6)
    return part


def antler(kit, part, sx):
    """One antler: a beam from the crown, behind the ear, that sweeps up
    into the rear tine, and a front tine from the fork. Round tips 0.04
    across; the buried root is left open."""
    root = Vector((sx * 0.085, -0.135, Z + 0.1))
    fork = Vector((sx * 0.212, -0.118, Z + 0.25))
    points = [root, root.lerp(fork, 0.5) + Vector((sx * 0.012, 0.0, -0.008)), fork,
              Vector((sx * 0.19, -0.116, Z + 0.385))]
    curve, _ = kit.catmull_rom(points, samples=3)
    radii = kit.lerp_radii([0.042, 0.038, 0.034, 0.022], len(curve))
    kit.tube(part, "horn", curve, radii, segments=ANTLER_SEGMENTS, cap_start=False)
    tine = [fork + Vector((-sx * 0.012, 0.0, -0.012)), fork + Vector((sx * 0.05, -0.001, 0.03)),
            Vector((sx * 0.318, -0.118, Z + 0.318))]
    kit.tube(part, "horn", tine, [0.031, 0.029, 0.021], segments=ANTLER_SEGMENTS, cap_start=False)


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterReindeer")
    body = rig.body
    body.extend(body_core(kit))
    neck = kit.Part()
    kit.capsule(neck, COAT, NECK[0], NECK[1], NECK[2], NECK[3], segments=12, arc=2)
    body.extend(neck)
    # the collar: a band round the neck, lower at the front, with the bell on it
    middle = NECK[0].lerp(NECK[2], COLLAR)
    kit.band_decal(body, "holiday_red", kit.Surface(neck), middle, NECK[2] - NECK[0], 0.03, lift=0.018,
                   segments=16, rows=1)
    winter.egg(kit, body, "holiday_gold", (0.0, -0.279, 0.487), (0.052, 0.048, 0.054), res=3)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    winter.egg(kit, head, "cream", (0.0, -0.304, Z - 0.062), (0.108, 0.089, 0.066), ez=0.85, res=4)
    winter.egg(kit, head, "ink", (0.0, -0.385, Z - 0.029), (0.041, 0.032, 0.031), ez=0.82, res=3)
    winter.eyes(rig, skull, HEAD_C, EYE, EYE_H, EYE_W, GLINT)
    winter.blush(rig, head, skull, HEAD_C, (0.168, -0.265, Z - 0.03), 0.05, 0.066)

    for suffix, sx in winter.SIDES:
        antler(kit, head, sx)
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, H))
            winter.hoof(rig, name + suffix, COAT, 0.047, 0.067, 0.064, 0.082)
        base = Vector((sx * 0.115, -0.15, Z + 0.07))
        ear = rig.joint("Ear" + suffix, base, "Head")
        kit.slab_leaf_ear(ear, ear, COAT, "cream", base, (sx * 0.978, 0.0, 0.208), (0.0, -0.55, 1.0), 0.25, 0.13,
                          0.05, inner=(0.74, 0.66), point=0.3, segments=16, inner_segments=14)

    tail = rig.joint("Tail", (0.0, 0.227, H))
    winter.egg(kit, tail, "cream", (0.0, 0.257, H + 0.04), (0.069, 0.07, 0.092), (0.34, 0.0, 0.0), res=4)
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "reindeer"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
