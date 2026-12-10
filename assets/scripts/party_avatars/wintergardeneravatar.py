"""Zimski vrtlar (`winter-gardener`): the gardener dressed for the frost.

`packages/ui/src/Avatar/assets/winter-gardener.webp` as a toy figure. The
beanie is the silhouette: a tall knitted cap in the gardeners' green, its
rounded crown in broad ribs and a step narrower than the broad cuff turned
up round the head, which is a crisp band of fine ribs. It is worn a little
back, so the cuff clears the brows and comes down over the back of the
head. Chestnut hair comes out under the cuff (a tuft at each temple, the
fuller one at his right, and a roll at the nape) and runs in an unbroken
sideburn down each cheek, in front of the ear, into a full beard: one
rounded form over chin and jaw, with a valley under the nose for a soft
darker moustache and the small smile. A chunky cream scarf is wound round
the neck, its broad end hanging down the chest on his left.
The coat is a coat body in rust red (a flared skirt to the top of the
thighs with a deeper rolled hem), open down the front over a green jumper,
with two lapels and a flap pocket on each hip. Green mittens, the
gardeners' green trousers and brown wellingtons.

The beanie, the hair and the beard hang from the head and turn with it; the
scarf and the coat hang from the body.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import figure as F
from party_avatars import outfit_parts as O

PREFIX = "WinterGardenerAvatar_"
PORTRAIT = "winter-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"). Wool is rougher than the gardeners' cotton.
COLOURS = {
    # the knitwear: beanie, mittens and jumper, and the beanie's lighter cuff
    "Knit": ("#379a50", 0.9),
    "KnitCuff": ("#4aae62", 0.9),
    "Scarf": ("#efdcb2", 0.9),  # a warm cream: a lighter one shows white
    # the coat in rust red, its lapels, pocket flaps and hem a deeper one
    "Coat": ("#e2683a", 0.8),
    "CoatDeep": ("#c0502c", 0.8),
    "Trousers": ("#379a50", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Hair": ("#9c5630", 0.55),
    "Moustache": ("#844526", 0.55),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

BEANIE_O = F.HEAD_C + Vector((0.0, -0.045, 0.2))
BEANIE_TILT = 0.36  # tipped this far back: the cuff clears the brows and covers the back of the head
# Ribs round the cuff (fine and shallow, so its edges stay clean) and round the crown (broad and deep
# enough to show from the game camera).
CUFF_RIBS, CROWN_RIBS = 20, 10
# (radius, height, rib depth) up the beanie's axis: the cuff, closed
# underneath inside the head, and the crown from inside the cuff to the top,
# a step narrower than the cuff all round
CUFF = [(0.36, -0.03, 0.0), (0.455, -0.075, 0.006), (0.5, -0.02, 0.018), (0.508, 0.07, 0.018),
        (0.497, 0.16, 0.018), (0.44, 0.195, 0.006), (0.36, 0.185, 0.0)]
CROWN = [(0.38, 0.13, 0.0), (0.41, 0.2, 0.03), (0.4, 0.29, 0.045), (0.35, 0.38, 0.045), (0.27, 0.455, 0.04),
         (0.15, 0.5, 0.024), (0.0, 0.515, 0.0)]


def knit(part, mat, frame, profile, ribs, steps, scale_xy=(1.0, 1.0)):
    """A lathe with knitted ribs: `profile` is [(radius, z, rib depth)] and
    every rib is `steps` segments round, the last of them the groove
    between it and the next. A radius of 0 makes a pole."""
    segments = ribs * steps
    verts, faces, rings = [], [], []
    for radius, z, depth in profile:
        if radius <= 1e-9:
            rings.append([len(verts)])
            verts.append(Vector((0.0, 0.0, z)))
            continue
        ring = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            r = radius - (depth if j % steps == steps - 1 else 0.0)
            ring.append(len(verts))
            verts.append(Vector((r * math.cos(a) * scale_xy[0], r * math.sin(a) * scale_xy[1], z)))
        rings.append(ring)
    for lower, upper in zip(rings, rings[1:]):
        if len(upper) == 1:
            faces.extend([lower[j], lower[(j + 1) % segments], upper[0]] for j in range(segments))
        else:
            faces.extend([lower[j], lower[(j + 1) % segments], upper[(j + 1) % segments], upper[j]]
                         for j in range(segments))
    part.add([frame @ v for v in verts], faces, mat)


def beanie(fig, m):
    frame = O.turned(BEANIE_O, pitch=BEANIE_TILT)
    knit(fig.part("BeanieCrown", "HeadPivot"), m["Knit"], frame, CROWN, CROWN_RIBS, 2, scale_xy=(1.0, 0.95))
    knit(fig.part("BeanieCuff", "HeadPivot"), m["KnitCuff"], frame, CUFF, CUFF_RIBS, 2, scale_xy=(1.0, 0.95))


def hair(fig, mat, head):
    """Chestnut hair under the beanie: a tuft at each temple, the fuller
    one at his right; a sideburn down each cheek from it, unbroken from
    under the cuff into the beard, the ear just behind it; and the back of
    the head from the cuff to the nape. `head` is the head's surface."""
    kit, c = fig.kit, F.HEAD_C
    # (x, y, z, rx, ry, rz): a tuft at each temple only. The cuff stands out over the forehead and hides
    # it from the game camera down to the brows, so a wave across it shows as a second row of brows.
    O.lumps(kit, fig.part("HairFringe", "HeadPivot"), mat,
            [(x, y, c.z + z, rx, ry, rz) for x, y, z, rx, ry, rz in ((-0.35, 0.15, 0.225, 0.095, 0.09, 0.085),
                                                                      (0.345, 0.165, 0.22, 0.115, 0.105, 0.105))],
            res=3)
    kit.blob(fig.part("HairBack", "HeadPivot"), mat, c + Vector((0.0, -0.16, -0.07)), 0.455, (0.33, 0.1),
             (0.3, 0.26), res=4, ex=0.92, ey=0.92, ez=0.92)
    for side, sx in F.SIDES:
        points = [head.project(c, c + Vector((sx * 0.5, 0.1 + 0.02 * z, z)))[0]
                  for z in (0.22, 0.08, -0.08, -0.26)]
        # narrow at the temple, broad where it runs into the beard
        O.tapered_strip(fig, f"Sideburn_{side}", mat, head, points, (0.11, 0.13, 0.17, 0.22), 0.09, sink=0.35,
                        pivot="HeadPivot")


