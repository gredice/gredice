"""WinterReindeer: a stocky brown reindeer with a red collar and a bell.

Posed in code (`entities/winterRig.ts`): it walks to a gift box and bows
to sniff it. The rig and the checks are in `winter.py`.

Its own build, about a fifth bigger than the roe deer and a quarter wider
(`winterroedeer.py` is the slender one of the two): a deep brown barrel on
thick legs with broad hooves (`kit.hoof_profile`), a thick pale neck with a
cream ruff on the chest, and a big head with a broad cream muzzle. The
near-level leaf ears with a cream lining (`kit.slab_leaf_ear`) sit on the
sides of the head; the antlers, in the horn role, rise from the crown
between them and sweep back and out, so a twitching ear never meets a
beam. The collar is a band decal round the neck (`kit.band_decal`) with a
gold bell at the front, and the scut is cream.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterReindeer_"
FROM_SCRATCH = True
SCALE = 1.0
BUDGET = 3800
# The model this one replaced (two shared templates, commit c9288ad6c):
# width x, length y, height z in game units. The review asked for a bigger,
# stockier reindeer, so this one is longer and taller on purpose.
REFERENCE = (0.6836, 0.7467, 1.0714)

COAT = "brown"
H, Z = 0.432, 0.782
BODY_C = Vector((0.0, 0.05, H))
HEAD_C = Vector((0.0, -0.192, Z))
HEAD_PIVOT = (0.0, -0.14, Z - 0.07)
NECK = (Vector((0.0, -0.09, H + 0.05)), 0.168, Vector((0.0, -0.182, Z - 0.06)), 0.142)
COLLAR = 0.5  # where the collar sits along the neck, 0 to 1
LEG_X, LEG_FRONT, LEG_BACK = 0.118, -0.11, 0.212
EYE = (0.116, -0.35, Z + 0.05)
EYE_H, EYE_W, GLINT = 0.118, 0.09, 0.042
ANTLER_SEGMENTS = 6


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, BODY_C, (0.215, 0.272, 0.228), ex=0.87, ey=0.9, ez=(0.65, 0.9),
               taper={"y": ("x", 0.06)}, res=(6, 7, 6))
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, COAT, HEAD_C, (0.208, 0.174, 0.19), ex=0.87, ez=0.89, res=6)
    return part


def antler(kit, part, sx):
    """One antler: a beam from the crown, inside and behind the ear, that
    sweeps up, back and out, with a brow tine forward from low on the beam
    and a second tine outward below the tip. Round tips 0.045 across; the
    buried root is left open."""
    root = Vector((sx * 0.076, -0.15, Z + 0.1))
    low = Vector((sx * 0.112, -0.132, Z + 0.24))
    high = Vector((sx * 0.2, -0.104, Z + 0.33))
    tip = Vector((sx * 0.258, -0.118, Z + 0.405))
    curve, _ = kit.catmull_rom([root, low, high, tip], samples=3)
    kit.tube(part, "horn", curve, kit.lerp_radii([0.048, 0.043, 0.037, 0.026], len(curve)),
             segments=ANTLER_SEGMENTS, cap_start=False)
    brow = [low + Vector((0.0, 0.012, -0.014)), low + Vector((sx * 0.008, -0.05, 0.03)),
            Vector((sx * 0.13, -0.232, Z + 0.32))]
    kit.tube(part, "horn", brow, [0.034, 0.032, 0.025], segments=ANTLER_SEGMENTS, cap_start=False)
    side = [high + Vector((-sx * 0.014, 0.0, -0.012)), high + Vector((sx * 0.05, 0.004, 0.016)),
            Vector((sx * 0.325, -0.088, Z + 0.355))]
    kit.tube(part, "horn", side, [0.032, 0.03, 0.024], segments=ANTLER_SEGMENTS, cap_start=False)


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterReindeer")
    body = rig.body
    body.extend(body_core(kit))
    # the pale neck, and the ruff that hangs from it over the chest
    neck = kit.Part()
    kit.capsule(neck, "cream", NECK[0], NECK[1], NECK[2], NECK[3], segments=12, arc=2)
    body.extend(neck)
    winter.egg(kit, body, "cream", (0.0, -0.176, H + 0.012), (0.158, 0.1, 0.15), (0.3, 0.0, 0.0), ez=(0.8, 0.9),
               res=4)
    # the collar: a band round the neck, with the bell on it
    middle = NECK[0].lerp(NECK[2], COLLAR)
    kit.band_decal(body, "holiday_red", kit.Surface(neck), middle, NECK[2] - NECK[0], 0.032, lift=0.018,
                   segments=16, rows=1)
    winter.egg(kit, body, "holiday_gold", (0.0, -0.306, H + 0.118), (0.054, 0.05, 0.056), res=3)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    winter.egg(kit, head, "cream", (0.0, -0.33, Z - 0.066), (0.122, 0.096, 0.078), ez=0.85, res=4)
    winter.egg(kit, head, "ink", (0.0, -0.412, Z - 0.03), (0.042, 0.032, 0.032), ez=0.82, res=3)
    winter.eyes(rig, skull, HEAD_C, EYE, EYE_H, EYE_W, GLINT)
    winter.blush(rig, head, skull, HEAD_C, (0.18, -0.295, Z - 0.034), 0.052, 0.068)

    for suffix, sx in winter.SIDES:
        antler(kit, head, sx)
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, H - 0.02))
            winter.hoof(rig, name + suffix, COAT, 0.06, 0.086, 0.084, 0.094, bottom=0.06, bevel=0.024)
        base = Vector((sx * 0.16, -0.17, Z + 0.03))
        ear = rig.joint("Ear" + suffix, base, "Head")
        kit.slab_leaf_ear(ear, ear, COAT, "cream", base, (sx * 0.985, 0.04, 0.17), (0.0, -0.55, 1.0), 0.23, 0.125,
                          0.05, inner=(0.74, 0.66), point=0.3, segments=16, inner_segments=14)

    tail = rig.joint("Tail", (0.0, 0.272, H + 0.03))
    winter.egg(kit, tail, "cream", (0.0, 0.31, H + 0.07), (0.07, 0.066, 0.086), (0.34, 0.0, 0.0), res=4)
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "reindeer"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
