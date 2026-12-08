"""Farmer avatar: the gardener of the profile portraits as a toy figure.

The default figure players walk round their garden (and the one for the
`farmer-male` profile avatar). It is built to look like
`packages/ui/src/Avatar/assets/farmer-male.webp` come to life: a big head, a
wide sun hat with a broad green band worn far back, so its brim frames the
head like a halo, fluffy chestnut hair with a big fringe, an open shirt
collar, round bib overalls with square gold buckles, long cream sleeves and
tall brown wellingtons. About 2.5 heads tall. It was the owner's pick from
three options on 2026-12-07 (GAME_ART.md, "Avatar"). Its proportions and
builders are the shared ones in `party_avatars/figure.py`.

Unlike the avatars made later, it rebuilds the nodes of its existing file:
the rig is the old figure's, so some nodes and materials carry a part their
name does not describe. `Mouth_L` and `Mouth_R` hold the blush and `Mouth_C`
the smile; `Neckerchief` holds the collar. `ShirtRed` is the cream shirt,
`ShirtPlaid` the collar, `OverallsNavy` the green overalls, `OverallsLight`
the pocket, `SkinShadow` the rosy pink of blush and nose, `Eyes` the ink of
eyes and smile. A node the design does not need is a hidden nub at its
pivot, and the nubs carry the two materials no part uses (`Sunflower`,
`SunflowerCenter`), so every material name stays in the file.
"""

from mathutils import Vector

from party_avatars import figure as F

PREFIX = "FarmerAvatar_"
PORTRAIT = "farmer-male"  # packages/ui/src/Avatar/assets/<PORTRAIT>.webp
SCALE = F.SCALE
BUDGET = F.BUDGET
# The model the redesign replaced (the in-place restyle of #5874) at rest, at
# its runtime scale: width x, length y, height z in game units.
REFERENCE = (0.647, 0.533, 1.542)
GLINT_NODES = (PREFIX + "EyeGlint_L", PREFIX + "EyeGlint_R")


def material(name):
    return "Material.FarmerAvatar." + name


M = {
    "shirt": material("ShirtRed"),
    "collar": material("ShirtPlaid"),
    "overalls": material("OverallsNavy"),
    "pocket": material("OverallsLight"),
    "skin": material("Skin"),
    "rosy": material("SkinShadow"),
    "hair": material("Hair"),
    "straw": material("Straw"),
    "brim": material("StrawLight"),
    "band": material("HatBand"),
    "boots": material("Boots"),
    "soles": material("BootSoles"),
    "brass": material("Brass"),
    "sunflower": material("Sunflower"),
    "sunflower_centre": material("SunflowerCenter"),
    "ink": material("Eyes"),
    "glint": material("EyeGlint"),
}

# The gardener portraits' colours (golden straw, forest-green cloth and hat
# band, cream shirt, gold buckles, chestnut hair, warm tan skin with peach
# blush), as the on-screen colour of a sunlit face with its roughness
# (GAME_ART.md, "Avatar"). The portraits paint their green and chestnut
# darker than the guide lets a surface be (value 0.31 to 0.46); these keep
# the hues and lift the value to about 0.6, the guide's darkest. Eyes and
# smile are the game's ink violet, as on the animals.
COLOURS = {
    M["shirt"]: ("#f2e4c6", 0.8),
    M["collar"]: ("#fbf0d8", 0.8),  # a shade lighter than the shirt
    M["overalls"]: ("#379a50", 0.8),
    M["pocket"]: ("#55b76c", 0.8),
    M["skin"]: ("#f9be82", 0.55),
    M["rosy"]: ("#f5976a", 0.6),
    M["hair"]: ("#9c5630", 0.55),
    M["straw"]: ("#f4c152", 0.55),
    M["brim"]: ("#f9d470", 0.55),
    M["band"]: ("#379a50", 0.55),
    M["boots"]: ("#a8603a", 0.55),
    M["soles"]: ("#8f5530", 0.55),
    M["brass"]: ("#eeb432", 0.35),
    # on hidden nubs only
    M["sunflower"]: ("#ffd31c", 0.45),
    M["sunflower_centre"]: ("#9a5a32", 0.55),
    M["ink"]: ("#5c4590", 0.35),
    M["glint"]: ("#fff4dc", 0.35),
}

