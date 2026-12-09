"""Vrtni kuhar (`garden-chef`): the garden chef of the portraits.

`packages/ui/src/Avatar/assets/garden-chef.webp` as a toy figure. The toque
is the silhouette: a tall cream chef's hat, a tall straight band with a
pleated puff on top that leans to one side, and a sprig of three green herb
leaves on the seam of band and puff. Under it short dark hair (curls on the
forehead, a sideburn above each ear, a cap at the back), thick dark brows
and a compact dark moustache whose ends curl up, on warm brown skin. He wears the chef's white
jacket with two dark buttons down its front and an open collar, under the
gardeners' green bib overalls with gold buckles, and brown wellingtons.

The head is a little smaller and lower than the gardener's, so the toque
fits under the height limit. Toque, sprig, hair and moustache hang from the
head and turn with it.
"""

import math

from mathutils import Vector

from party_avatars import costume_parts as C
from party_avatars import figure as F

PREFIX = "GardenChefAvatar_"
PORTRAIT = "garden-chef"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Jacket": ("#f2e4c6", 0.8),
    "Collar": ("#fbf0d8", 0.8),
    "Buttons": ("#7f4426", 0.55),
    "Overalls": ("#379a50", 0.8),
    "Pocket": ("#55b76c", 0.8),
    "Brass": ("#eeb432", 0.35),
    "Skin": ("#c98656", 0.55),
    "Rosy": ("#ec7650", 0.6),
    "Hair": ("#6b3c28", 0.55),
    "Toque": ("#f3e3c2", 0.75),
    "ToqueBand": ("#e6d4ae", 0.75),
    "Herb": ("#3fa648", 0.6),
    "HerbLight": ("#62c04c", 0.6),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

HEAD_C = Vector((0.0, 0.0, 1.62))
HEAD = C.small_head(0.95)
TOQUE_O = Vector((0.0, -0.03, 1.92))
TOQUE_TILT, TOQUE_ROLL = 0.2, 0.07
BAND_R = 0.388
# the puff is only a little wider than the band and sits high on it, so the game camera, which
# looks down, still sees the straight band under it
PUFF = dict(centre=(0.03, -0.035, 0.24), rx=0.43, ry=0.425, rz=(0.11, 0.262), lobes=6, depth=0.1)
SPRIG = 70  # the angle of the herb sprig round the toque (90 = front, 0 = the +X side)


def toque(fig, puff_mat, band_mat, herb, herb_light):
    """The chef's hat: a straight band, a pleated puff wider than it, and
    the herb sprig on the +X side of the puff's front."""
    kit = fig.kit
    frame = C.tilted(TOQUE_O, TOQUE_TILT, TOQUE_ROLL)
    kit.lathe(fig.part("ToqueBand", "HeadPivot"), band_mat, frame,
              [(BAND_R - 0.07, -0.1), (BAND_R - 0.008, -0.075), (BAND_R, -0.04), (BAND_R, 0.19), (BAND_R - 0.05, 0.24)],
              segments=20)

    lobes, depth = PUFF["lobes"], PUFF["depth"]

    def pleat(local, direction):
        """Soft lobes round the puff, deepest at its widest and fading out
        toward the crown and the underside."""
        angle = math.atan2(direction.y, direction.x)
        f = 1.0 + depth * math.cos(lobes * angle + 0.5) * (1.0 - direction.z * direction.z)
        return Vector((local.x * f, local.y * f, local.z + 0.02 * (f - 1.0) / depth))

    puff = frame @ C.Matrix.Translation(Vector(PUFF["centre"]))
    kit.blob(fig.part("Toque", "HeadPivot"), puff_mat, None, PUFF["rx"], PUFF["ry"], PUFF["rz"], res=6, frame=puff,
             ez=(0.85, 0.95), deform=pleat)

    # the sprig: three leaves from one root on the seam of band and puff, lying up the puff's front
    surface = kit.Surface(fig.part("Toque"))
    rotation = puff.to_3x3()

    def on_puff(around, height, lift):
        """A point `lift` above the puff, `height` above its widest ring."""
        angle = math.radians(around)
        axis = puff @ Vector((0.0, 0.0, height))
        hit, normal = surface.project(axis, axis + rotation @ Vector((math.cos(angle), math.sin(angle), 0.0)))
        return hit + normal * lift, normal

    angle = math.radians(SPRIG)
    root = frame @ Vector(((BAND_R + 0.012) * math.cos(angle), (BAND_R + 0.012) * math.sin(angle), 0.105))
    for index, (turn, height, width) in enumerate(((0.0, 0.09, 0.16), (-30, 0.0, 0.13), (28, 0.01, 0.13))):
        tip, normal = on_puff(SPRIG + turn, height, 0.06)
        C.leaf(kit, fig.part("Herb" if index == 0 else "HerbLight", "HeadPivot"), herb if index == 0 else herb_light,
               root, tip, normal, width, 0.066, res=3, point=0.5, belly=0.065)
    return frame


