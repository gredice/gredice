"""Garden cat (`garden-cat`): the orange tabby in the green neckerchief.

`packages/ui/src/Avatar/assets/garden-cat.webp` as a toy figure on the
gardeners' rig: a marmalade cat with no clothes but its neckerchief. The
head is orange with three darker stripes over the crown and two on each
cheek, wide pointed ears with pink linings, a peach-cream lower face (the
cat's two-puff muzzle, the chin and the cheeks up to just under the eyes),
a pink nose, a small brown smile and two cream whiskers a side. The body is
one orange pear with a broad cream chest and belly, tabby stripes across
the back, a ring round each arm and above each knee, cream paws, and a
ringed tail that stands up behind. The green neckerchief is a soft roll
round the neck with its triangle on the chest and the knot on the cat's
right shoulder, with two pointed cloth ends that fan out from it, as in
the portrait. The stripes are low and flat, like painted markings.

The colours are the portrait's marmalade and peach cream, with the garden
cat's pink (`party_animals/cat.py`). The animal parts are the shared ones
in `party_avatars/creature_parts.py`.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import creature_parts as C
from party_avatars import figure as F

PREFIX = "GardenCatAvatar_"
PORTRAIT = "garden-cat"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Fur": ("#f8a23c", 0.8),  # marmalade: yellower than the fox
    "Stripe": ("#d4661a", 0.8),  # the tabby stripes and the brows
    "Cream": ("#f5d29c", 0.8),  # the portrait's peach cream: a paler one washes out to white in the game
    "Pink": ("#f49aa6", 0.55),  # the garden cat's ear lining and nose
    "Kerchief": ("#379a50", 0.8),
    "Mouth": ("#7a4a3a", 0.5),  # the portrait's brown mouth
    "Ink": (C.INK, 0.35),
    "Glint": (C.GLINT, 0.35),
}

# low and flat: a taller stripe catches the light as a piped ridge
STRIPE_W, STRIPE_T, STRIPE_SINK = 0.08, 0.032, 0.5


def arc_on(surface, core, directions):
    """Points on `surface` where the rays from `core` along `directions`
    leave it."""
    core = Vector(core)
    return [surface.project(core, core + Vector(d))[0] for d in directions]


def neckerchief(fig, cloth, body):
    """A soft roll round the neck, the triangle on the chest, and the knot
    on the cat's right shoulder (+X) with two pointed cloth ends that fan
    out from it, one out over the shoulder and one down in front of it."""
    kit = fig.kit
    kit.lathe(fig.part("Kerchief", "BodyPivot"), cloth, kit.translation((0.0, 0.0, 0.0)),
              [(0.12, 1.18), (0.25, 1.18), (0.31, 1.22), (0.318, 1.275), (0.275, 1.33), (0.12, 1.35)], segments=18)
    chest = fig.surface("Body", "Belly", "Kerchief")  # draped over the cream chest, so it cannot show through
    fig.panel("KerchiefFront", cloth, chest, Vector((0.0, 0.3, 1.07)), C.BODY_C + Vector((0.0, 0.0, 0.2)), 0.28, 0.34,
              height=0.03, segments=18, outline=F.polygon(3, math.pi, 0.3), drape=True)
    knot = Vector((0.28, 0.19, 1.29))
    kit.blob(fig.part("KerchiefKnot", "BodyPivot"), cloth, knot, 0.05, 0.048, 0.046, res=2)
    # each end is a leaf of cloth: narrow at the knot, widest past the middle, a point at the tip
    leaf = [(-0.5, 0.0), (-0.34, 0.2), (-0.05, 0.42), (0.2, 0.42), (0.4, 0.2), (0.5, 0.0), (0.4, -0.2), (0.2, -0.42),
            (-0.05, -0.42), (-0.34, -0.2)]
    for node, end, face in (("KerchiefEnd_A", Vector((0.29, 0.02, 0.07)), Vector((0.0, 1.0, 0.5))),
                            ("KerchiefEnd_B", Vector((0.2, 0.1, -0.2)), Vector((0.2, 1.0, 0.3)))):
        length = end.length
        u = end.normalized()
        n = face - u * face.dot(u)
        n.normalize()
        v = n.cross(u)
        o = knot + u * (length * 0.5 + 0.01)
        frame = Matrix(((u.x, v.x, n.x, o.x), (u.y, v.y, n.y, o.y), (u.z, v.z, n.z, o.z), (0.0, 0.0, 0.0, 1.0)))
        kit.slab(fig.part(node, "BodyPivot"), cloth, frame, [(x * length, y * 0.56 * length) for x, y in leaf], 0.06,
                 segments=14, rings=(0.6,), cap=2.2)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = F.HEAD_C

    # body: one orange pear, a cream chest and belly, stripes across the back
    body = C.fur_body(fig, m["Fur"])
    # the cream chest is broad and starts right under the neckerchief
    C.belly(fig, m["Cream"], body, direction=(0.0, 1.0, 0.1), radius=0.64, squash=(1.45, 1.3),
            harmonics=((4, 0.05, math.pi),), segments=20)
    for k, (z, reach) in enumerate(((1.1, 62), (0.93, 70), (0.76, 66))):
        core = Vector((0.0, 0.0, z))
        points = arc_on(body, core, [(math.sin(math.radians(a)), -math.cos(math.radians(a)), 0.0)
                                     for a in (-reach, -reach / 3, reach / 3, reach)])
        fig.strip(f"BackStripe_{k}", m["Stripe"], body, points, STRIPE_W, STRIPE_T, sink=STRIPE_SINK)

    C.paw_limbs(fig, m["Fur"], m["Cream"])
    for name, _ in F.SIDES:
        # one tabby ring round each upper arm and above each knee: higher up
        # they read as a sleeve cuff and the hem of a pair of shorts
        for node, limb, pivot, drop in (("ArmStripe", "UpperArm", "ArmPivot", 0.2), ("LegStripe", "Thigh", "LegPivot", 0.25)):
            top = fig.pivot(f"{pivot}_{name}").translation
            kit.band_decal(fig.part(f"{node}_{name}", f"{pivot}_{name}"), m["Stripe"],
                           kit.Surface(fig.part(f"{limb}_{name}")), top + Vector((0.0, 0.0, -drop)), (0.0, 0.0, 1.0),
                           0.026, lift=0.012, tuck=0.01, shoulder=0.014, segments=12, rows=1, up=(0.0, 1.0, 0.0))

    # the tail: up behind the back, ringed
    slices, fractions = [], (0.2, 0.34, 0.5, 0.64, 0.8, 1.0)
    for k, end in enumerate(fractions):
        slices.append(("Tail" if k % 2 == 0 else "TailStripes", m["Fur"] if k % 2 == 0 else m["Stripe"], end))
    slices[-1] = ("TailStripes", m["Stripe"], 1.0)
    C.tail(fig, slices,
           [(0.0, -0.1, 0.62), (0.0, -0.3, 0.57), (0.03, -0.45, 0.68), (0.08, -0.5, 0.9), (0.12, -0.46, 1.12),
            (0.13, -0.38, 1.28)],
           lambda t: 0.112 - 0.012 * t, samples=3, segments=8)

    neckerchief(fig, m["Kerchief"], body)

    # head: orange, the lower face cream
    head = F.head(fig, m["Fur"])
    kit.decal(fig.part("Mask", "HeadPivot"), m["Cream"], head, c, (0.0, 0.78, -0.62), 0.6,
              harmonics=((2, 0.08, math.pi),), squash=(0.78, 1.25), rings=3, segments=22, lift=0.018, tuck=0.014,
              inner_segments=11)
    # tabby stripes: three over the crown, two on each cheek
    for k, (x, start, stop) in enumerate(((0.0, 38, 150), (-0.36, 46, 138), (0.36, 46, 138))):
        angles = [math.radians(start + (stop - start) * i / 3) for i in range(4)]
        points = arc_on(head, c, [(x, math.cos(a), math.sin(a)) for a in angles])
        fig.strip(f"CrownStripe_{k}", m["Stripe"], head, points, STRIPE_W, STRIPE_T, sink=STRIPE_SINK,
                  pivot="HeadPivot")
    for name, sx in F.SIDES:
        for k, (z, start, stop) in enumerate(((0.02, -42, 22), (-0.2, -36, 14))):
            angles = [math.radians(start + (stop - start) * i / 2) for i in range(3)]
            points = arc_on(head, c, [(sx * math.cos(a), math.sin(a), z) for a in angles])
            fig.strip(f"CheekStripe_{name}{k}", m["Stripe"], head, points, STRIPE_W * 0.9, STRIPE_T,
                      sink=STRIPE_SINK, pivot="HeadPivot")
        C.pointed_ear(fig, name, m["Fur"], m["Pink"], c + Vector((sx * 0.27, -0.03, 0.2)),
                      c + Vector((sx * 0.4, -0.01, 0.6)), 0.2, 0.06, face=(0.0, 1.0, 0.12), flatten=0.65,
                      inner=(0.66, 0.62), segments=10)

    muzzle_c = c + Vector((0.0, 0.36, -0.17))
    muzzle = C.muzzle(fig, m["Cream"], muzzle_c, rx=0.185, ry=(0.1, 0.12), rz=(0.115, 0.095), notch=0.035)
    C.nose(fig, m["Pink"], muzzle, muzzle_c, size=(0.058, 0.044, (0.04, 0.046)), aim=(0.0, 1.0, 0.95))
    C.mouth(fig, m["Mouth"], muzzle, muzzle_c, width=0.062, z=0.012, dip=0.03, reach=0.12)
    surface = fig.surface("Head", "Mask")
    for name, sx in F.SIDES:
        # whiskers: two short cream bars on each cheek, fanning out
        for k, (z0, z1) in enumerate(((-0.13, -0.1), (-0.215, -0.235))):
            points = arc_on(surface, c, [(sx * math.cos(math.radians(a)), math.sin(math.radians(a)), z)
                                         for a, z in ((50, z0), (41, (z0 + z1) / 2), (32, z1))])
            fig.strip(f"Whisker_{name}{k}", m["Cream"], surface, points, 0.05, 0.044, segments=6, sink=0.3,
                      samples=1, pivot="HeadPivot")
    C.face(fig, head, m["Ink"], m["Glint"], rosy=None, brow=m["Stripe"])

    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Body", ["Thigh_L", "Thigh_R"], ["Foot_L", "Foot_R"], C.paw_joints())