# The legacy node names of this rig, for the shared builders.
NAMES = dict(trousers="OverallWaist", bib="OverallBib", pocket="OverallPocket", collar="Neckerchief",
             thigh="OverallLeg", shin="LowerLeg", blush="Mouth", brow="Eyebrow", smile="Mouth_C")

# Where a hidden nub of a node goes: on the pivot the node hangs from, which
# is inside a limb ball, the head or the torso in every pose.
NUB_HOME = {
    PREFIX + "BodyPivot": Vector((0.0, 0.0, 1.0)),
    PREFIX + "HeadPivot": Vector((0.0, 0.0, 1.62)),
}


def fill_unused(fig):
    """Give every node the design does not use a hidden nub.

    A material no part uses would drop out of the GLB, and material names
    are part of this rig's contract: the nubs carry those.
    """
    kit = fig.kit
    used = {name for part in fig.parts.values() if part.verts for name in part.materials}
    spare = [name for name in M.values() if name not in used]
    for name, part in fig.parts.items():
        if part.verts:
            continue
        parent = fig.parent[name]
        home = NUB_HOME.get(parent, fig.space[parent].translation)
        kit.hidden_nub(part, spare.pop() if spare else M["skin"], Vector(home), 0.03)
    if spare:
        raise RuntimeError(f"no node left to keep these materials in the file: {', '.join(spare)}")


def build(kit, party_style):
    fig = F.Figure(kit, PREFIX, M)

    # body: a shirt torso over pear-shaped dungarees, a round bib with one
    # wide pocket, straps over the shoulders, square gold buckles and the
    # open collar of the portraits
    F.overalls(fig, M["shirt"], M["overalls"], M["pocket"], M["brass"], M["collar"], names=NAMES)

    # limbs: long sleeves and mitten hands, trousers tucked into tall wellingtons
    F.limbs(fig, M["shirt"], M["skin"], M["overalls"], M["boots"], M["soles"], names=NAMES)

    # head and the portraits' face: oval eyes set wide, a round nose, short brows and big blush
    head = F.head(fig, M["skin"], names=NAMES)
    F.face(fig, head, M["ink"], M["glint"], M["rosy"], skin=M["skin"], brow=M["hair"], names=NAMES)

    # hair: a fluffy mass behind the ears and a big fringe swept to one side
    # (the cap stays low at the back: the hat's brim comes down over it there)
    c = F.HEAD_C
    kit.blob(fig.part("HairBack"), M["hair"], c + Vector((0.0, -0.1, -0.08)), 0.495, (0.38, 0.27),
             (0.31, 0.27), res=5, ex=0.92, ey=0.92, ez=0.92)
    for name, sx in F.SIDES:
        kit.blob(fig.part(f"HairSide_{name}"), M["hair"], c + Vector((sx * 0.39, 0.08, 0.16)), 0.11, 0.15,
                 0.12, res=3)
    kit.blob(fig.part("HairFringe_L"), M["hair"], c + Vector((-0.08, 0.29, 0.305)), 0.27, 0.14, 0.075, res=4)
    kit.blob(fig.part("HairFringe_R"), M["hair"], c + Vector((0.25, 0.25, 0.295)), 0.13, 0.14, 0.07, res=3)

    # the portraits' sun hat
    F.sun_hat(fig, M["straw"], M["band"], M["brim"])

    fill_unused(fig)
    fig.finish(party_style, COLOURS)


def poses():
    return F.poses(PREFIX)


def check(kit):
    """Size, triangles, thickness and the joints in every code pose."""
    F.check(kit, PREFIX, "OverallWaist", ["OverallLeg_L", "OverallLeg_R"], ["BootSole_L", "BootSole_R"],
            F.standard_joints(NAMES), reference=REFERENCE)
