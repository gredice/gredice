"""Farmer avatar: the gardener of the profile portraits as a toy figure.

The figure players walk round their garden. It is built to look like
`packages/ui/src/Avatar/assets/farmer-male.webp` come to life: a big head, a
wide sun hat with a broad green band worn far back, so its brim frames the
head like a halo, fluffy chestnut hair with a big fringe, an open shirt
collar, round bib overalls with square gold buckles, long cream sleeves and
tall brown wellingtons. About 2.5 heads tall. It was the owner's pick from
three options on 2026-12-07 (GAME_ART.md, "Avatar").

Design space is the stored pose (`entities/avatar/GardenAvatar.tsx` poses
the rig in code: walk, jump, crouch, sit, head pitch): Blender world, +Z up,
feet on z = 0. The avatar faces +Y and its L nodes are on -X. Runtime scale
0.697, so 0.03 game units is 0.043 model units.

Pivots (model units): head (0, 0, 1.58); shoulders (+-0.31, 0, 1.16) with
the elbows 0.29 below; hips (+-0.135, 0, 0.73) with the knees 0.30 below.
Every limb segment starts with a ball centred on its pivot, so no pose opens
a joint.

The rig is the old figure's, so some nodes and materials carry a part their
name does not describe. `Mouth_L` and `Mouth_R` hold the blush and `Mouth_C`
the smile; `Neckerchief` holds the collar. `ShirtRed` is the cream shirt,
`ShirtPlaid` the collar, `OverallsNavy` the green overalls, `OverallsLight`
the pocket, `SkinShadow` the rosy pink of blush and nose, `Eyes` the ink of
eyes and smile. A node the design does not need is a hidden nub at its
pivot, and the nubs carry the two materials no part uses (`Sunflower`,
`SunflowerCenter`), so every material name stays in the file.

The face is tuned to the game camera, not a front view. The eyes sit above
the middle of the head and the mouth is small and well below the nose: a
wide smile close under it reads as a moustache from above. The brows are
short, with the inner end the higher one: level or lower, they read as a
frown under the fringe.
"""

import math

import bpy
from mathutils import Vector

PREFIX = "FarmerAvatar_"
SCALE = 0.697  # avatarModelScale in entities/avatar/GardenAvatar.tsx
# The hero figure, seen from two tiles away in the avatar views: more than an
# animal's 3,800.
BUDGET = 6000
# The model the redesign replaced (the in-place restyle of #5874) at rest, at
# its runtime scale: width x, length y, height z in game units.
REFERENCE = (0.647, 0.533, 1.542)
# Mesh nodes that hold the eye glints: their thickness floor is
# kit.GLINT_MINIMUM game units, not 0.03.
GLINT_NODES = (PREFIX + "EyeGlint_L", PREFIX + "EyeGlint_R")
SIDES = (("L", -1.0), ("R", 1.0))  # the avatar's L nodes are on -X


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

HEAD_C = Vector((0.0, 0.0, 1.71))
HEAD = dict(rx=0.465, ry=(0.41, 0.405), rz=(0.44, 0.4), ex=0.92, ey=0.94, ez=(0.9, 0.94), res=8,
            taper={"z": ("x", -0.07)})
# Face features are placed by (x, z) on the plane this far in front of the
# head centre, just under the head's front radius.
REACH = HEAD["ry"][1] * 0.94
TORSO_C = Vector((0.0, 0.0, 1.05))
TORSO = dict(rx=0.258, ry=(0.185, 0.2), rz=(0.27, 0.29), ex=0.9, ey=0.92, ez=(0.85, 0.9), res=5)
WAIST_C = Vector((0.0, 0.0, 0.74))
WAIST = dict(rx=0.29, ry=(0.215, 0.235), rz=(0.2, 0.24), ex=0.9, ey=0.92, ez=(0.72, 0.9), res=5,
             taper={"z": ("x", -0.05)})
