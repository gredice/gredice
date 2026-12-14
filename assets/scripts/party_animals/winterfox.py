"""WinterFox: an orange fox with a white-tipped brush.

Posed in code (`entities/winterRig.ts`): it walks, sniffs, twitches its
ears and curls up with its chin on the brush. The rig and the checks are
in `winter.py`. The fox is drawn at 1.0 on a walk route and at 0.68 on
its short circuit (`poseWinterAnimal`), so the floors are checked at 0.68.

One loaf body and one big head with a fox's mask: a snout that tapers to a
small nose, orange along its top and white below (`snout`: one egg, the
colours meeting on a grid line), and a white cheek either side of it
(`kit.decal`) that reaches up to the eye and carries the blush. The bib
and the tail tip are the same white fur role. Flat cone ears
(`kit.cone_ear`) with a pink lining that follows their outline; legs on
dark mitten paws; and one brush (`kit.sliced_tail`) that sweeps round to
the fox's left. Its white tip is a joint of its own (`TailTip`, a child of
`Tail`) that starts on a ring shared with the orange brush, where the
brush ends in a ball. The curl lays the brush along the flank and bends
the tip in at that ring until it lies under the chin, while the head
turns back to it and tips the face up; the mask then shows from all four
sides of the game camera, so the tail keeps that path and that joint.
`winterWildlife.unit.ts` holds the chin, the nose (`NOSE`) and the end of
the tip in the head's and the tip's frames: change them there with these.
"""

from mathutils import Vector

from . import winter

PREFIX = "WinterFox_"
FROM_SCRATCH = True
SCALE = 0.68  # the smallest size the game draws it at (poseWinterAnimal)
BUDGET = 3800
# The model this one replaced (two shared templates, commit c9288ad6c) at
# SCALE: width x, length y, height z in game units.
REFERENCE = (0.4113, 0.5637, 0.4559)

COLOURS = {"sock": "#a35c3c"}  # the goat's dark fur

H, Z = 0.211, 0.377  # body centre and head centre heights
BODY_C = Vector((0.0, 0.043, H))
HEAD_C = Vector((0.0, -0.174, Z))
HEAD_PIVOT = (0.0, -0.123, Z - 0.066)
LEG_X, LEG_FRONT, LEG_BACK = 0.095, -0.104, 0.19
EYE = (0.106, -0.311, Z + 0.05)
SNOUT_C = Vector((0.0, -0.3, Z - 0.068))
NOSE = Vector((0.0, -0.41, Z - 0.05))
EYE_H, EYE_W, GLINT = 0.112, 0.086, 0.04
TAIL = ((0.0, 0.227, H), (0.2, 0.312, H + 0.084), (0.35, 0.245, H + 0.224))


def body_core(kit):
    part = kit.Part()
    winter.egg(kit, part, "orange", BODY_C, (0.158, 0.237, 0.148), ex=0.87, ey=0.9, ez=(0.65, 0.9),
               taper={"y": ("x", 0.08)}, res=(6, 7, 6))
    return part


def head_core(kit):
    part = kit.Part()
    winter.egg(kit, part, "orange", HEAD_C, (0.209, 0.158, 0.18), ex=0.87, ez=0.89, res=6)
    return part


def snout(kit, part):
    """The snout: one egg tapering to the nose, orange above its middle
    grid line and white below it, so the colours meet on a clean line."""
    first = len(part.faces)
    winter.egg(kit, part, "orange", SNOUT_C, (0.096, 0.118, 0.066), ez=(0.85, 0.8), taper={"y": ("x", 0.34)},
               res=4)
    white = part.slot("white")
    for k in range(first, len(part.faces)):
        face, _ = part.faces[k]
        if sum(part.verts[i].z for i in face) / len(face) < SNOUT_C.z:
            part.faces[k] = (face, white)


def brush(t):
    """Tail radius along the curve: a full brush, widest past the middle,
    with a round tip."""
    knots = ((0.0, 0.05), (0.33, 0.058), (0.62, 0.076), (0.78, 0.08), (0.92, 0.064), (1.0, 0.042))
    for (t0, r0), (t1, r1) in zip(knots, knots[1:]):
        if t <= t1:
            return r0 + (r1 - r0) * kit_smooth((t - t0) / (t1 - t0))
    return knots[-1][1]


def kit_smooth(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def build(kit, party_style):
    rig = winter.Rig(kit, party_style, "WinterFox", COLOURS)
    body = rig.body
    body.extend(body_core(kit))
    torso = kit.Surface(body)
    # white bib on the chest, between the front legs
    kit.decal(body, "white", torso, BODY_C, (0.0, -1.0, -0.42), 0.5, squash=(1.0, 0.8), rings=3, segments=16,
              lift=0.014)

    head = rig.joint("Head", HEAD_PIVOT)
    head.extend(head_core(kit))
    skull = kit.Surface(head)
    for _, sx in winter.SIDES:  # white cheeks beside the snout, inside the head's outline
        kit.decal(head, "white", skull, HEAD_C, (sx * 0.86, -1.0, -0.4), 0.5, squash=(0.82, 1.0),
                  harmonics=((2, 0.1, 0.6 * sx),), rings=3, segments=14, lift=0.014)
    cheeks = kit.Surface(head)
    snout(kit, head)
    winter.egg(kit, head, "ink", NOSE, (0.028, 0.025, 0.024), ez=0.82, res=3)
    # the eyes lie on the skull, above the cheeks and the snout
    winter.eyes(rig, skull, HEAD_C, EYE, EYE_H, EYE_W, GLINT)
    winter.blush(rig, head, cheeks, HEAD_C, (0.158, -0.276, Z - 0.04), 0.05, 0.066, on_top=True)

    for suffix, sx in winter.SIDES:
        for name, y in (("LegF", LEG_FRONT), ("LegB", LEG_BACK)):
            rig.joint(name + suffix, (sx * LEG_X, y, H))
            winter.paw(rig, name + suffix, "orange", "sock", 0.047, 0.067, 0.054, 0.084, toe=(1.06, 0.006))
        base = Vector((sx * 0.119, -0.15, Z + 0.088))
        ear = rig.joint("Ear" + suffix, base, "Head")
        kit.cone_ear(ear, ear, "orange", "pink", base, (sx * 0.178, -0.118, Z + 0.262), 0.092, 0.03,
                     (0.0, -1.0, 0.3), flatten=0.5, inner=(0.62, 0.68), segments=16)

    tail = rig.joint("Tail", TAIL[0])
    tip = rig.joint("TailTip", TAIL[1], "Tail")
    kit.sliced_tail(TAIL, brush, [(tail, "orange"), (tip, "white")], lead_in=(0.0, 0.11, H), samples=4,
                    segments=12, collar="ring")
    rig.finish()


def check(kit):
    legs = ["LegFL", "LegFR", "LegBL", "LegBR"]
    winter.check(kit, PREFIX, SCALE, BUDGET, REFERENCE, winter.woodland_poses(PREFIX, "fox"), body_core(kit),
                 head_core(kit), legs, tails=["Tail"], joints=[("EarL", "Head"), ("EarR", "Head")])