def hair(fig, mat, c):
    """Short dark hair: a cap at the back below the toque, a short
    sideburn above each ear and three curls on the forehead under the band."""
    kit = fig.kit
    kit.blob(fig.part("Hair", "HeadPivot"), mat, c + Vector((0.0, -0.09, -0.02)), 0.465, (0.36, 0.24), (0.25, 0.3),
             res=4, ex=0.92, ey=0.92, ez=0.92)
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"HairSide_{side}", "HeadPivot"), mat, c + Vector((sx * 0.395, 0.0, 0.15)), 0.055, 0.07,
                 0.11, res=2)
    part = fig.part("Fringe", "HeadPivot")
    for x, y, z, r in ((-0.2, 0.225, 0.285, 0.1), (0.0, 0.265, 0.3, 0.105), (0.2, 0.225, 0.285, 0.1)):
        kit.blob(part, mat, c + Vector((x, y, z)), r * 1.15, r * 0.9, r * 0.7, res=2, ex=0.85, ey=0.85, ez=0.85)


def moustache(fig, mat, head, c, reach):
    """A compact moustache right under the nose: two tufts, thick in the
    middle, whose thin ends curl up and back in."""
    kit = fig.kit
    for side, sx in F.SIDES:
        path = ((0.005, -0.1, 0.05), (0.06, -0.115, 0.05), (0.11, -0.105, 0.04), (0.14, -0.08, 0.03),
                (0.125, -0.058, 0.024))
        points = []
        for x, z, radius in path:
            hit, normal = head.project(c, F.on_face(sx * x, c.z + z, c, reach))
            points.append(hit + normal * (radius * 0.45))
        curve, radii = C.spline(kit, points, [r for _, _, r in path], samples=2)
        kit.tube(fig.part(f"Moustache_{side}", "HeadPivot"), mat, curve, radii, segments=8, cap_rings=2)


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C
    reach = HEAD["ry"][1] * 0.94

    # the jacket under the bib overalls: the bib sits low, so the jacket's buttons show above it
    body = C.overalls(fig, m["Jacket"], m["Overalls"], m["Pocket"], m["Brass"], bib_z=0.965, bib_half=(0.155, 0.175),
                      pocket_z=0.92, buckle_at=(0.118, 1.07))
    # two buttons one under the other on the jacket's front, between the straps and above the bib
    for index, z in enumerate((1.24, 1.158)):
        C.button(fig, f"Button_{index + 1}", m["Buttons"], body["torso"], body["core"], Vector((0.0, 0.3, z)), 0.041)
    for side, sx in F.SIDES:
        fig.panel("Collar", m["Collar"], body["chest"], Vector((sx * 0.105, 0.21, 1.3)), body["core"], 0.06, 0.07,
                  height=0.024, segments=12, outline=F.polygon(3, math.pi + sx * 0.5, 0.45), drape=True)
    F.limbs(fig, m["Jacket"], m["Skin"], m["Overalls"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"], centre=c, shape=HEAD)
    C.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], brow=m["Hair"], centre=c, reach=reach,
           eye_x=0.19, eye_z=0.03, eye_size=(0.2, 0.133), glint_size=0.055, blush=(0.32, -0.1),
           blush_size=(0.095, 0.135), nose=0.05, nose_z=-0.05, ear_size=0.1, ear_at=(0.425, 0.0, -0.05),
           smile_width=0.04, smile_z=-0.235, smile_dip=0.022,
           brow_points=((0.14, 0.178), (0.2, 0.184), (0.258, 0.158)), brow_width=0.05)
    moustache(fig, m["Hair"], head, c, reach)
    hair(fig, m["Hair"], c)
    toque(fig, m["Toque"], m["ToqueBand"], m["Herb"], m["HerbLight"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "Trousers", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