HAT_O = Vector((0.0, -0.07, 2.0))
HAT_TILT = 0.42  # tipped this far back, so the front of the brim rises clear of the face
ARM = dict(shoulder=0.108, elbow=0.098, wrist=0.092, forearm=0.16, hand=0.11, segments=10)
LEG = dict(hip=0.146, knee=0.132, ankle=0.118, ankle_z=0.2, segments=12)
BOOT = dict(top=0.36, radius=0.14, rim=0.148, stretch=1.5, toe=0.05, sole=0.05, toe_cap=(0.1, 0.21))
# the smile is a 5-sided tube, at its narrowest 1.81 x its radius across, so
# 0.0245 keeps it 0.031 game units thick
SMILE_R, SMILE_SEGMENTS = 0.0245, 5

# Where a hidden nub of a node goes: on the pivot the node hangs from, which
# is inside a limb ball, the head or the torso in every pose.
NUB_HOME = {
    PREFIX + "BodyPivot": Vector((0.0, 0.0, 1.0)),
    PREFIX + "HeadPivot": Vector((0.0, 0.0, 1.62)),
}


def superellipse(power):
    """Outline factor for `kit.pad`: a rounded rectangle (power 3 to 6)."""
    def outline(angle):
        c, s = abs(math.cos(angle)), abs(math.sin(angle))
        return (c ** power + s ** power) ** (-1.0 / power)
    return outline


def polygon(sides, point=math.pi, roundness=0.35):
    """Outline factor for `kit.pad`: a regular polygon with one corner at
    angle `point` (0 = up, pi = down), its corners rounded off."""
    step = 2 * math.pi / sides

    def outline(angle):
        local = (angle - point + step / 2) % step - step / 2
        sharp = math.cos(step / 2) / math.cos(local)
        return sharp * (1.0 - roundness) + roundness * 0.82
    return outline


def brim_shape(u, angle):
    """A sun hat's brim: it slopes down all round, a little less at the
    front, with a soft wave."""
    front = max(0.0, math.sin(angle))
    return -(0.15 - 0.07 * front * front) * u ** 1.3 + 0.022 * math.sin(3 * angle + 0.6) * u


