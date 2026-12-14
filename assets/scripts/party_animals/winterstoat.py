"""WinterStoat: a small white winter stoat with a dark tail tip.

Posed in code (`entities/winterRig.ts`): it runs, looks up and tucks itself
in beside cover. The rig and the checks are in `winter.py`.

A small critter drawn at its own size: one long, low bean with an arched
back on stub legs, a long neck that carries a small flat head no wider than
the body, a short tapered muzzle with a small nose, small round ears low on
the sides of the head, and a short straight tail whose last third is dark.

The coat is the white fur role. Outside winter the game swaps exactly that
vertex colour for the brown coat (`winterAnimalGeometry` in
`entities/winterWildlife.ts`), so everything that stays pale in summer uses
the white fur shade: the muzzle, the throat and belly (one decal under the
neck and chest, another along the belly) and the paws. The eyes, nose and
tail tip stay ink.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterStoat_"
FROM_SCRATCH = True
SCALE = 1.0
BUDGET = 2000  # a small critter
# The review's size for the rebuild (`docs/winter-collection-2026-review-
# findings.md`: a critter smaller than the rabbit, where the first stoat was
# fox-sized at 0.58 x 0.78 x 0.49): width x, length y, height z in game units.
REFERENCE = (0.17, 0.58, 0.22)

COAT = "white"  # swapped for the brown coat outside winter
PALE = "white_shade"  # muzzle, throat, belly and paws: stays in both coats

H = 0.096  # body centre height
BODY_C = Vector((0.0, 0.04, H))
BODY = dict(rx=0.074, ry=(0.158, 0.15), rz=(0.052, 0.062), ex=0.9, ey=0.88, ez=(0.7, 0.9),
            taper={"y": ("x", 0.06)}, droop=0.014, res=(4, 7, 4))
NECK = ((0.0, -0.1, H + 0.022), 0.054, (0.0, -0.168, H + 0.044), 0.057)
HEAD_C = Vector((0.0, -0.172, 0.142))
HEAD = dict(rx=0.068, ry=(0.088, 0.078), rz=(0.056, 0.062), ex=0.9, ey=0.9, ez=(0.8, 0.9),
            taper={"y": ("x", 0.1)}, res=5)
HEAD_PIVOT = (0.0, -0.128, 0.118)
LEG_X, LEG_FRONT, LEG_BACK, HIP = 0.033, -0.045, 0.132, 0.083
EYE = (0.039, -0.262, 0.162)
EYE_H, EYE_W, GLINT, GLINT_RAISE = 0.06, 0.052, 0.025, 0.1
# the pivot, the start of the dark tip (two thirds along) and the end
TAIL = ((0.0, 0.168, H + 0.012), (0.0, 0.236, H + 0.03), (0.0, 0.268, H + 0.04))


def body_core(kit):
    part = kit.Part()
    kit.blob(part, COAT, BODY_C, **BODY)
    return part


def head_core(kit):
    part = kit.Part()
    kit.blob(part, COAT, HEAD_C, **HEAD)
    return part


def tail_radius(t):
    """A short tail, a little fuller at the dark tip."""
    return 0.024 + 0.006 * min(1.0, t / 0.7)


def eyes(rig, skull):
    """The critter's eyes: `kit.eye`'s layout with lower pads. The kit's eye
    stands 0.04 proud at its dome and its glint 0.007 above that, which on a
    head 0.14 wide lifts the far eye's glint off its eye in a side view."""
    kit = rig.kit
    for suffix, sx in winter.SIDES:
        eye = rig.joint("Eye" + suffix, None, "Head", gloss=True)
        shine = rig.joint("Glint" + suffix, None, "Eye" + suffix, gloss=True)
        core = Vector((sx * HEAD_C.x, HEAD_C.y, HEAD_C.z))
        centre, normal = kit.pad(eye, "ink", skull, Vector((sx * EYE[0], EYE[1], EYE[2])), core, EYE_H / 2,
                                 EYE_W / 2, 0.004, u_hint=(0, 0, 1), rim=0.008, dome=0.008, segments=12,
                                 rings=(0.0, 0.6, 0.9, 1.0), lift=(1.0, 0.85, 0.35, None))
        up = Vector((0, 0, 1)) - normal * normal.z
        up.normalize()
        kit.pad(shine, "glint", kit.Surface(eye), centre + up * (EYE_H * GLINT_RAISE), centre + normal * 0.4,
                GLINT * 0.56, GLINT / 2, 0.003, u_hint=(0, 0, 1), rim=0.004, segments=9, rings=(0.0, 0.7, 1.0),
                lift=(1.0, 0.75, None))
        rig.place("Eye" + suffix, centre)
        rig.place("Glint" + suffix, sum(shine.verts, Vector()) / len(shine.verts))


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterStoat")
    body = rig.body
    body.extend(body_core(kit))
    kit.capsule(body, COAT, NECK[0], NECK[1], NECK[2], NECK[3], segments=8, arc=2)
    torso = kit.Surface(body)
    # throat and chest, then the belly: pale in both coats
    kit.decal(body, PALE, torso, (0.0, -0.06, H + 0.01), (0.0, -1.0, -0.45), 0.6, squash=(1.0, 0.5), rings=2,
              segments=12, lift=0.008, tuck=0.008, shoulder=0.02)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    winter.egg(kit, head, PALE, (0.0, -0.248, 0.124), (0.038, 0.044, 0.031), ez=0.85, taper={"y": ("x", 0.22)},
               res=3)
    winter.egg(kit, head, "ink", (0.0, -0.29, 0.133), (0.0185, 0.017, 0.0165), ez=0.85, res=2)
    eyes(rig, skull)
    winter.blush(rig, head, skull, HEAD_C, (0.066, -0.212, 0.118), 0.04, 0.046, segments=8)

    for suffix, sx in winter.SIDES:
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, HIP))
            winter.paw(rig, name + suffix, COAT, PALE, 0.021, 0.036, 0.027, 0.036, bottom=0.022,
                       toe=(1.25, 0.012), segments=7)
        base = Vector((sx * 0.05, -0.132, 0.176))
        ear = rig.joint("Ear" + suffix, base, "Head")
        # small round ears low on the sides of the head, steeper than 60
        # degrees, the pink lining turned forward
        kit.slab_leaf_ear(ear, ear, COAT, "pink", base - Vector((sx * 0.012, 0.0, 0.026)), (sx * 0.42, 0.0, 0.91),
                          (0.0, -1.0, 0.2), 0.074, 0.064, 0.032, inner=(0.6, 0.6), point=0.05, segments=10,
                          inner_segments=8, rings=(0.8,), lining_height=0.006, lining_rim=0.006)

    tail = rig.joint("Tail", TAIL[0])
    kit.sliced_tail(TAIL, tail_radius, [(tail, COAT), (tail, "ink")], lead_in=(0.0, 0.1, H + 0.002), samples=2,
                    segments=7, collar="ring")
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "stoat"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
