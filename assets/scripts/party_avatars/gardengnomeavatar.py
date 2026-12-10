"""Vrtni patuljak (`garden-gnome`): the garden gnome of the portraits.

`packages/ui/src/Avatar/assets/garden-gnome.webp` as a toy figure. The hat
and the beard are the silhouette: a tall, slender pointed red hat pulled
down to the brows, its tip flopping back and to one side, and a big cream
beard that hides the mouth and the chest, with a lighter moustache of two
tufts under a big round rosy nose. Bushy brows sit right under the hat, big
ears stand out either side of it, a little hair shows below it at the back.
He wears the portrait's green tunic with a wide collar, a dark belt with a
big square gold buckle, blue trousers (the portrait ends above them, and
tan ones read as bare legs) and the gardeners' brown wellingtons.

The head is a little smaller and lower than the gardener's (a gnome has no
neck, and the hat needs the height); the mouth is under the beard, so there
is no smile. Beard and moustache hang from the head and turn with it.
"""

from mathutils import Vector

from party_avatars import costume_parts as C
from party_avatars import figure as F

PREFIX = "GardenGnomeAvatar_"
PORTRAIT = "garden-gnome"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
FROM_SCRATCH = True

COLOURS = {
    "Tunic": ("#4aa843", 0.8),
    "Collar": ("#6cc455", 0.8),
    "Trousers": ("#5a86c8", 0.8),
    "Belt": ("#8f5530", 0.55),
    "Brass": ("#eeb432", 0.35),
    "Hat": ("#ea3f2e", 0.6),
    "Beard": ("#ecd6b0", 0.8),
    "Whiskers": ("#fbf0d8", 0.8),
    "Skin": ("#f9be82", 0.55),
    "Rosy": ("#f48a5c", 0.6),
    "Boots": ("#a8603a", 0.55),
    "BootSoles": ("#8f5530", 0.55),
    "Ink": ("#5c4590", 0.35),
    "Glint": ("#fff4dc", 0.35),
}

HEAD_C = Vector((0.0, 0.0, 1.6))
HEAD = C.small_head(0.95)
# a pot belly under the tunic
TORSO = dict(F.TORSO, ry=(0.19, 0.22))
SKIRT = dict(F.WAIST, rx=0.3, ry=(0.22, 0.255))


def hat(fig, mat):
    """The pointed hat: a cone swept from inside the head, out to a rim at
    the brows, up, and over into a tip that flops back toward +X."""
    kit = fig.kit
    path = [((0.0, 0.0, 1.695), 0.35), ((0.0, -0.02, 1.8), 0.41), ((0.0, -0.031, 1.86), 0.4),
            ((0.0, -0.056, 2.0), 0.31), ((0.012, -0.085, 2.16), 0.21), ((0.06, -0.12, 2.28), 0.128),
            ((0.145, -0.158, 2.348), 0.082), ((0.24, -0.192, 2.355), 0.056), ((0.31, -0.215, 2.318), 0.044)]
    points, radii = C.spline(kit, [p for p, _ in path], [r for _, r in path], samples=2)
    kit.tube(fig.part("Hat", "HeadPivot"), mat, points, radii, segments=16, cap_rings=2, cap_start=False,
             up=(0.0, 1.0, 0.0))


def beard(fig, beard_mat, whiskers, head, c):
    """The beard (one big bib of a blob with a tuft up to each ear), the
    moustache and the brows."""
    kit = fig.kit
    part = fig.part("Beard", "HeadPivot")
    kit.blob(part, beard_mat, c + Vector((0.0, 0.2, -0.31)), 0.42, (0.2, 0.265), (0.22, 0.2), res=5, ex=0.92,
             ey=0.92, ez=(0.85, 0.9), taper={"z": ("x", 0.34)})
    # its long end, narrowing down the chest to just above the buckle
    kit.blob(part, beard_mat, c + Vector((0.0, 0.26, -0.44)), 0.2, 0.16, (0.165, 0.17), res=3, taper={"z": ("x", 0.42)})
    for side, sx in F.SIDES:
        kit.blob(fig.part(f"BeardSide_{side}", "HeadPivot"), beard_mat, c + Vector((sx * 0.35, 0.13, -0.19)), 0.125,
                 0.17, 0.16, res=3)
        # the moustache: a tuft from under the nose out and down over the beard
        frame = (C.Matrix.Translation(Vector((sx * 0.135, 0.425, c.z - 0.175)))
                 @ C.Matrix.Rotation(-sx * 0.42, 4, "Z") @ C.Matrix.Rotation(sx * 0.32, 4, "Y"))
        kit.blob(fig.part(f"Moustache_{side}", "HeadPivot"), whiskers, None, 0.17, 0.085, 0.082, res=3, frame=frame,
                 ex=0.9, taper={"x": ("z", -sx * 0.3)})
        # a bushy brow, its inner end the higher one
        hit, normal = head.project(c, F.on_face(sx * 0.2, c.z + 0.215, c))
        kit.blob(fig.part(f"Brow_{side}", "HeadPivot"), whiskers, None, 0.11, 0.055, 0.044, res=2,
                 frame=C.surface_frame(hit, normal, (sx * 0.85, 0.0, -0.5), lift=0.012))


