"""Bumbar (`bumblebee`): the round fuzzy bumblebee of the portraits, flying.

`packages/ui/src/Avatar/assets/bumblebee.webp` as a large bug that hovers
(`figure.FLYER_RIG`, kind "flyer"), not a figure on two legs. The body
hangs nose up, the way a bumblebee hovers: a big round yellow head with the
portrait's face (short arched brown brows, a broad smile) and a dark brown
hood that covers the crown, the back of the head and the temples and comes
to a point down the forehead, two brown antennae with round yellow tips, a
fluffy golden ruff of soft lumps round the neck, one round yellow body,
wider than the head, with two broad brown stripes that wrap all the way
round and a brown cap over the whole tail, a small brown stinger, six short
brown legs that dangle under the belly, and two pairs of rounded cream
wings on the back.

The game camera looks down the body's long axis from the front, so it sees
the stripes edge on: they are wider than the yellow between them, the way
the portrait's bottom half is mostly brown, and the yellow bands keep about
0.1 so the side and the back still read as a striped bee.

The code beats the wing pivots about the bug's long axis (0.45 rad down to
0.65 up from this rest pose), bobs and tilts the body pivot and nods the
head (`gardenAvatarBugRig.ts`). Each side's two wings are one node, rooted
inside the back at the wing pivot, under the ruff. They rise out and a
little back from the shoulders, so the down stroke ends about level, clear
of the round back, and from the front the camera sees them spread either
side of the head.

The stripes are the portrait's dark brown, lifted to a value of about 0.55
(GAME_ART.md, "Colour"); eyes and smile are the game's ink violet. The
lowest point (the hind feet) hovers 0.32 game units above the ground;
perching, 0.3 model units lower, leaves them 0.11 above the seat.
"""

import math

from mathutils import Vector

from party_avatars import bug_parts as B
from party_avatars import figure as F

PREFIX = "BumblebeeAvatar_"
PORTRAIT = "bumblebee"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True
KIND = "flyer"
WINGS = F.FLYER_WINGS["bumblebee"]

