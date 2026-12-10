"""Hedgehog (`hedgehog`): the hedgehog with a leaf in its spines.

`packages/ui/src/Avatar/assets/hedgehog.webp` as a toy figure on the
gardeners' rig, with no clothes. The spines are the silhouette: a brown
coat hugs the crown, the sides and the back of the head and ends in a
scalloped fringe round the tan face, and a few big chunky spines stand on
it in rows that radiate from the face, each leaning away from it. Two
browns alternate and every fifth spine is a sunlit orange one, as in the
portrait. The same spines run down the back of the body. The face is the
garden hedgehog's (`party_animals/hedgehog.py`): a short snout, a touch
paler than the face, with a dark round nose and a small brown smile on its
front, round ears with pink linings at the top corners of the face, big
blush and short brown brows. One leaf lies on the spines over the
hedgehog's right ear, turned up to the camera, as in the portrait. The
body is one round brown mass with a warm tan oval belly, as the portrait
shows it from the front: the arms and the legs are the coat's brown, so
they recede into the body, and only the paws and feet are tan.

A spine is the garden hedgehog's tuft: the tangent hull of a base circle
buried in the head and a round tip, so it reads as a soft chunky spike and
not a needle. The coat is the portrait's chocolate (a redder conker reads
as a fox's ruff or a lion's mane round the face), with that hedgehog's nut
caramel for the sunlit spines.

The animal parts are the shared ones in `party_avatars/creature_parts.py`.
"""

import math

from mathutils import Vector

from party_avatars import creature_parts as C
from party_avatars import figure as F

PREFIX = "HedgehogAvatar_"
PORTRAIT = "hedgehog"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Face": ("#f4cd96", 0.8),  # the portrait's warm tan: a paler one goes white and lilac in the game
    "Belly": ("#f3d3a0", 0.8),
    "Snout": ("#f8deb2", 0.8),  # a touch paler than the face
    "Paw": ("#e9b87e", 0.8),
    "Coat": ("#b56c3e", 0.8),  # chocolate: the coat, the limbs and a third of the spines
    "SpineDark": ("#965a36", 0.8),
    "SpineLight": ("#dc8e42", 0.8),  # nut caramel, toward the portrait's sunlit orange
    "Umber": ("#8a4f2e", 0.6),  # nose, brows and mouth
    "Pink": (C.PINK, 0.6),
    "Leaf": ("#4a9e32", 0.5),  # deeper than the grass it is seen against
    "Ink": (C.INK, 0.35),
    "Glint": (C.GLINT, 0.35),
}

# The face looks a little down, so the coat comes further over the brow.
FACE_AXIS = Vector((0.0, 0.975, -0.22)).normalized()
FACE_OPENING = math.radians(61)  # half angle of the face in the coat
FRINGE_LOBES = 11
SPINE_TIP = 0.045
SPINE_SEGMENTS = 6
# Rows of spines on the head: (angle from the face axis, angles round it from
# straight up, base radius, rise, sweep away from the face).
HEAD_ROWS = (
    (74.0, (-123, -82, -41, 0, 41, 82, 123), 0.158, 0.15, 0.055),
    (102.0, (-140, -100, -60, -20, 20, 60, 100, 140), 0.172, 0.165, 0.065),
    (130.0, (-150, -100, -50, 0, 50, 100, 150), 0.17, 0.16, 0.06),
    (157.0, (-135, -45, 45, 135), 0.155, 0.135, 0.05),
    (180.0, (0,), 0.155, 0.09, 0.0),  # low: it meets the back's spines when the head looks up
)
# On the back of the body: (height, angles round the body from straight back,
# base radius, rise).
BACK_ROWS = (
    (1.17, (-40, 0, 40), 0.125, 0.12),
    (0.98, (-60, -20, 20, 60), 0.135, 0.135),
    (0.79, (-42, 0, 42), 0.135, 0.13),
    (0.62, (-22, 22), 0.12, 0.1),
)
# Two browns alternate and every fifth spine is the light one, so the coat
# reads as one brown mass with sunlit spines in it, as in the portrait.
SHADES = ("Coat", "SpineDark", "Coat", "SpineLight", "SpineDark")
# A hedgehog is round: the bare body, deeper front and back than the cat's.
BODY = dict(C.BODY, rx=0.3, ry=(0.27, 0.275))