def buckle(fig, brass, dark, belt, core, half, inset):
    """The belt's big square buckle, centred on the belt, and the dark
    square in its middle: `Figure.buckle` with square sides, so the frame
    reads from the game camera."""
    kit = fig.kit
    hit, normal = belt.project(core, core + Vector((0.0, 0.3, 0.0)))
    depth = half * 0.36
    kit.blob(fig.part("Buckle", "BodyPivot"), brass, None, half, half * 0.96, depth, res=2, ex=0.42, ey=0.42, ez=0.85,
             frame=kit.frame_from(hit + normal * (depth * 0.3), normal, (1.0, 0.0, 0.0)))
    kit.blob(fig.part("BuckleInset", "BodyPivot"), dark, None, inset, inset * 0.96, 0.03, res=2, ex=0.45, ey=0.45,
             ez=0.85, frame=kit.frame_from(hit + normal * (depth * 1.3 - 0.016), normal, (1.0, 0.0, 0.0)))


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, create=True, colours=COLOURS)
    m = fig.m
    c = HEAD_C

    # the tunic: a pot-bellied top over its skirt, a belt between, a wide collar
    kit.blob(fig.part("Torso", "BodyPivot"), m["Tunic"], F.TORSO_C, **TORSO)
    kit.blob(fig.part("TunicSkirt", "BodyPivot"), m["Tunic"], F.WAIST_C, **SKIRT)
    C.belt(fig, "Belt", m["Belt"], 0.9, 0.255, 0.218, 0.05)
    belt = kit.Surface(fig.part("Belt"))
    core = Vector((0.0, 0.0, 0.9))
    buckle(fig, m["Brass"], m["Belt"], belt, core, 0.115, 0.052)
    # the collar lies low and flat on the shoulders and dips at the front (under the beard), so the
    # head can look down over it
    kit.lathe(fig.part("Collar", "BodyPivot"), m["Collar"], C.tilted((0.0, -0.045, 1.2), -0.16),
              [(0.2, -0.06), (0.36, -0.045), (0.395, -0.005), (0.37, 0.022), (0.2, 0.03)], 20, scale_xy=(1.0, 0.64))

    F.limbs(fig, m["Tunic"], m["Skin"], m["Trousers"], m["Boots"], m["BootSoles"])

    head = F.head(fig, m["Skin"], centre=c, shape=HEAD)
    C.face(fig, head, m["Ink"], m["Glint"], m["Rosy"], skin=m["Skin"], centre=c, reach=HEAD["ry"][1] * 0.94,
           eye_x=0.19, eye_z=0.02, eye_size=(0.19, 0.13), glint_size=0.054, blush=(0.31, -0.05),
           blush_size=(0.09, 0.13), nose=0.112, nose_z=-0.075, ear_size=0.15, ear_at=(0.43, 0.0, -0.03),
           smile=False)

    beard(fig, m["Beard"], m["Whiskers"], head, c)
    # white hair below the hat at the back
    kit.blob(fig.part("Hair", "HeadPivot"), m["Beard"], c + Vector((0.0, -0.17, -0.12)), 0.375, (0.3, 0.2),
             (0.25, 0.2), res=4, ex=0.92, ey=0.92, ez=0.92)
    hat(fig, m["Hat"])
    fig.finish(party_style)


def check(kit):
    F.check(kit, PREFIX, "TunicSkirt", ["Thigh_L", "Thigh_R"], ["BootSole_L", "BootSole_R"], F.standard_joints())