# On-screen colour of a sunlit face and roughness, per material role.
COLOURS = {
    "Yellow": ("#fbbf2a", 0.6),
    "Brown": ("#8f5230", 0.6),  # stripes, cap, antennae, legs and stinger
    "Ruff": ("#ffd566", 0.8),  # golden fluff, a shade lighter than the body
    "Wing": ("#fdf0cf", 0.4),
    "Rosy": ("#f5976a", 0.6),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# The hover point (the body pivot) and how far the nose points up.
HOVER = Vector((0.0, 0.0, 1.1))
PITCH = math.radians(58)
# Pivots, relative to the body pivot: the neck, inside head and body, and
# the wing roots, inside the top of the back.
NECK = Vector((0.0, 0.22, 0.36))
WING_ROOT = Vector((0.13, -0.18, 0.35))
PIVOTS = {
    "BodyPivot": tuple(HOVER),
    "HeadPivot": tuple(NECK),
    "WingPivot_L": (-WING_ROOT.x, WING_ROOT.y, WING_ROOT.z),
    "WingPivot_R": tuple(WING_ROOT),
}

# Body, in its own frame (y along the nose axis, z toward the back): a
# round egg, longer and a little narrower toward the tail.
BODY = dict(rx=0.52, ry=(0.56, 0.42), rz=(0.48, 0.46), ex=0.95, ey=(0.85, 0.95), ez=0.95, res=7,
            taper={"y": ("x", 0.1)})
# Stripes: (along the axis from the hover point, half width). The brown bands
# are wider than the yellow between them, and the last one is a cap over the
# whole tail, from TAIL_CAP down.
STRIPES = ((0.07, 0.08), (-0.215, 0.085))
TAIL_CAP = -0.42
HEAD_C = HOVER + Vector((0.0, 0.33, 0.58))
HEAD = dict(rx=0.44, ry=(0.39, 0.4), rz=(0.4, 0.41), ex=0.92, ey=0.94, ez=(0.9, 0.94), res=8,
            taper={"z": ("x", -0.07)})
FACE_TILT = math.radians(12)
# Brows: short brown arches over the eyes, the inner end a little higher.
BROW = tuple((0.2 + 0.05 * t, 0.23 - 0.014 * t * t - 0.004 * t) for t in (-1.0, -0.5, 0.0, 0.5, 1.0))
# Cap: a hood over the crown, cast from the head centre. It is aimed back,
# so it comes down the back of the head and the sides to the temples while
# its front edge stays high on the forehead.
CAP = dict(aim=(0.0, -0.44, 0.9), radius=1.1, squash=(1.0, 1.12))
# Ruff: a ring of lumps round the neck, about the nose axis.
RUFF = dict(along=0.35, radius=0.29, lump=0.17, count=9)
# Wings, R side, from the wing root: the tip, the widest chord and the face's normal.
FORE_WING = dict(tip=(0.64, -0.16, 0.3), width=0.46, normal=(-0.4, 0.1, 1.0))
HIND_WING = dict(root=(0.0, -0.05, -0.03), tip=(0.42, -0.3, 0.17), width=0.33, normal=(-0.35, 0.05, 1.0))
WING_THICKNESS = 0.055
# Legs: (along the axis, how far out, how far down) of each pair, from its
# root on the belly. The last pair hangs lowest: the bee perches on it.
LEGS = ((0.08, 0.25, 0.07), (-0.12, 0.27, 0.08), (-0.32, 0.22, 0.12))
LEG = dict(belly=0.35, radius=0.05, foot=0.064)


def wings(fig, material):
    """Fore and hind wing of each side, one node per side under its pivot."""
    kit = fig.kit
    root = fig.pivot("WingPivot_R").translation
    right = fig.part("Wing_R", "WingPivot_R")
    kit.wing_panel(right, material, root, root + Vector(FORE_WING["tip"]), FORE_WING["normal"], FORE_WING["width"],
                   WING_THICKNESS, root_width=0.42, widest=0.58, sweep=0.08, segments=18)
    hind = root + Vector(HIND_WING["root"])
    kit.wing_panel(right, material, hind, hind + Vector(HIND_WING["tip"]), HIND_WING["normal"], HIND_WING["width"],
                   WING_THICKNESS, root_width=0.5, widest=0.58, sweep=0.06, segments=16)
    fig.part("Wing_L", "WingPivot_L").extend(B.mirrored(kit, right))


def tail_cap(kit, part, material, surface, origin, axis, edge, up, lift=0.016, tuck=0.014, shoulder=0.022,
             segments=28, rows=3):
    """The last stripe: a cap over the whole tail end of the body.

    Like `kit.band_decal` from `edge` (a distance along `axis` from `origin`,
    negative) down, but closed over the pole, so the bottom of the bee is
    one brown form the stinger stands in. Its upper edge rolls down a
    shoulder and ends `tuck` under the surface, parallel to the stripes.
    """
    ax = axis.normalized()
    e1 = (up - ax * up.dot(ax)).normalized()
    e2 = ax.cross(e1).normalized()
    pole, pole_normal = surface.hit(origin, -ax)
    reach = (pole - origin).length
    offsets = [(edge + shoulder, -tuck), (edge + shoulder * 0.5, lift * 0.45)]
    offsets += [(edge - (reach + edge - 0.012) * math.sin(math.pi / 2 * k / rows), lift) for k in range(rows + 1)]
    verts, rings = [], []
    for along, amount in offsets:
        ids = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            start = origin + ax * along
            d = e1 * math.cos(a) + e2 * math.sin(a)
            hit, normal = surface.hit(start, d)
            if hit is None:
                hit, normal = surface.nearest(start + d)
            ids.append(len(verts))
            verts.append(hit + normal * amount)
        rings.append(ids)
    faces = []
    for upper, lower in zip(rings, rings[1:]):
        faces.extend([upper[j], upper[(j + 1) % segments], lower[(j + 1) % segments], lower[j]]
                     for j in range(segments))
    tip = len(verts)
    verts.append(pole + pole_normal * lift)
    faces.extend([rings[-1][j], rings[-1][(j + 1) % segments], tip] for j in range(segments))
    a, b, c = (verts[i] for i in faces[0][:3])
    centre = (a + b + c) / 3
    if (b - a).cross(c - a).dot(centre - (origin + ax * (centre - origin).dot(ax))) < 0:
        faces = [list(reversed(f)) for f in faces]
    return part.add(verts, faces, material)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS, kind=KIND, pivots=PIVOTS)
    m = fig.m
    frame = B.axis_frame(HOVER, PITCH)
    axis = frame.to_3x3() @ Vector((0.0, 1.0, 0.0))
    back = frame.to_3x3() @ Vector((0.0, 0.0, 1.0))

    # body: one round form with two broad stripes cast all the way round
    # it and a third that caps the tail
    kit.blob(fig.part("Body", "BodyPivot"), m["Yellow"], None, frame=frame, **BODY)
    body = kit.Surface(fig.part("Body"))
    for k, (along, half) in enumerate(STRIPES, start=1):
        kit.band_decal(fig.part(f"Stripe_{k}", "BodyPivot"), m["Brown"], body, HOVER + axis * along, axis, half,
                       lift=0.016, tuck=0.014, shoulder=0.022, segments=28, rows=2, up=back)
    tail_cap(kit, fig.part(f"Stripe_{len(STRIPES) + 1}", "BodyPivot"), m["Brown"], body, HOVER, axis, TAIL_CAP, back)
    kit.beak(fig.part("Stinger", "BodyPivot"), m["Brown"], HOVER - axis * 0.4, HOVER + Vector((0.0, -0.4, -0.56)),
             0.1, 0.036, squash=1.0, segments=8, samples=3)

    # ruff: a ring of soft lumps round the neck, fuller on the chest
    ruff = fig.part("Ruff", "BodyPivot")
    centre = HOVER + axis * RUFF["along"]
    for k in range(RUFF["count"]):
        a = 2 * math.pi * (k + 0.5) / RUFF["count"]
        chest = math.cos(a)  # 1 on the chest, -1 at the nape
        r = RUFF["lump"] * (1.0 + 0.14 * chest)
        at = centre + (Vector((1.0, 0.0, 0.0)) * math.sin(a) - back * chest) * RUFF["radius"] - axis * (0.05 * chest)
        kit.blob(ruff, m["Ruff"], at, r, r, r * 0.92, res=3, ex=0.9, ey=0.9, ez=0.9)

    # six short legs that dangle under the belly
    legs = fig.part("Legs", "BodyPivot")
    for sx in (-1.0, 1.0):
        for along, out, drop in LEGS:
            top = HOVER + axis * along - back * LEG["belly"] + Vector((sx * out, 0.0, 0.0))
            foot = top + Vector((sx * 0.07, 0.07, -drop))
            B.stub_leg(kit, legs, m["Brown"], top, LEG["radius"], foot, LEG["foot"])

    wings(fig, m["Wing"])

    # head: yellow, with the portrait's brown cap over the crown and down
    # the back, and its point down the forehead
    kit.blob(fig.part("Head", "HeadPivot"), m["Yellow"], HEAD_C, **HEAD)
    head = kit.Surface(fig.part("Head"))
    reach = HEAD["ry"][1] * 0.94
    B.face(fig, head, HEAD_C, reach, m["Ink"], m["Glint"], m["Rosy"], tilt=FACE_TILT, eye=(0.2, 0.045),
           eye_size=(0.23, 0.155), glint_size=0.062, nose=0.036, smile=(0.08, -0.178, 0.04), smile_radius=0.029,
           brow=m["Brown"], brow_points=BROW)
    kit.decal(fig.part("Cap", "HeadPivot"), m["Brown"], head, HEAD_C, CAP["aim"], CAP["radius"],
              squash=CAP["squash"], rings=4, segments=28, inner_segments=14, lift=0.018, tuck=0.014, shoulder=0.03)
    fig.panel("CapPeak", m["Brown"], head, HEAD_C + Vector((0.0, 0.33, 0.38)), HEAD_C, 0.115, 0.12, height=0.02,
              segments=12, outline=F.polygon(3, math.pi, 0.4), pivot="HeadPivot")
    B.antennae(fig, m["Brown"], m["Yellow"], HEAD_C,
               ((0.13, 0.08, 0.26), (0.17, 0.1, 0.42), (0.23, 0.13, 0.52), (0.31, 0.17, 0.57)), ball=0.088)

    fig.finish(party_style)


def poses():
    return F.flyer_poses(PREFIX, WINGS)


def check(kit):
    joints = [("Head", "Body"), ("Ruff", "Body"), ("Stinger", "Body"), ("Legs", "Body"), ("Antenna_L", "Head"),
              ("Antenna_R", "Head"), ("Antenna_L", "AntennaTip_L"), ("Antenna_R", "AntennaTip_R")]
    F.kind_check(kit, PREFIX, KIND, "Body", ["Wing_L", "Wing_R"], ["Legs", "Stinger"], joints, head="Head",
                 wings=WINGS)
    # the wing roots are buried in the back and pass under the ruff's lumps
    B.clearance_report(kit, PREFIX, poses(), [("Wing_R", "Body", "WingPivot_R", 0.22), ("Wing_R", "Head", None, 0.0),
                                              ("Wing_R", "Ruff", "WingPivot_R", 0.3)], label="wing clearance")
