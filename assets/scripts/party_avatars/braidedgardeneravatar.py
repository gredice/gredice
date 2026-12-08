"""Braided gardener (`braided-gardener`): the gardener with two thick plaits.

`packages/ui/src/Avatar/assets/braided-gardener.webp` as a toy figure: a
full head of dark chocolate hair parted in the middle, a broad terracotta
headband with a zigzag of pale triangles over the top of it, a wavy lock
down each cheek and two thick plaits that fall in front of the shoulders to
the chest, their strands breaking like a herringbone. Warm brown skin, the
cream shirt with its open collar, green bib overalls with gold buckles and
brown wellingtons. No hat: the hair and the headband are the silhouette.

The plaits rest on the chest, so all but their roots hang from the body
(`party_avatars/hair_parts.py`): a nod leaves them where they lie.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import figure as F
from party_avatars import hair_parts as H

PREFIX = "BraidedGardenerAvatar_"
PORTRAIT = "braided-gardener"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

# On-screen colour of a sunlit face and roughness, per material role
# (GAME_ART.md, "Avatar"): the gardener portraits' palette, with this
# portrait's brown skin, terracotta headband and dark hair. The hair is
# darker than the palette's other main surfaces on purpose: it is the
# portrait's darkest shape, and a lighter brown merges with the skin. It is
# also less glossy, so the bare crown has no bright highlight.
COLOURS = {
    "Shirt": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Skin": ("#c98656", 0.55),
    "Rosy": ("#e56f4a", 0.6),
    "Hair": ("#74473a", 0.68),
    "Headband": ("#dc6838", 0.6),
    "HeadbandPattern": ("#fbc890", 0.6),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

# One plait's centre line on +X, from under the ear forward over the shoulder
# and down the chest, inside the swing of the arm: (x, y, z).
PLAIT = ((0.435, -0.03, 1.525), (0.44, 0.045, 1.435), (0.4, 0.125, 1.345), (0.345, 0.18, 1.255),
         (0.3, 0.212, 1.165), (0.268, 0.228, 1.078), (0.256, 0.236, 1.0))
PLAIT_LINKS = 7  # the strands' turns below the root lump
PLAIT_R = (0.098, 0.082)  # a turn's radius, first and last
PLAIT_WEAVE = 0.036  # how far a turn sits to its side of the centre line
PLAIT_LEAN = math.radians(28.0)  # and how far it leans in toward the next one
PLAIT_LONG = 1.4  # a turn's length along the plait over its width
FRINGE_SWEEP = 0.65  # how steeply the fringe falls from the parting to the temple


def plait(fig, side, sx, hair):
    """One plait: a round lump under the ear on the head, then the turns of
    its strands down the body, each a long lump set to one side of the
    centre line and leaning in toward the next, so they break like a
    herringbone, and a flat flared tuft where it ends."""
    kit = fig.kit
    root = Vector((sx * PLAIT[0][0], PLAIT[0][1], PLAIT[0][2]))
    H.lumps(kit, fig.part(f"PlaitRoot_{side}", "HeadPivot"), hair, [(root.x, root.y, root.z, 0.1)])

    curve, _ = kit.catmull_rom([Vector((sx * x, y, z)) for x, y, z in PLAIT], samples=6)
    lengths = [0.0]
    for p, q in zip(curve, curve[1:]):
        lengths.append(lengths[-1] + (q - p).length)

    def along(s):
        """The centre line's point and direction `s` along it."""
        k = max(i for i, at in enumerate(lengths[:-1]) if at <= s)
        step = curve[k + 1] - curve[k]
        return curve[k] + step * ((s - lengths[k]) / step.length), step.normalized()

    part = fig.part(f"Plait_{side}", "BodyPivot")
    first, last = 0.085, lengths[-1] - 0.075
    for i in range(PLAIT_LINKS):
        t = i / (PLAIT_LINKS - 1)
        point, down = along(first + (last - first) * t)
        across = Vector((1.0, 0.0, 0.0)) - down * down.x
        across.normalize()
        inward = down.cross(across).normalized()
        turn = 1.0 if i % 2 else -1.0  # which side of the centre line, in +X
        r = PLAIT_R[0] + (PLAIT_R[1] - PLAIT_R[0]) * t
        o = point + across * (turn * PLAIT_WEAVE)
        frame = Matrix(((across.x, inward.x, down.x, o.x), (across.y, inward.y, down.y, o.y),
                        (across.z, inward.z, down.z, o.z), (0.0, 0.0, 0.0, 1.0)))
        # the lower end leans in to the centre line
        kit.blob(part, hair, None, r * 0.86, r * 0.88, r * 0.86 * PLAIT_LONG, res=2, ex=0.85, ey=0.85, ez=0.9,
                 frame=frame @ Matrix.Rotation(-turn * PLAIT_LEAN, 4, "Y"))
    tip, down = along(lengths[-1])
    kit.blob(fig.part(f"PlaitTip_{side}", "BodyPivot"), hair, tip + down * 0.035, 0.085, 0.06, (0.07, 0.065),
             res=2, ex=0.8, ey=0.8, ez=(0.6, 0.9), taper={"z": ("x", -0.5)})


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    F.overalls(fig, m["Shirt"], m["Overalls"], m["Pocket"], m["Brass"], m["Collar"])
    F.limbs(fig, m["Shirt"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])
    head = F.head(fig, m["Skin"])
    H.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"])

    # hair: a full cap, smooth over the crown and the back, more of it down
    # the nape, a thin fringe parted in the middle and swept to each temple,
    # and a flat wavy lock down the cheek in front of each ear
    c = F.HEAD_C
    hair = H.cap(fig, m["Hair"], rx=0.505, ry=(0.47, 0.4), rz=(0.38, 0.42))
    H.lobe(kit, fig.part("HairBack", "HeadPivot"), m["Hair"], c + Vector((0.0, -0.29, -0.08)), 0.39, 0.2, 0.27)
    for side, sx in F.SIDES:
        # laid on the forehead, so its inner end runs up and back under the band
        at, normal = head.project(c, c + Vector((sx * 0.235, 0.25, 0.325)))
        kit.blob(fig.part(f"Fringe_{side}", "HeadPivot"), m["Hair"], None, 0.21, 0.095, 0.065, res=3,
                 frame=H.surface_frame(at, normal, (sx * math.cos(FRINGE_SWEEP), 0.0, -math.sin(FRINGE_SWEEP)),
                                       lift=0.005))
        lock = fig.part(f"HairLock_{side}", "HeadPivot")
        H.lobe(kit, lock, m["Hair"], c + Vector((sx * 0.425, 0.115, 0.1)), 0.06, 0.1, 0.15, pitch=-0.3, res=2,
               ex=0.9, ey=0.85, ez=0.9)
        H.lobe(kit, lock, m["Hair"], c + Vector((sx * 0.42, 0.075, -0.1)), 0.058, 0.09, 0.13, pitch=0.35, res=2,
               ex=0.9, ey=0.85, ez=0.9)
        plait(fig, side, sx, m["Hair"])

    # the headband: from behind one ear, forward over the top, to the other,
    # with the portrait's zigzag as a row of pale triangles, point up and
    # point down in turn
    surface = kit.Surface(hair)
    core = c + Vector((0.0, -0.1, 0.05))
    fig.strip("Headband", m["Headband"], surface, H.over_head(surface, core, range(-100, 101, 25), lean=0.42), 0.2,
              0.06, segments=6, sink=0.25, pivot="HeadPivot")
    band = kit.Surface(fig.part("Headband"))
    for i, point in enumerate(H.over_head(surface, core, range(-63, 64, 21), lean=0.42)):
        out = (point - core).normalized()
        hit, normal = band.hit(point + out * 0.3, -out)
        kit.blob(fig.part("HeadbandPattern", "HeadPivot"), m["HeadbandPattern"], None, 0.066, 0.082, 0.036,
                 res=1, ex=0.7, ey=0.7, ez=0.7, taper={"x": ("y", -0.8)},
                 frame=H.surface_frame(hit, normal, (0.0, 1.0, 0.0), lift=-0.01, spin=math.pi * (i % 2)))

    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