def beard(fig, m, head):
    """The full beard: one rounded form over chin, jaw and the lower
    cheeks, a valley in its top under the nose for the mouth, and the
    moustache: a soft tuft each side of the nose that runs into it."""
    kit, c = fig.kit, F.HEAD_C

    def valley(local, direction):
        if local.z <= 0.0:
            return local
        dip = 0.58 * math.exp(-(local.x / 0.13) ** 2)
        return Vector((local.x, local.y, local.z * (1.0 - dip)))

    kit.blob(fig.part("Beard", "HeadPivot"), m["Hair"], c + Vector((0.0, 0.1, -0.3)), 0.43, (0.3, 0.32),
             (0.155, 0.215), res=5, ex=0.9, ey=0.9, ez=(0.85, 0.9), taper={"z": ("x", 0.08)}, deform=valley)
    for side, sx in F.SIDES:
        # the moustache: a short tuft each side from under the nose, out and a little down
        hit, normal = head.project(c, F.on_face(sx * 0.085, c.z - 0.108, c))
        kit.blob(fig.part(f"Moustache_{side}", "HeadPivot"), m["Moustache"], None, 0.085, 0.05, 0.05, res=2,
                 frame=O.surface_frame(hit, normal, (sx, 0.0, -0.15), lift=0.012), ex=0.9,
                 taper={"x": ("y", -0.4)})


def scarf(fig, mat, surface):
    """The scarf: a chunky roll wound round the neck, lying on the
    shoulders and closed in the middle, so no coat shows in it when the
    head looks up, and one broad end hanging down the chest on his left."""
    kit = fig.kit
    part = fig.part("Scarf", "BodyPivot")
    frame = O.turned(Vector((0.0, 0.03, 1.27)), pitch=-0.22)
    O.ring(kit, part, mat, frame, 0.29, 0.145, segments=18, sides=8, scale_xy=(1.0, 1.0), squash=0.85)
    kit.blob(part, mat, None, 0.2, 0.2, 0.085, res=2, frame=frame @ Matrix.Translation(Vector((0.0, 0.0, 0.01))))
    points = []
    for z in (1.2, 1.1, 1.0, 0.92, 0.84, 0.78):
        hit, normal = O.on_body(surface, -0.125, z)
        points.append(hit + normal * 0.01)
    fig.strip("ScarfEnd", mat, surface, points, 0.26, 0.09, segments=8, sink=0.15)


def coat(fig, m):
    """The winter coat: the coat body, open down the front over the jumper,
    with a lapel each side of the opening and a flap pocket on each hip."""
    body = O.coat(fig, m["Coat"], hem=m["CoatDeep"], skirt=dict(hem=0.56, flare=0.33))
    surface, core = body["body"], body["core"]
    O.front_strip(fig, "Jumper", m["Knit"], surface, 0.0, 1.24, 0.66, 0.12, 0.03, steps=4)
    for side, sx in F.SIDES:
        fig.panel("Lapel", m["CoatDeep"], body["torso"], Vector((sx * 0.125, 0.2, 1.12)), core, 0.105, 0.062,
                  height=0.026, segments=12, outline=F.polygon(3, math.pi + sx * 0.35, 0.45), drape=True)
        fig.panel("PocketFlap", m["CoatDeep"], body["skirt"], Vector((sx * 0.185, 0.3, 0.76)),
                  Vector((0.0, 0.0, 0.76)), 0.04, 0.08, height=0.024, power=4.0, segments=12, rim=0.012)
    return body


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    body = coat(fig, m)
    scarf(fig, m["Scarf"], body["body"])
    F.limbs(fig, m["Coat"], m["Knit"], m["Trousers"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"])
    # the brows sit low, under the cuff; the beard covers the cheeks, so the
    # blush is smaller and beside the eyes; the smile is small and shallow,
    # with a sliver of beard between it and the moustache
    O.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], blush=(0.31, -0.085),
           blush_size=(0.075, 0.1), nose=0.05, nose_z=-0.05, ear_res=2, smile_z=-0.18, smile_dip=0.02,
           smile_width=0.046,
           brow_points=((0.15, 0.176), (0.205, 0.174), (0.255, 0.15)))
    beard(fig, m, head)
    hair(fig, m["Hair"], head)
    beanie(fig, m)
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "CoatSkirt", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
