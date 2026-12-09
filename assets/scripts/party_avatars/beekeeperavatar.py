"""Pčelarica (`beekeeper`): the beekeeper of the portraits.

`packages/ui/src/Avatar/assets/beekeeper.webp` as a toy figure. The hat and
its veil are the silhouette: a cream bucket hat with a round crown, a thin
green band and a brim that slopes down, and the veil hanging from the brim
to the shoulders like a lampshade. The veil is a dark mesh round the sides
and the back only; the front is an open window between two thick cream
rolls that run down its edges and on round the hem, so the face stays clear
for the game camera. Brown hair with a parted fringe and a plaited bun
below one ear shows in the window. She wears the portrait's cream suit with
green straps and sliders, a green zip and belt, green gloves and green
wellingtons.

Hat, veil and frame hang from the head and turn with it.
"""

import math

from mathutils import Vector

from party_avatars import costume_parts as C
from party_avatars import figure as F

PREFIX = "BeekeeperAvatar_"
PORTRAIT = "beekeeper"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Suit": ("#e8d098", 0.8),
    "Straps": ("#379a50", 0.8),
    "Gloves": ("#55b76c", 0.7),
    "Boots": ("#379a50", 0.55),
    "BootSoles": ("#2f8746", 0.55),
    "Skin": ("#f6b57a", 0.55),
    "Rosy": ("#f5976a", 0.6),
    "Hair": ("#9c5630", 0.55),
    "Hat": ("#e4cc94", 0.7),
    "HatBrim": ("#ecd7a4", 0.7),
    "HatBand": ("#379a50", 0.55),
    # The veil hangs in the shade of the brim, where the cool fill light turns a grey into indigo. This
    # dark olive is what shows there as charcoal mesh (about #48424e); only its sunlit edge stays warm.
    "Veil": ("#6b6736", 0.8),
    "VeilFrame": ("#ecd7a4", 0.7),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

HAT_O = Vector((0.0, -0.05, 2.05))
HAT_TILT = 0.26
BRIM = (0.29, 0.56)  # inner and outer radius
VEIL_TOP = 0.47  # the veil hangs from the brim at this radius
VEIL_HEM = (0.51, 0.48, Vector((0.0, -0.02, 1.35)))  # the hem: radii in x and y, and its centre
WINDOW = 1.08  # half the angle of the open front


def brim_shape(u, angle):
    """The beekeeper's brim: a bucket hat's steady slope down all round,
    less at the front, where it must rise clear of the face."""
    front = max(0.0, math.sin(angle))
    return -(0.18 - 0.09 * front * front) * u ** 1.2


def hat(fig, crown, band, brim):
    kit = fig.kit
    frame = C.tilted(HAT_O, HAT_TILT)
    kit.lathe(fig.part("HatCrown", "HeadPivot"), crown, frame,
              [(0.335, -0.3), (0.345, 0.0), (0.345, 0.14), (0.325, 0.225), (0.26, 0.29), (0.14, 0.322), (0.0, 0.33)],
              segments=18)
    fig.band("HatBand", band, frame @ Vector((0.0, 0.0, 0.055)), frame.to_3x3() @ Vector((0.0, 0.0, 1.0)), 0.343,
             0.042, bulge=0.014, segments=18)
    fig.brim("HatBrim", brim, frame, BRIM[0], BRIM[1], 0.042, brim_shape, segments=22, rings=2)
    # the green trim round the edge of the brim, where the veil hangs: one loop, its ends meeting at the back
    edge = BRIM[1] - 0.012
    loop = [frame @ Vector((edge * math.cos(a), edge * math.sin(a), brim_shape(1.0, a)))
            for a in (-math.pi / 2 + 2 * math.pi * k / 18 for k in range(19))]
    kit.tube(fig.part("HatTrim", "HeadPivot"), band, loop, [0.034] * len(loop), segments=5, cap_rings=1,
             up=frame.to_3x3() @ Vector((0.0, 0.0, 1.0)))
    return frame