class Figure:
    """The open rig, one `kit.Part` per mesh node, and the builders that
    only a two-legged figure needs."""

    def __init__(self, kit):
        self.kit = kit
        objects = [o for o in bpy.data.objects if o.name.startswith(PREFIX)]
        self.space = kit.design_space(objects)
        self.parts = {o.name: kit.Part(o.name) for o in objects if o.type == "MESH"}
        self.parent = {o.name: o.parent.name for o in objects if o.parent}

    def part(self, name):
        return self.parts[PREFIX + name]

    def pivot(self, name):
        return self.space[PREFIX + name]

    # ---------------------------------------------------------------- limbs
    def arm(self, side, sleeve, hand):
        """A two-part arm in a long sleeve with a mitten hand.

        The upper arm is the tangent hull of a ball on the shoulder pivot and
        a ball on the elbow pivot; the forearm turns inside the elbow ball
        and ends in a ball the hand hides.
        """
        kit = self.kit
        top, joint = self.pivot(f"ArmPivot_{side}"), self.pivot(f"ElbowPivot_{side}")
        kit.limb_segment(self.part(f"UpperArm_{side}"), sleeve, top, joint, ARM["shoulder"], ARM["elbow"],
                         segments=ARM["segments"], arc=3)
        kit.pivot_leg(self.part(f"Forearm_{side}"), sleeve, joint, ARM["wrist"], ARM["forearm"],
                      top_radius=ARM["elbow"] * 0.95, segments=ARM["segments"], arc=2)
        wrist = joint.translation + Vector((0.0, 0.0, -ARM["forearm"]))
        radius = ARM["hand"]
        kit.blob(self.part(f"Hand_{side}"), hand, wrist + Vector((0.0, 0.012, -radius * 0.42)), radius * 0.9,
                 radius * 1.0, radius * 1.05, res=3)

    def leg(self, side, trousers):
        """A two-part leg: hip ball to knee ball, then the shin down into the
        boot."""
        kit = self.kit
        top, joint = self.pivot(f"LegPivot_{side}"), self.pivot(f"KneePivot_{side}")
        kit.limb_segment(self.part(f"OverallLeg_{side}"), trousers, top, joint, LEG["hip"], LEG["knee"],
                         segments=LEG["segments"], arc=3)
        kit.pivot_leg(self.part(f"LowerLeg_{side}"), trousers, joint, LEG["ankle"],
                      joint.translation.z - LEG["ankle_z"], top_radius=LEG["knee"] * 0.95,
                      segments=LEG["segments"], arc=2)

    def wellington(self, side, upper, sole):
        """A tall round-toed boot on a sole, revolved about the shin.

        The rings near the ground are stretched and moved toward +Y into a
        toe box; between the two heights of `toe_cap` they return to circles
        round the leg. The shin stands inside the rolled lip of the open top
        and the trousers' knee ball sits in it, so the boot turns about the
        knee with no gap. The sole is a puck in the same outline and stands
        on z = 0.
        """
        kit = self.kit
        pivot = self.pivot(f"KneePivot_{side}")
        ground = -pivot.translation.z
        top, radius, rim, sole_h, toe_cap = BOOT["top"], BOOT["radius"], BOOT["rim"], BOOT["sole"], BOOT["toe_cap"]

        def section(height):
            f = 1.0 - kit.smoothstep(toe_cap[0], toe_cap[1], height)
            return (1.0 - 0.03 * f, 1.0 + (BOOT["stretch"] - 1.0) * f, BOOT["toe"] * f)

        profile = [(0.0, sole_h * 0.6), (radius * 0.82, sole_h * 0.6), (radius * 0.99, sole_h + 0.02),
                   (radius * 1.02, toe_cap[0] * 0.7 + sole_h * 0.5), (radius, toe_cap[0] * 1.15)]
        profile += [(rim * 0.94, toe_cap[1]), (rim * 0.97, (toe_cap[1] + top) / 2), (rim, top - 0.03),
                    (rim + 0.008, top - 0.008), (rim - 0.006, top + 0.008), (rim - 0.028, top - 0.004),
                    (LEG["ankle"] - 0.014, top - 0.03)]
        kit.pivot_foot(self.part(f"Boot_{side}"), upper, pivot, 0.0, ground, profile, LEG["segments"],
                       sections=[section(h) for _, h in profile])
        edge = radius * 1.02 + 0.012
        puck = [(0.0, 0.0), (edge - 0.02, 0.0), (edge, 0.014), (edge, sole_h - 0.008), (edge - 0.016, sole_h + 0.004),
                (0.0, sole_h + 0.004)]
        kit.pivot_foot(self.part(f"BootSole_{side}"), sole, pivot, 0.0, ground, puck, LEG["segments"],
                       sections=[section(0.0)] * len(puck))

    # ------------------------------------------------------------- garments
    def panel(self, node, mat, surface, centre, core, half_height, half_width, height=0.022, power=5.0,
              segments=24, rim=0.014, outline=None, drape=False):
        """A flat appliqué with rounded corners that follows a body: a bib,
        a pocket, a lapel. With `drape` it is laid from outside, over
        whatever layer of `surface` is on top."""
        return self.kit.pad(self.part(node), mat, surface, centre, core, half_height, half_width, height,
                            u_hint=(0.0, 0.0, 1.0), rim=rim, segments=segments,
                            rings=(0.0, 0.5, 0.86, 0.95, 1.0), lift=(1.0, 1.0, 0.95, 0.55, None),
                            outline=outline or superellipse(power), project="parallel" if drape else "core")

    def layers(self, *nodes):
        """One ray target of several nodes, for details laid over them."""
        merged = self.kit.Part()
        for node in nodes:
            merged.extend(self.part(node))
        return self.kit.Surface(merged)

    def strip(self, node, mat, surface, points, width, thickness, segments=6, sink=0.3, samples=2):
        """A flat rounded band lying on a body through `points`: a strap, a
        brow. It is `width` across the surface and stands
        `thickness * (1 - sink)` above it."""
        kit = self.kit
        curve, _ = kit.catmull_rom(points, samples=samples)
        centres, normals = [], []
        for p in curve:
            hit, normal = surface.nearest(p)
            centres.append(hit + normal * (thickness * (0.5 - sink)))
            normals.append(normal)
        last = len(centres) - 1
        tangents = [(centres[min(last, i + 1)] - centres[max(0, i - 1)]).normalized() for i in range(len(centres))]
        sides = [t.cross(n).normalized() for t, n in zip(tangents, normals)]
        kit._sweep(self.part(node), mat, centres, tangents, sides, [width / 2] * len(centres), segments, 2,
                   squash=thickness / width)

    def buckle(self, node, mat, surface, core, target, half):
        """A square buckle with rounded corners, as on the gardener
        portraits: a flat cushion half sunk into the bib."""
        kit = self.kit
        hit, normal = surface.project(core, target)
        depth = half * 0.42
        kit.blob(self.part(node), mat, None, half, half * 0.88, depth, res=2, ex=0.5, ey=0.5, ez=0.85,
                 frame=kit.frame_from(hit + normal * (depth * 0.3), normal, (1.0, 0.0, 0.0)))

    def band(self, node, mat, centre, axis, radius, half_height, bulge=0.016, tuck=0.012, segments=12):
        """A rounded band round a crown. Both open ends tuck `tuck` under the
        surface it sits on."""
        kit = self.kit
        profile = [(radius - tuck, -half_height - tuck * 0.5), (radius + bulge * 0.72, -half_height * 0.62),
                   (radius + bulge, 0.0), (radius + bulge * 0.72, half_height * 0.62),
                   (radius - tuck, half_height + tuck * 0.5)]
        kit.lathe(self.part(node), mat, kit.frame_from(Vector(centre), axis, (0.0, 1.0, 0.0)), profile, segments)

    def brim(self, node, mat, frame, inner, outer, thickness, shape, segments=28, rings=4):
        """A hat brim: a closed annulus with a rolled rim.

        `shape(u, angle)` returns the rise of the brim (hat-frame z) at
        fraction `u` of the way out and `angle` round the hat (0 = the hat's
        +X, pi / 2 = forward), for droop and waves. The inner edge hides
        inside the crown.
        """
        half = thickness / 2
        verts, faces, loops = [], [], []
        stations = [(inner + (outer - half - inner) * k / rings, k / rings) for k in range(rings + 1)]
        for sign in (1.0, -1.0):  # top side out to the rim, then the underside back in
            rows = stations if sign > 0 else list(reversed(stations))
            for radius, u in rows:
                loop = []
                for j in range(segments):
                    a = 2 * math.pi * j / segments
                    loop.append(len(verts))
                    verts.append(Vector((radius * math.cos(a), radius * math.sin(a), shape(u, a) + sign * half)))
                loops.append(loop)
            if sign > 0:
                loop = []
                for j in range(segments):
                    a = 2 * math.pi * j / segments
                    loop.append(len(verts))
                    verts.append(Vector((outer * math.cos(a), outer * math.sin(a), shape(1.0, a))))
                loops.append(loop)
        for lower, upper in zip(loops, loops[1:]):
            faces.extend([lower[j], lower[(j + 1) % segments], upper[(j + 1) % segments], upper[j]]
                         for j in range(segments))
        # orient outward: the first band is the top side, facing the frame's +Z
        a, b, c = (verts[i] for i in faces[0][:3])
        if (b - a).cross(c - a).z < 0:
            faces = [list(reversed(f)) for f in faces]
        self.part(node).add([frame @ v for v in verts], faces, mat)

    # ------------------------------------------------------------- finish
    def finish(self, party_style):
        """Fill unused nodes with hidden nubs, write every mesh, set colours."""
        kit = self.kit
        # A material no part uses would drop out of the GLB, and material
        # names are part of the rig contract: the nubs carry those.
        used = {name for part in self.parts.values() if part.verts for name in part.materials}
        spare = [name for name in M.values() if name not in used]
        for name, part in self.parts.items():
            if part.verts:
                continue
            parent = self.parent[name]
            home = NUB_HOME.get(parent, self.space[parent].translation)
            kit.hidden_nub(part, spare.pop() if spare else M["skin"], Vector(home), 0.03)
        if spare:
            raise RuntimeError(f"no node left to keep these materials in the file: {', '.join(spare)}")
        kit.rebuild_all(self.parts, self.space)
        kit.apply_colours(party_style, COLOURS)