def face_dir(theta, phi):
    """Unit direction `theta` degrees from the face axis, `phi` degrees
    round it from straight up, and the direction of growing theta there
    (away from the face)."""
    c = FACE_AXIS
    e1 = Vector((0.0, 0.0, 1.0)) - c * c.z
    e1.normalize()
    e2 = c.cross(e1).normalized()
    t, p = math.radians(theta), math.radians(phi)
    u = e1 * math.cos(p) + e2 * math.sin(p)
    return c * math.cos(t) + u * math.sin(t), -c * math.sin(t) + u * math.cos(t)


def spine(kit, part, mat, surface, core, direction, base_r, rise, sweep, back, sink=0.04):
    """A soft chunky spine (the garden hedgehog's `tuft`): a fat cone with
    a round tip, from inside `surface` where the ray from `core` along
    `direction` leaves it. The centre of the tip stands `rise` above the
    surface and `sweep` along it toward `back`."""
    hit, normal = surface.project(core, Vector(core) + Vector(direction))
    b = Vector(back) - normal * normal.dot(Vector(back))
    if b.length < 1e-6:
        b = normal.orthogonal()
    b.normalize()
    tip = hit + normal * rise + b * sweep
    base = hit - normal * sink
    length = (tip - base).length
    frame = kit.frame_from(base, tip - base, b)
    alpha = math.asin(max(-0.95, min(0.95, (base_r - SPINE_TIP) / length)))
    half = alpha + (math.pi / 2 - alpha) / 2
    kit.lathe(part, mat, frame,
              [(base_r, 0.0), (SPINE_TIP * math.cos(alpha), length + SPINE_TIP * math.sin(alpha)),
               (SPINE_TIP * math.cos(half), length + SPINE_TIP * math.sin(half)), (0.0, length + SPINE_TIP)],
              SPINE_SEGMENTS, scale_xy=(1.15, 0.9))


def coat_radius(phi):
    """Angular radius of the coat round the back of the head (phi 0 toward
    the top of the face): everything but the face, with a fringe of rounded
    points round it, one in the middle of the brow."""
    return math.pi - FACE_OPENING + 0.075 * (abs(math.cos(FRINGE_LOBES * phi / 2)) ** 1.5 - 0.5)