def veil(fig, frame, mesh, trim):
    """The dark mesh from the brim out to the hem round the sides and the
    back, and the cream frame of the open front: on each side one thick
    roll from under the front of the brim, down the edge of the mesh, round
    the corner and along the hem to the back. The front has no hem, so the
    head can look down without a hoop going into the chest."""
    kit = fig.kit
    rx, ry, centre = VEIL_HEM
    u = (VEIL_TOP - BRIM[0]) / (BRIM[1] - BRIM[0])

    def top(a, radius=VEIL_TOP, drop=0.0):
        return frame @ Vector((radius * math.cos(a), radius * math.sin(a), brim_shape(u, a) - drop))

    def hem(a, inset=0.0):
        return centre + Vector(((rx - inset) * math.cos(a), (ry - inset) * math.sin(a), 0.0))

    stations, rows, thickness = 12, 2, 0.045
    start, sweep = math.pi / 2 + WINDOW, 2 * math.pi - 2 * WINDOW
    verts, faces, loops = [], [], []
    for j in range(stations + 1):
        a = start + sweep * j / stations
        out = Vector((math.cos(a), math.sin(a), 0.0))
        t, b = top(a), hem(a)
        outer = [t.lerp(b, k / rows) + out * (0.03 * math.sin(math.pi * k / rows)) for k in range(rows + 1)]
        loop = outer + [p - out * thickness for p in reversed(outer)]
        loops.append(list(range(len(verts), len(verts) + len(loop))))
        verts.extend(loop)
    count = 2 * (rows + 1)
    for a, b in zip(loops, loops[1:]):
        faces.extend([a[k], a[(k + 1) % count], b[(k + 1) % count], b[k]] for k in range(count))
    for k in range(rows):
        first, last = loops[0], loops[-1]
        faces.append([first[count - 1 - k], first[count - 2 - k], first[k + 1], first[k]])
        faces.append([last[k], last[k + 1], last[count - 2 - k], last[count - 1 - k]])
    C.add_closed(fig.part("Veil", "HeadPivot"), mesh, verts, faces)

    part = fig.part("VeilFrame", "HeadPivot")
    post, roll = 0.052, 0.046
    for sign in (-1.0, 1.0):
        edge = math.pi / 2 - sign * WINDOW
        back = -math.pi / 2 if sign > 0 else 3 * math.pi / 2
        high, low = top(edge, VEIL_TOP - 0.015, 0.04), hem(edge, 0.012)
        path = [(top(math.pi / 2, VEIL_TOP - 0.02, 0.05), 0.04),
                (top(math.pi / 2 - sign * WINDOW * 0.55, VEIL_TOP - 0.02, 0.05), 0.044),
                (high, post), (high.lerp(low, 0.45), post), (high.lerp(low, 0.82), post),
                (low + Vector((0.0, 0.0, 0.012)), post), (hem(edge + (back - edge) * 0.14, 0.012), roll)]
        path += [(hem(edge + (back - edge) * t, 0.012), roll) for t in (0.42, 0.72, 1.0)]
        curve, radii = C.spline(kit, [point for point, _ in path], [radius for _, radius in path], samples=2)
        kit.tube(part, trim, curve, radii, segments=7, cap_rings=2, cap_start=sign > 0)


def suit(fig, cream, green):
    """The one-piece suit: a strap over each shoulder with a wider slider
    on it, a zip down the front and a belt."""
    kit = fig.kit
    kit.blob(fig.part("Torso", "BodyPivot"), cream, F.TORSO_C, **F.TORSO)
    torso = kit.Surface(fig.part("Torso"))
    kit.blob(fig.part("Trousers", "BodyPivot"), cream, F.WAIST_C, **F.WAIST)
    core = F.TORSO_C + Vector((0.0, 0.0, 0.05))
    C.straps(fig, green, torso, path=((8, 0.18), (32, 0.18), (60, 0.18), (90, 0.175), (125, 0.14), (158, 0.1),
                                      (196, 0.06)), width=0.074)
    for name, sx in F.SIDES:
        fig.buckle(f"Slider_{name}", green, kit.Surface(fig.part(f"Strap_{name}")), core,
                   Vector((sx * 0.18, 0.2, 1.07)), 0.052)
    points = [torso.project(core, Vector((0.0, 0.3, z)))[0] for z in (1.3, 1.22, 1.12, 1.02, 0.93)]
    fig.strip("Zip", green, torso, points, 0.05, 0.034)
    C.belt(fig, "Belt", green, 0.925, 0.262, 0.215, 0.04)


def hair(fig, mat):
    """A cap behind the head, a fringe parted in the middle, side locks and
    a plaited bun below the ear on the +X side."""
    kit, c = fig.kit, F.HEAD_C
    kit.blob(fig.part("Hair", "HeadPivot"), mat, c + Vector((0.0, -0.08, -0.06)), 0.485, (0.36, 0.27), (0.31, 0.27),
             res=4, ex=0.92, ey=0.92, ez=0.92)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"HairSide_{side}", "HeadPivot"), mat, c + Vector((sx * 0.365, 0.13, 0.04)), 0.12, 0.17,
                 0.22, res=3)
        kit.blob(fig.part(f"Fringe_{side}", "HeadPivot"), mat, c + Vector((sx * 0.165, 0.285, 0.275)), 0.21, 0.14,
                 0.095, res=3, taper={"x": ("z", -sx * 0.45)})
    part = fig.part("Bun", "HeadPivot")
    for x, y, z, r in ((0.34, 0.17, 1.52, 0.085), (0.305, 0.225, 1.44, 0.09), (0.355, 0.135, 1.42, 0.075)):
        kit.blob(part, mat, Vector((x, y, z)), r, r * 0.92, r, res=2, ex=0.8, ey=0.8, ez=0.8)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m

    suit(fig, m["Suit"], m["Straps"])
    F.limbs(fig, m["Suit"], m["Gloves"], m["Suit"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"])
    # the brows a little lower and shorter than the gardener's, clear of the fringe under the brim
    C.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], brow=m["Hair"], ears=False,
           brow_points=((0.152, 0.184), (0.2, 0.186), (0.244, 0.164)))
    hair(fig, m["Hair"])
    frame = hat(fig, m["Hat"], m["HatBand"], m["HatBrim"])
    veil(fig, frame, m["Veil"], m["VeilFrame"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