def build(kit, party_style):
    fig = Figure(kit)

    def on_face(x, z):
        return Vector((x, HEAD_C.y + REACH, z))

    # body: a shirt torso over pear-shaped dungarees
    kit.blob(fig.part("Torso"), M["shirt"], TORSO_C, **TORSO)
    torso = kit.Surface(fig.part("Torso"))
    kit.blob(fig.part("OverallWaist"), M["overalls"], WAIST_C, **WAIST)

    # a round bib with one wide pocket, straps over the shoulders and square gold buckles
    core = TORSO_C + Vector((0.0, 0.0, 0.05))
    fig.panel("OverallBib", M["overalls"], torso, Vector((0.0, 0.2, 1.075)), core, 0.18, 0.175, height=0.03,
              power=3.6)
    bib = kit.Surface(fig.part("OverallBib"))
    fig.panel("OverallPocket", M["pocket"], bib, Vector((0.0, 0.22, 1.03)), core, 0.068, 0.112, height=0.014,
              power=3.4, segments=18, rim=0.01)
    for name, sx in SIDES:
        points = []
        for phi, x in ((30, 0.122), (58, 0.138), (90, 0.15), (125, 0.135), (158, 0.1), (196, 0.06)):
            a = math.radians(phi)
            hit, _ = torso.project(Vector((sx * x, 0.0, 1.0)), Vector((sx * x, math.cos(a), 1.0 + math.sin(a))))
            points.append(hit)
        fig.strip(f"Strap_{name}", M["overalls"], torso, points, 0.08, 0.036)
        fig.buckle(f"Buckle_{name}", M["brass"], bib, core, Vector((sx * 0.118, 0.2, 1.2)), 0.046)

    # the open collar of the portraits: two lapels over the top of the bib
    chest = fig.layers("Torso", "OverallBib")
    for sx in (-1.0, 1.0):
        fig.panel("Neckerchief", M["collar"], chest, Vector((sx * 0.078, 0.19, 1.268)), core, 0.062, 0.062,
                  height=0.022, segments=12, outline=polygon(3, math.pi + sx * 0.5, 0.45), drape=True)

    # limbs: long sleeves and mitten hands, trousers tucked into tall wellingtons
    for name, _ in SIDES:
        fig.arm(name, M["shirt"], M["skin"])
        fig.leg(name, M["overalls"])
        fig.wellington(name, M["boots"], M["soles"])

    # head and the portraits' face: oval eyes set wide, a round nose, short brows and big blush
    kit.blob(fig.part("Head"), M["skin"], HEAD_C, **HEAD)
    head = kit.Surface(fig.part("Head"))
    for name, sx in SIDES:
        kit.eye(fig.part(f"Eye_{name}"), fig.part(f"EyeGlint_{name}"), head, HEAD_C + Vector((sx * 0.05, 0.0, 0.0)),
                on_face(sx * 0.2, HEAD_C.z + 0.025), 0.21, 0.14, M["ink"], M["glint"], glint_size=0.058,
                glint_dir=(1.0, 0.0, 0.0), dome=0.022, segments=16, glint_segments=9, glint_raise=0.2,
                glint_side=0.14)
        kit.blush(fig.part(f"Mouth_{name}"), M["rosy"], head, HEAD_C, on_face(sx * 0.33, HEAD_C.z - 0.125), 0.105,
                  0.15, segments=12)
        # the inner end is the higher one: level or lower, it reads as a frown from above
        brow = [head.project(HEAD_C, on_face(sx * x, z))[0]
                for x, z in ((0.15, HEAD_C.z + 0.198), (0.205, HEAD_C.z + 0.2), (0.255, HEAD_C.z + 0.176))]
        fig.strip(f"Eyebrow_{name}", M["hair"], head, brow, 0.046, 0.036, segments=6)
        kit.blob(fig.part(f"Ear_{name}"), M["skin"], HEAD_C + Vector((sx * 0.445, 0.0, -0.05)), 0.098 * 0.62,
                 0.098 * 0.8, 0.098, res=3)
    smile = [head.project(HEAD_C, on_face(t * 0.06, HEAD_C.z - 0.178 - 0.032 * (1.0 - t * t)))[0]
             for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
    kit.smile(fig.part("Mouth_C"), M["ink"], head, smile, SMILE_R, segments=SMILE_SEGMENTS)
    nose, normal = head.project(HEAD_C, on_face(0.0, HEAD_C.z - 0.062))
    kit.blob(fig.part("Nose"), M["rosy"], nose + normal * (0.046 * 0.2), 0.046 * 1.0, 0.046 * 0.85, 0.046 * 0.9,
             res=2)

    # hair: a fluffy mass behind the ears and a big fringe swept to one side
    # (the cap stays low at the back: the hat's brim comes down over it there)
    kit.blob(fig.part("HairBack"), M["hair"], HEAD_C + Vector((0.0, -0.1, -0.08)), 0.495, (0.38, 0.27),
             (0.31, 0.27), res=5, ex=0.92, ey=0.92, ez=0.92)
    for name, sx in SIDES:
        kit.blob(fig.part(f"HairSide_{name}"), M["hair"], HEAD_C + Vector((sx * 0.39, 0.08, 0.16)), 0.11, 0.15,
                 0.12, res=3)
    kit.blob(fig.part("HairFringe_L"), M["hair"], HEAD_C + Vector((-0.08, 0.29, 0.305)), 0.27, 0.14, 0.075, res=4)
    kit.blob(fig.part("HairFringe_R"), M["hair"], HEAD_C + Vector((0.25, 0.25, 0.295)), 0.13, 0.14, 0.07, res=3)

    # the portraits' sun hat: a tall soft crown, half of it under the green band, and a
    # wide brim that frames the head from behind
    axis = Vector((0.0, -math.sin(HAT_TILT), math.cos(HAT_TILT)))
    frame = kit.frame_from(HAT_O, axis, (0.0, 1.0, 0.0))
    kit.lathe(fig.part("HatCrown"), M["straw"], frame,
              [(0.335, -0.3), (0.34, 0.0), (0.335, 0.16), (0.312, 0.24), (0.245, 0.298), (0.125, 0.324), (0.0, 0.33)],
              segments=20)
    fig.band("HatBand", M["band"], frame @ Vector((0.0, 0.0, 0.1)), frame.to_3x3() @ Vector((0.0, 0.0, 1.0)),
             0.338, 0.072, bulge=0.014, segments=20)
    fig.brim("HatBrim", M["brim"], frame, 0.29, 0.6, 0.042, brim_shape, segments=30, rings=3)

    fig.finish(party_style)


def poses():
    """Extremes of `animateGardenAvatarRig`, as three.js node-local offsets
    (see `kit.apply_pose`)."""
    def p(name):
        return PREFIX + name

    def walk(sign):
        back_knee = "KneePivot_R" if sign > 0 else "KneePivot_L"
        back_elbow = "ElbowPivot_R" if sign > 0 else "ElbowPivot_L"
        front_elbow = "ElbowPivot_L" if sign > 0 else "ElbowPivot_R"
        return {
            p("LegPivot_L"): (0.44 * sign, 0, 0), p("LegPivot_R"): (-0.44 * sign, 0, 0),
            p("ArmPivot_L"): (-0.34 * sign, 0, 0.03), p("ArmPivot_R"): (0.34 * sign, 0, -0.03),
            p(back_knee): (0.38, 0, 0), p(back_elbow): (-0.12 - 0.38 * 0.16, 0, 0), p(front_elbow): (-0.12, 0, 0),
            p("BodyPivot"): {"pos": (0, 0.015, 0), "rot": (0, 0, 0.018 * sign)},
            p("HeadPivot"): (0, 0, -0.012 * sign),
        }

    idle = {p("ArmPivot_L"): (0, 0, 0.03), p("ArmPivot_R"): (0, 0, -0.03),
            p("ElbowPivot_L"): (-0.12, 0, 0), p("ElbowPivot_R"): (-0.12, 0, 0)}
    drop = 0.41 * (1 - math.cos(0.82))
    crouch = {
        p("LegPivot_L"): {"pos": (0, -drop, 0)}, p("LegPivot_R"): {"pos": (0, -drop, 0)},
        p("KneePivot_L"): (0.82, 0, 0), p("KneePivot_R"): (0.82, 0, 0),
        p("ArmPivot_L"): {"pos": (0, -0.34, 0), "rot": (0, 0, 0.03)},
        p("ArmPivot_R"): {"pos": (0, -0.34, 0), "rot": (0, 0, -0.03)},
        p("ElbowPivot_L"): (-0.12 - 0.82 * 0.16, 0, 0), p("ElbowPivot_R"): (-0.12 - 0.82 * 0.16, 0, 0),
        p("BodyPivot"): {"pos": (0, -0.34, 0)}, p("HeadPivot"): {"pos": (0, -0.34, 0)},
    }
    seated = {
        p("LegPivot_L"): (1.02, 0, 0), p("LegPivot_R"): (1.02, 0, 0),
        p("KneePivot_L"): (-1.2, 0, 0), p("KneePivot_R"): (-1.2, 0, 0),
        p("ArmPivot_L"): (-0.46, 0, 0.03), p("ArmPivot_R"): (-0.46, 0, -0.03),
        p("ElbowPivot_L"): (-0.12 - 1.2 * 0.16, 0, 0), p("ElbowPivot_R"): (-0.12 - 1.2 * 0.16, 0, 0),
    }
    air = {
        p("LegPivot_L"): (-0.2, 0, 0), p("LegPivot_R"): (0.2, 0, 0),
        p("KneePivot_L"): (0.42, 0, 0), p("KneePivot_R"): (0.42, 0, 0),
        p("ArmPivot_L"): (0.48, 0, 0.22), p("ArmPivot_R"): (-0.48, 0, -0.22),
        p("ElbowPivot_L"): (-0.5, 0, 0), p("ElbowPivot_R"): (-0.5, 0, 0),
        p("BodyPivot"): {"pos": (0, 0.035, 0)},
    }
    look_down = dict(idle)
    look_down[p("HeadPivot")] = (-0.82, 0, 0)
    look_up = dict(idle)
    look_up[p("HeadPivot")] = (0.82, 0, 0)
    return {"rest": {}, "idle": idle, "walk +": walk(1.0), "walk -": walk(-1.0), "in the air": air,
            "crouch": crouch, "seated": seated, "look down": look_down, "look up": look_up}


def check(kit):
    """Size, triangles, thickness and the joints in every code pose."""
    n = PREFIX
    kit.size_report(PREFIX, REFERENCE, scale=SCALE)
    kit.triangle_report(PREFIX, BUDGET)
    kit.thickness_report(PREFIX, SCALE, floors=dict.fromkeys(GLINT_NODES, kit.GLINT_MINIMUM))
    joints = [(n + "Head", n + "Torso")]
    for side in ("L", "R"):
        joints += [(n + f"UpperArm_{side}", n + "Torso"), (n + f"Forearm_{side}", n + f"UpperArm_{side}"),
                   (n + f"Hand_{side}", n + f"Forearm_{side}"), (n + f"LowerLeg_{side}", n + f"OverallLeg_{side}"),
                   (n + f"Boot_{side}", n + f"LowerLeg_{side}")]
    print("      joints-in: head/torso, then per side arm/torso, forearm/arm, hand/forearm, shin/thigh, boot/shin")
    kit.procedural_report(n + "OverallWaist", None, [n + "OverallLeg_L", n + "OverallLeg_R"],
                          [n + "BootSole_L", n + "BootSole_R"], [], poses(), joints=joints)