def shell(kit, part, material, surface, core, up, front, radius, lift, dome, tuck=0.012, segments=66,
          rings=((0.35, 6), (0.62, 3), (0.86, 2), (0.96, 1))):
    """A soft cap hugging a head (the garden hedgehog's `shell`): `lift`
    above `surface` round the direction `up` seen from `core`, domed `dome`
    higher in the middle, its outline the angular radius `radius(phi)` (phi
    0 toward `front`), rolling down to a rim `tuck` under the surface. Each
    ring is (fraction of the radius, step): the inner rings take every
    `step`-th rim vertex, so only the rim carries the fine outline."""
    core, c = Vector(core), Vector(up).normalized()
    e1 = Vector(front) - c * Vector(front).dot(c)
    e1.normalize()
    e2 = c.cross(e1).normalized()

    def point(theta, phi, height):
        d = c * math.cos(theta) + (e1 * math.cos(phi) + e2 * math.sin(phi)) * math.sin(theta)
        hit, normal = surface.hit(core, d)
        if hit is None:
            hit, normal = surface.nearest(core + d)
        return hit + normal * height

    phis = [2 * math.pi * k / segments for k in range(segments)]
    verts = [point(0.0, 0.0, lift + dome)]
    ring_ids = [[0]]
    for t, step in list(rings) + [(1.0, 1)]:
        ids = []
        for phi in phis[::step]:
            height = -tuck if t >= 1.0 else (lift + dome * (1.0 - t * t)) * (1.0 - t ** 8) ** 0.5
            ids.append(len(verts))
            verts.append(point(radius(phi) * t, phi, height))
        ring_ids.append(ids)
    faces = []
    for lower, upper in zip(ring_ids, ring_ids[1:]):
        faces += kit._stitch(lower, upper)
    a, b, cc = (verts[i] for i in faces[0][:3])
    if (b - a).cross(cc - a).dot(verts[0] - core) < 0:
        faces = [list(reversed(f)) for f in faces]
    part.add(verts, faces, material)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = F.HEAD_C

    # body: a brown pear with a wide cream belly and spines down the back
    body = C.fur_body(fig, m["Coat"], shape=BODY)
    C.belly(fig, m["Belly"], body, radius=0.95, squash=(1.2, 1.0), direction=(0.0, 1.0, 0.02))
    C.paw_limbs(fig, m["Coat"], m["Paw"])
    count = 0
    for z, angles, base_r, rise in BACK_ROWS:
        core = Vector((0.0, 0.0, z))
        for a in angles:
            a = math.radians(a)
            shade = SHADES[(count * 2 + 1) % len(SHADES)]
            count += 1
            spine(kit, fig.part(f"BackSpines_{shade}", "BodyPivot"), m[shade], body, core,
                  (math.sin(a), -math.cos(a), 0.0), base_r, rise, 0.05, (0.0, -0.2, -1.0))

    # head: the beige face, the coat round it and the spines on the coat
    head = F.head(fig, m["Face"])
    shell(kit, fig.part("Coat", "HeadPivot"), m["Coat"], head, c, -FACE_AXIS, (0.0, 0.0, 1.0), coat_radius, 0.03,
          0.015)
    for row, (theta, phis, base_r, rise, sweep) in enumerate(HEAD_ROWS):
        for k, phi in enumerate(phis):
            d, away = face_dir(theta, phi)
            if (c + d * 0.4).z < c.z - 0.3:
                continue  # under the head, inside the body
            shade = SHADES[(3 * row + 2 * k + 1) % len(SHADES)]
            spine(kit, fig.part(f"Spines_{shade}", "HeadPivot"), m[shade], head, c, d, base_r, rise, sweep, away)

    # the leaf on the spines over the hedgehog's right ear (+X): a pointed
    # pillow that lies on them, its stalk end among the spines and its point
    # out past them, its face up toward the camera
    leaf_frame = kit.frame_from(c + Vector((0.3, 0.1, 0.52)), (0.1, 0.35, 0.93), (0.9, 0.0, 0.3))
    kit.slab(fig.part("Leaf", "HeadPivot"), m["Leaf"], leaf_frame,
             [(0.0, -0.18), (0.075, -0.13), (0.12, -0.02), (0.11, 0.09), (0.055, 0.18), (0.0, 0.25), (-0.055, 0.18),
              (-0.11, 0.09), (-0.12, -0.02), (-0.075, -0.13)], 0.07, segments=14, rings=(0.6,), cap=2.2)

    for name, sx in F.SIDES:
        # round ears at the top corners of the face, the lining turned forward
        ear = c + Vector((sx * 0.36, 0.2, 0.27))
        kit.blob(fig.part(f"Ear_{name}", "HeadPivot"), m["Face"], ear, 0.127, 0.077, 0.127, res=3)
        kit.blob(fig.part(f"EarLining_{name}", "HeadPivot"), m["Pink"], ear + Vector((sx * 0.012, 0.055, 0.006)),
                 0.075, 0.037, 0.075, res=2)

    muzzle_c = c + Vector((0.0, 0.355, -0.14))
    muzzle = C.muzzle(fig, m["Snout"], muzzle_c, rx=0.165, ry=(0.1, 0.15), rz=(0.115, 0.095), notch=0.0,
                      taper={"y": ("x", -0.2)}, ey=(1.0, 0.85))
    C.nose(fig, m["Umber"], muzzle, muzzle_c, size=(0.066, 0.056, 0.054), aim=(0.0, 1.0, 0.75), taper=0.0)
    # the smile lies on the front of the snout, just under the nose
    C.mouth(fig, m["Umber"], muzzle, muzzle_c, width=0.05, z=0.02, dip=0.018, reach=0.15)
    C.face(fig, head, m["Ink"], m["Glint"], rosy=m["Pink"], brow=m["Umber"], brow_z=-0.012)

    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Body", ["Thigh_L", "Thigh_R"], ["Foot_L", "Foot_R"], C.paw_joints())
