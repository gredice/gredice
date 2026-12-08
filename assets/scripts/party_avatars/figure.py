"""Garden avatar figures: the shared rig, builders, poses and checks.

Every profile avatar a player can pick (`packages/ui/src/Avatar/assets`) has
a walking figure in the garden, one GLB per avatar. They all share one rig,
which `entities/avatar/GardenAvatar.tsx` poses in code (walk, jump, crouch,
sit, head pitch): eleven pivots named `<Asset>_<Pivot>` at the positions in
`RIG`, and rigid mesh nodes under them. Only the pivots are a contract; mesh
nodes and materials are each design's own (GAME_ART.md, "Avatar").

A design module, `party_avatars/<asset name in lower case>.py`, defines
`PREFIX` (`"<Asset>_"`), `build(kit, party_style)` and `check(kit)`, and is
run by `assets/scripts/party-animals.py -- --asset <Asset>`. A module with
`FROM_SCRATCH = True` starts from an empty file: `Figure(kit, PREFIX,
create=True)` makes the rig, and `fig.part(name, pivot)` makes each mesh node
under its pivot the first time it is asked for. `FarmerAvatar` predates this
and rebuilds the nodes of its existing file (`create=False`).

Design space is the rest pose: Blender world units, +Z up, feet on z = 0.
The avatar faces +Y and its L nodes are on -X. The runtime scale is `SCALE`,
so 0.03 game units (the thinnest visible part) is 0.043 model units.

Pivots (model units): head (0, 0, 1.58); shoulders (+-0.31, 0, 1.16) with
the elbows 0.29 below; hips (+-0.135, 0, 0.73) with the knees 0.30 below.
Every limb segment starts with a ball centred on its pivot, so no pose opens
a joint.

The face is tuned to the game camera, not a front view: eyes above the
middle of the head, a small mouth well below the nose (a wide smile close
under it reads as a moustache from above), and brows, if any, short with the
inner end the higher one (level or lower, they read as a frown).
"""

import math

import bpy
from mathutils import Vector

SCALE = 0.697  # avatarModelScale in entities/avatar/GardenAvatar.tsx
SIDES = (("L", -1.0), ("R", 1.0))  # an avatar's L nodes are on -X
# The hero figure, seen from two tiles away in the avatar views: more than an
# animal's 3,800. About 7,000 triangles, never more than 8,000 (the asset
# test's limit).
BUDGET = 7000
# FarmerAvatar, the default figure, at rest and at its runtime scale: width x,
# depth y, height z in game units. Every avatar stays close to its height.
REFERENCE = (0.836, 0.752, 1.653)

# The rig every avatar shares: pivot, parent and location (model units).
RIG = (
    ("Root", None, (0.0, 0.0, 0.0)),
    ("BodyPivot", "Root", (0.0, 0.0, 0.0)),
    ("HeadPivot", "Root", (0.0, 0.0, 1.58)),
    ("ArmPivot_L", "Root", (-0.31, 0.0, 1.16)),
    ("ArmPivot_R", "Root", (0.31, 0.0, 1.16)),
    ("ElbowPivot_L", "ArmPivot_L", (0.0, 0.0, -0.29)),
    ("ElbowPivot_R", "ArmPivot_R", (0.0, 0.0, -0.29)),
    ("LegPivot_L", "Root", (-0.135, 0.0, 0.73)),
    ("LegPivot_R", "Root", (0.135, 0.0, 0.73)),
    ("KneePivot_L", "LegPivot_L", (0.0, 0.0, -0.3)),
    ("KneePivot_R", "LegPivot_R", (0.0, 0.0, -0.3)),
)

# Two bugs are not two-legged figures (the owner's call, 2026-12-08): the
# bumblebee and the butterfly fly as large bugs, the ladybug crawls, short
# and small, on six legs. Their rigs are their own kinds. Pivot names and
# parents are the contract with `GardenAvatar.tsx`; positions are defaults a
# design may move (`Figure(..., pivots={...})`), since the code animates each
# pivot relative to its rest transform (GAME_ART.md, "Avatar").
FLYER_RIG = (
    ("Root", None, (0.0, 0.0, 0.0)),
    ("BodyPivot", "Root", (0.0, 0.0, 1.0)),  # the hover point
    ("HeadPivot", "BodyPivot", (0.0, 0.32, 0.12)),
    ("WingPivot_L", "BodyPivot", (-0.1, -0.02, 0.26)),
    ("WingPivot_R", "BodyPivot", (0.1, -0.02, 0.26)),
)
CRAWLER_RIG = (
    ("Root", None, (0.0, 0.0, 0.0)),
    ("BodyPivot", "Root", (0.0, 0.0, 0.36)),
    ("HeadPivot", "BodyPivot", (0.0, 0.36, -0.04)),
    ("ElytraPivot_L", "BodyPivot", (-0.03, 0.2, 0.2)),
    ("ElytraPivot_R", "BodyPivot", (0.03, 0.2, 0.2)),
    ("LegPivot_L1", "BodyPivot", (-0.2, 0.2, -0.14)),
    ("LegPivot_L2", "BodyPivot", (-0.22, 0.0, -0.14)),
    ("LegPivot_L3", "BodyPivot", (-0.2, -0.2, -0.14)),
    ("LegPivot_R1", "BodyPivot", (0.2, 0.2, -0.14)),
    ("LegPivot_R2", "BodyPivot", (0.22, 0.0, -0.14)),
    ("LegPivot_R3", "BodyPivot", (0.2, -0.2, -0.14)),
)
# The garden frog hops (the owner's call, 2026-12-08): it sits on four legs,
# the hind legs folded, and the code launches it in hops.
HOPPER_RIG = (
    ("Root", None, (0.0, 0.0, 0.0)),
    ("BodyPivot", "Root", (0.0, 0.0, 0.32)),  # the centre the hop pitches about
    ("HeadPivot", "BodyPivot", (0.0, 0.22, 0.2)),
    ("FrontLegPivot_L", "BodyPivot", (-0.16, 0.2, -0.02)),  # the shoulders
    ("FrontLegPivot_R", "BodyPivot", (0.16, 0.2, -0.02)),
    ("HindLegPivot_L", "BodyPivot", (-0.22, -0.12, -0.1)),  # the hips
    ("HindLegPivot_R", "BodyPivot", (0.22, -0.12, -0.1)),
)
RIGS = {"figure": RIG, "flyer": FLYER_RIG, "crawler": CRAWLER_RIG, "hopper": HOPPER_RIG}
# Sizes at rest in game units (width, depth, height): a large bug hovering
# with its wings spread; a short, small ladybug; a sitting frog in a hat.
KIND_REFERENCE = {"figure": REFERENCE, "flyer": (1.2, 0.8, 1.4), "crawler": (0.6, 0.85, 0.5),
                  "hopper": (0.7, 0.8, 0.7)}

# The gardener's proportions (FarmerAvatar): about 2.5 heads tall.
HEAD_C = Vector((0.0, 0.0, 1.71))
HEAD = dict(rx=0.465, ry=(0.41, 0.405), rz=(0.44, 0.4), ex=0.92, ey=0.94, ez=(0.9, 0.94), res=8,
            taper={"z": ("x", -0.07)})
TORSO_C = Vector((0.0, 0.0, 1.05))
TORSO = dict(rx=0.258, ry=(0.185, 0.2), rz=(0.27, 0.29), ex=0.9, ey=0.92, ez=(0.85, 0.9), res=5)
WAIST_C = Vector((0.0, 0.0, 0.74))
WAIST = dict(rx=0.29, ry=(0.215, 0.235), rz=(0.2, 0.24), ex=0.9, ey=0.92, ez=(0.72, 0.9), res=5,
             taper={"z": ("x", -0.05)})
ARM = dict(shoulder=0.108, elbow=0.098, wrist=0.092, forearm=0.16, hand=0.11, segments=10)
LEG = dict(hip=0.146, knee=0.132, ankle=0.118, ankle_z=0.2, segments=12)
BOOT = dict(top=0.36, radius=0.14, rim=0.148, stretch=1.5, toe=0.05, sole=0.05, toe_cap=(0.1, 0.21))
HAT_O = Vector((0.0, -0.07, 2.0))
HAT_TILT = 0.42  # tipped this far back, so the front of the brim rises clear of the face
# the smile is a 5-sided tube, at its narrowest 1.81 x its radius across, so
# 0.0245 keeps it 0.031 game units thick
SMILE_R, SMILE_SEGMENTS = 0.0245, 5

# The node names the builders use. FarmerAvatar keeps its legacy names (its
# module passes its own); new avatars use these.
NAMES = dict(
    torso="Torso", trousers="Trousers", bib="Bib", pocket="Pocket", strap="Strap", buckle="Buckle",
    collar="Collar", upper_arm="UpperArm", forearm="Forearm", hand="Hand", thigh="Thigh", shin="Shin",
    boot="Boot", sole="BootSole", head="Head", eye="Eye", glint="EyeGlint", blush="Blush", brow="Brow",
    ear="Ear", smile="Smile", nose="Nose", crown="HatCrown", band="HatBand", brim="HatBrim",
)


# ------------------------------------------------------------------ outlines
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


# ------------------------------------------------------------------ figure
class Figure:
    """The rig, one `kit.Part` per mesh node, materials, and the builders
    that only a two-legged figure needs.

    `materials` maps a design's colour roles to material names. With
    `create=True` the file must be empty: the rig and the materials of
    `colours` ({role: (on-screen hex, roughness)}) are made here, and mesh
    nodes are made by `part(name, pivot)`.
    """

    def __init__(self, kit, prefix, materials=None, create=False, colours=None, kind="figure", pivots=None):
        self.kit = kit
        self.prefix = prefix
        self.create = create
        self.kind = kind
        self.colours = {}
        if create:
            if any(o.name.startswith(prefix) for o in bpy.data.objects):
                raise RuntimeError(f"{prefix}: the file is not empty; FROM_SCRATCH builds start from nothing")
            self._make_rig(RIGS[kind], pivots or {})
            materials = self._make_materials(colours or {})
        self.m = dict(materials or {})
        objects = [o for o in bpy.data.objects if o.name.startswith(prefix)]
        self.space = kit.design_space(objects)
        self.parts = {o.name: kit.Part(o.name) for o in objects if o.type == "MESH"}
        self.parent = {o.name: o.parent.name for o in objects if o.parent}

    # ---------------------------------------------------------------- setup
    def _make_rig(self, rig, pivots):
        unknown = sorted(set(pivots) - {name for name, _, _ in rig})
        if unknown:
            raise RuntimeError(f"{self.prefix}: no such pivot in a {self.kind} rig: {', '.join(unknown)}")
        scene = bpy.context.scene
        for name, parent, location in rig:
            obj = bpy.data.objects.new(self.prefix + name, None)
            obj.empty_display_type = "PLAIN_AXES"
            obj.empty_display_size = 0.08
            obj.location = pivots.get(name, location)
            if parent:
                obj.parent = bpy.data.objects[self.prefix + parent]
            scene.collection.objects.link(obj)
        bpy.context.view_layer.update()

    def _make_materials(self, colours):
        """One material per colour role: `Material.<Asset>.<Role>`."""
        asset = self.prefix.rstrip("_")
        names = {}
        for role, spec in colours.items():
            name = f"Material.{asset}.{role}"
            material = bpy.data.materials.new(name)
            if material.node_tree is None:
                material.use_nodes = True
            names[role] = name
            self.colours[name] = spec
        return names

    def part(self, name, pivot=None):
        """The part of mesh node `<prefix><name>`; on a figure made from
        scratch, the node is made under `pivot` the first time."""
        key = self.prefix + name
        if key in self.parts:
            if pivot is not None and self.parent.get(key) != self.prefix + pivot:
                raise RuntimeError(f"{key} hangs from {self.parent.get(key)}, not {self.prefix + pivot}")
            return self.parts[key]
        if not self.create:
            raise KeyError(f"{key} is not in the file")
        if pivot is None:
            raise RuntimeError(f"{key}: a new mesh node needs the pivot it hangs from")
        parent = bpy.data.objects[self.prefix + pivot]
        obj = bpy.data.objects.new(key, bpy.data.meshes.new(key))
        obj.parent = parent
        bpy.context.scene.collection.objects.link(obj)
        self.space[key] = parent.matrix_world.copy()
        self.parent[key] = parent.name
        self.parts[key] = self.kit.Part(key)
        return self.parts[key]

    def pivot(self, name):
        return self.space[self.prefix + name]

    def surface(self, *nodes):
        """One ray target of one or more nodes, for details laid over them."""
        merged = self.kit.Part()
        for node in nodes:
            merged.extend(self.part(node))
        return self.kit.Surface(merged)

    # back-compatible name used by FarmerAvatar
    layers = surface

    # ---------------------------------------------------------------- limbs
    def arm(self, side, sleeve, hand, arm=None, names=None):
        """A two-part arm in a long sleeve with a mitten hand.

        The upper arm is the tangent hull of a ball on the shoulder pivot and
        a ball on the elbow pivot; the forearm turns inside the elbow ball
        and ends in a ball the hand hides. Pass `hand=None` to leave the hand
        to the design (a paw, a claw).
        """
        kit, a, n = self.kit, arm or ARM, {**NAMES, **(names or {})}
        top, joint = self.pivot(f"ArmPivot_{side}"), self.pivot(f"ElbowPivot_{side}")
        kit.limb_segment(self.part(f"{n['upper_arm']}_{side}", f"ArmPivot_{side}"), sleeve, top, joint,
                         a["shoulder"], a["elbow"], segments=a["segments"], arc=3)
        kit.pivot_leg(self.part(f"{n['forearm']}_{side}", f"ElbowPivot_{side}"), sleeve, joint, a["wrist"],
                      a["forearm"], top_radius=a["elbow"] * 0.95, segments=a["segments"], arc=2)
        wrist = joint.translation + Vector((0.0, 0.0, -a["forearm"]))
        if hand is not None:
            radius = a["hand"]
            kit.blob(self.part(f"{n['hand']}_{side}", f"ElbowPivot_{side}"), hand,
                     wrist + Vector((0.0, 0.012, -radius * 0.42)), radius * 0.9, radius * 1.0, radius * 1.05, res=3)
        return wrist

    def leg(self, side, trousers, leg=None, names=None):
        """A two-part leg: hip ball to knee ball, then the shin down to
        `ankle_z` (into a boot or shoe)."""
        kit, g, n = self.kit, leg or LEG, {**NAMES, **(names or {})}
        top, joint = self.pivot(f"LegPivot_{side}"), self.pivot(f"KneePivot_{side}")
        kit.limb_segment(self.part(f"{n['thigh']}_{side}", f"LegPivot_{side}"), trousers, top, joint, g["hip"],
                         g["knee"], segments=g["segments"], arc=3)
        kit.pivot_leg(self.part(f"{n['shin']}_{side}", f"KneePivot_{side}"), trousers, joint, g["ankle"],
                      joint.translation.z - g["ankle_z"], top_radius=g["knee"] * 0.95, segments=g["segments"],
                      arc=2)

    def wellington(self, side, upper, sole, boot=None, leg=None, names=None):
        """A tall round-toed boot on a sole, revolved about the shin.

        The rings near the ground are stretched and moved toward +Y into a
        toe box; between the two heights of `toe_cap` they return to circles
        round the leg. The shin stands inside the rolled lip of the open top
        and the trousers' knee ball sits in it, so the boot turns about the
        knee with no gap. The sole is a puck in the same outline and stands
        on z = 0. A lower `top` makes an ankle boot or a shoe.
        """
        kit, b, g, n = self.kit, boot or BOOT, leg or LEG, {**NAMES, **(names or {})}
        pivot = self.pivot(f"KneePivot_{side}")
        ground = -pivot.translation.z
        top, radius, rim, sole_h, toe_cap = b["top"], b["radius"], b["rim"], b["sole"], b["toe_cap"]

        def section(height):
            f = 1.0 - kit.smoothstep(toe_cap[0], toe_cap[1], height)
            return (1.0 - 0.03 * f, 1.0 + (b["stretch"] - 1.0) * f, b["toe"] * f)

        profile = [(0.0, sole_h * 0.6), (radius * 0.82, sole_h * 0.6), (radius * 0.99, sole_h + 0.02),
                   (radius * 1.02, toe_cap[0] * 0.7 + sole_h * 0.5), (radius, toe_cap[0] * 1.15)]
        profile += [(rim * 0.94, toe_cap[1]), (rim * 0.97, (toe_cap[1] + top) / 2), (rim, top - 0.03),
                    (rim + 0.008, top - 0.008), (rim - 0.006, top + 0.008), (rim - 0.028, top - 0.004),
                    (g["ankle"] - 0.014, top - 0.03)]
        kit.pivot_foot(self.part(f"{n['boot']}_{side}", f"KneePivot_{side}"), upper, pivot, 0.0, ground, profile,
                       g["segments"], sections=[section(h) for _, h in profile])
        edge = radius * 1.02 + 0.012
        puck = [(0.0, 0.0), (edge - 0.02, 0.0), (edge, 0.014), (edge, sole_h - 0.008), (edge - 0.016, sole_h + 0.004),
                (0.0, sole_h + 0.004)]
        kit.pivot_foot(self.part(f"{n['sole']}_{side}", f"KneePivot_{side}"), sole, pivot, 0.0, ground, puck,
                       g["segments"], sections=[section(0.0)] * len(puck))

    # ------------------------------------------------------------- garments
    def panel(self, node, mat, surface, centre, core, half_height, half_width, height=0.022, power=5.0,
              segments=24, rim=0.014, outline=None, drape=False, pivot="BodyPivot"):
        """A flat appliqué with rounded corners that follows a body: a bib,
        a pocket, a lapel. With `drape` it is laid from outside, over
        whatever layer of `surface` is on top."""
        return self.kit.pad(self.part(node, pivot), mat, surface, centre, core, half_height, half_width, height,
                            u_hint=(0.0, 0.0, 1.0), rim=rim, segments=segments,
                            rings=(0.0, 0.5, 0.86, 0.95, 1.0), lift=(1.0, 1.0, 0.95, 0.55, None),
                            outline=outline or superellipse(power), project="parallel" if drape else "core")

    def strip(self, node, mat, surface, points, width, thickness, segments=6, sink=0.3, samples=2,
              pivot="BodyPivot"):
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
        kit._sweep(self.part(node, pivot), mat, centres, tangents, sides, [width / 2] * len(centres), segments, 2,
                   squash=thickness / width)

    def buckle(self, node, mat, surface, core, target, half, pivot="BodyPivot"):
        """A square buckle with rounded corners, as on the gardener
        portraits: a flat cushion half sunk into the bib."""
        kit = self.kit
        hit, normal = surface.project(core, target)
        depth = half * 0.42
        kit.blob(self.part(node, pivot), mat, None, half, half * 0.88, depth, res=2, ex=0.5, ey=0.5, ez=0.85,
                 frame=kit.frame_from(hit + normal * (depth * 0.3), normal, (1.0, 0.0, 0.0)))

    def band(self, node, mat, centre, axis, radius, half_height, bulge=0.016, tuck=0.012, segments=12,
             pivot="HeadPivot"):
        """A rounded band round a crown. Both open ends tuck `tuck` under the
        surface it sits on."""
        kit = self.kit
        profile = [(radius - tuck, -half_height - tuck * 0.5), (radius + bulge * 0.72, -half_height * 0.62),
                   (radius + bulge, 0.0), (radius + bulge * 0.72, half_height * 0.62),
                   (radius - tuck, half_height + tuck * 0.5)]
        kit.lathe(self.part(node, pivot), mat, kit.frame_from(Vector(centre), axis, (0.0, 1.0, 0.0)), profile,
                  segments)

    def brim(self, node, mat, frame, inner, outer, thickness, shape, segments=28, rings=4, pivot="HeadPivot"):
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
        self.part(node, pivot).add([frame @ v for v in verts], faces, mat)

    # ------------------------------------------------------------- finish
    def finish(self, party_style, colours=None):
        """Write every mesh node and set the colours.

        On a figure made from scratch every material must be used: one no
        part uses would silently drop out of the GLB.
        """
        kit = self.kit
        empty = [name for name, part in self.parts.items() if not part.verts]
        if empty:
            raise RuntimeError(f"these nodes have no geometry: {', '.join(empty)}")
        if self.create:
            used = {name for part in self.parts.values() for name in part.materials}
            unused = sorted(set(self.colours) - used)
            if unused:
                raise RuntimeError(f"no part uses these materials: {', '.join(unused)}")
        kit.rebuild_all(self.parts, self.space)
        kit.apply_colours(party_style, colours if colours is not None else self.colours)


# ------------------------------------------------------------------ outfit builders
def overalls(fig, shirt, trousers, pocket, buckles, collar, names=None, torso_c=TORSO_C, torso=None,
             waist_c=WAIST_C, waist=None):
    """The portraits' dungarees: a shirt torso over pear-shaped trousers, a
    round bib with one wide pocket, straps over the shoulders with square
    buckles, and the open collar's two lapels over the top of the bib.

    `pocket` or `collar` None leaves that part out. Returns the surfaces
    later details lie on: {"torso", "bib", "chest", "core"}.
    """
    kit, n = fig.kit, {**NAMES, **(names or {})}
    kit.blob(fig.part(n["torso"], "BodyPivot"), shirt, torso_c, **(torso or TORSO))
    torso_surface = kit.Surface(fig.part(n["torso"]))
    kit.blob(fig.part(n["trousers"], "BodyPivot"), trousers, waist_c, **(waist or WAIST))

    core = torso_c + Vector((0.0, 0.0, 0.05))
    fig.panel(n["bib"], trousers, torso_surface, Vector((0.0, 0.2, 1.075)), core, 0.18, 0.175, height=0.03,
              power=3.6)
    bib = kit.Surface(fig.part(n["bib"]))
    if pocket is not None:
        fig.panel(n["pocket"], pocket, bib, Vector((0.0, 0.22, 1.03)), core, 0.068, 0.112, height=0.014,
                  power=3.4, segments=18, rim=0.01)
    for name, sx in SIDES:
        points = []
        for phi, x in ((30, 0.122), (58, 0.138), (90, 0.15), (125, 0.135), (158, 0.1), (196, 0.06)):
            a = math.radians(phi)
            hit, _ = torso_surface.project(Vector((sx * x, 0.0, 1.0)), Vector((sx * x, math.cos(a), 1.0 + math.sin(a))))
            points.append(hit)
        fig.strip(f"{n['strap']}_{name}", trousers, torso_surface, points, 0.08, 0.036)
        fig.buckle(f"{n['buckle']}_{name}", buckles, bib, core, Vector((sx * 0.118, 0.2, 1.2)), 0.046)

    chest = fig.surface(n["torso"], n["bib"])
    if collar is not None:
        for sx in (-1.0, 1.0):
            fig.panel(n["collar"], collar, chest, Vector((sx * 0.078, 0.19, 1.268)), core, 0.062, 0.062,
                      height=0.022, segments=12, outline=polygon(3, math.pi + sx * 0.5, 0.45), drape=True)
    return {"torso": torso_surface, "bib": bib, "chest": chest, "core": core}


def limbs(fig, sleeve, hand, trousers, boots, soles, names=None, arm=None, leg=None, boot=None):
    """Long sleeves and mitten hands, trousers tucked into tall wellingtons.
    `boots=None` leaves the feet to the design."""
    for name, _ in SIDES:
        fig.arm(name, sleeve, hand, arm=arm, names=names)
        fig.leg(name, trousers, leg=leg, names=names)
        if boots is not None:
            fig.wellington(name, boots, soles, boot=boot, leg=leg, names=names)


def head(fig, skin, names=None, centre=HEAD_C, shape=None):
    """The big round head. Returns its surface."""
    n = {**NAMES, **(names or {})}
    fig.kit.blob(fig.part(n["head"], "HeadPivot"), skin, centre, **(shape or HEAD))
    return fig.kit.Surface(fig.part(n["head"]))


def on_face(x, z, centre=HEAD_C, reach=None):
    """A point on the plane just under the head's front radius, by (x, z):
    the targets face features are projected through."""
    reach = HEAD["ry"][1] * 0.94 if reach is None else reach
    return Vector((x, centre.y + reach, z))


def face(fig, surface, ink, glint, rosy, skin=None, brow=None, names=None, centre=HEAD_C, reach=None,
         eye_x=0.2, eye_z=0.025, eye_size=(0.21, 0.14), glint_size=0.058, blush=True, nose=0.046, ears=True,
         smile_width=0.06, smile_z=-0.178, smile_dip=0.032):
    """The portraits' face: oval eyes set wide with a glint at the viewer's
    upper left, big blush, a round nose, short brows and a small smile.

    `brow` is the brow material (None for no brows), `skin` the ears'
    (ears=False, or skin None, for no human ears), `nose` the nose size
    (None for none). Offsets are from `centre`, on the face plane `reach`
    in front of it.
    """
    kit, n = fig.kit, {**NAMES, **(names or {})}

    def at(x, z):
        return on_face(x, z, centre, reach)

    for name, sx in SIDES:
        kit.eye(fig.part(f"{n['eye']}_{name}", "HeadPivot"), fig.part(f"{n['glint']}_{name}", "HeadPivot"), surface,
                centre + Vector((sx * 0.05, 0.0, 0.0)), at(sx * eye_x, centre.z + eye_z), eye_size[0], eye_size[1],
                ink, glint, glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0), dome=0.022, segments=16,
                glint_segments=9, glint_raise=0.2, glint_side=0.14)
        if blush:
            kit.blush(fig.part(f"{n['blush']}_{name}", "HeadPivot"), rosy, surface, centre,
                      at(sx * 0.33, centre.z - 0.125), 0.105, 0.15, segments=12)
        if brow is not None:
            # the inner end is the higher one: level or lower, it reads as a frown from above
            points = [surface.project(centre, at(sx * x, z))[0]
                      for x, z in ((0.15, centre.z + 0.198), (0.205, centre.z + 0.2), (0.255, centre.z + 0.176))]
            fig.strip(f"{n['brow']}_{name}", brow, surface, points, 0.046, 0.036, segments=6, pivot="HeadPivot")
        if ears and skin is not None:
            kit.blob(fig.part(f"{n['ear']}_{name}", "HeadPivot"), skin, centre + Vector((sx * 0.445, 0.0, -0.05)),
                     0.098 * 0.62, 0.098 * 0.8, 0.098, res=3)
    points = [surface.project(centre, at(t * smile_width, centre.z + smile_z - smile_dip * (1.0 - t * t)))[0]
              for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
    kit.smile(fig.part(n["smile"], "HeadPivot"), ink, surface, points, SMILE_R, segments=SMILE_SEGMENTS)
    if nose is not None:
        tip, normal = surface.project(centre, at(0.0, centre.z - 0.062))
        kit.blob(fig.part(n["nose"], "HeadPivot"), rosy, tip + normal * (nose * 0.2), nose * 1.0, nose * 0.85,
                 nose * 0.9, res=2)


def sun_hat(fig, straw, band, brim, names=None, origin=HAT_O, tilt=HAT_TILT, crown=None, brim_radius=0.6,
            shape=brim_shape):
    """The portraits' sun hat: a tall soft crown, half of it under a broad
    band, and a wide brim worn far back, so it frames the head like a halo.
    Returns the hat frame (hat-local +Z is up through the crown)."""
    kit, n = fig.kit, {**NAMES, **(names or {})}
    axis = Vector((0.0, -math.sin(tilt), math.cos(tilt)))
    frame = kit.frame_from(origin, axis, (0.0, 1.0, 0.0))
    kit.lathe(fig.part(n["crown"], "HeadPivot"), straw, frame,
              crown or [(0.335, -0.3), (0.34, 0.0), (0.335, 0.16), (0.312, 0.24), (0.245, 0.298), (0.125, 0.324),
                        (0.0, 0.33)],
              segments=20)
    if band is not None:
        fig.band(n["band"], band, frame @ Vector((0.0, 0.0, 0.1)), frame.to_3x3() @ Vector((0.0, 0.0, 1.0)), 0.338,
                 0.072, bulge=0.014, segments=20)
    fig.brim(n["brim"], brim, frame, 0.29, brim_radius, 0.042, shape, segments=30, rings=3)
    return frame


# ------------------------------------------------------------------ poses and checks
def poses(prefix):
    """Extremes of `animateGardenAvatarRig`, as three.js node-local offsets
    (see `kit.apply_pose`)."""
    def p(name):
        return prefix + name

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


def check(kit, prefix, body, legs, feet, joints, reference=REFERENCE, budget=BUDGET,
          glints=("EyeGlint_L", "EyeGlint_R"), head=None):
    """Size, triangles, thickness and the joints in every code pose.

    Node names are without the prefix. `joints` are (moving part, the part
    it must stay attached to) pairs, e.g. ("Hand_L", "Forearm_L").
    """
    n = prefix
    kit.size_report(prefix, reference, scale=SCALE)
    kit.triangle_report(prefix, budget)
    kit.thickness_report(prefix, SCALE, floors=dict.fromkeys((n + g for g in glints), kit.GLINT_MINIMUM))
    print("      joints-in: " + ", ".join(f"{a}/{b}" for a, b in joints))
    kit.procedural_report(n + body, n + head if head else None, [n + leg for leg in legs], [n + f for f in feet], [],
                          poses(prefix), joints=[(n + a, n + b) for a, b in joints])


def standard_joints(names=None, boots=True):
    """The joints of a figure built with `limbs` (and `head`)."""
    n = {**NAMES, **(names or {})}
    joints = [(n["head"], n["torso"])]
    for side in ("L", "R"):
        joints += [(f"{n['upper_arm']}_{side}", n["torso"]), (f"{n['forearm']}_{side}", f"{n['upper_arm']}_{side}"),
                   (f"{n['hand']}_{side}", f"{n['forearm']}_{side}"), (f"{n['shin']}_{side}", f"{n['thigh']}_{side}")]
        if boots:
            joints.append((f"{n['boot']}_{side}", f"{n['shin']}_{side}"))
    return joints


# ------------------------------------------------------------------ bug kinds
# The motion `gardenAvatarBugRig.ts` writes for the bug and frog kinds, as three.js
# node-local offsets on top of the rest pose (see `kit.apply_pose`). Keep the
# numbers in step with the code. The pose names reuse the figure's where the
# meaning carries over (walk, seated, crouch, in the air, look down/up), so
# the preview and the checks work on every kind.
FLYER_WINGS = {
    # wing beat (rad/s), sweep and lift (rad); `perched` is the seated (lift, sweep)
    "bumblebee": dict(beat=30.0, sweep=0.55, lift=0.1, perched=(0.1, 0.18)),
    "butterfly": dict(beat=11.0, sweep=0.7, lift=0.3, perched=(0.9, 0.18)),
}


def flyer_poses(prefix, wings):
    """Extremes of the flyer motion: wings up and down, the forward tilt
    while moving, the lift of a jump, crouching and perching lower, and the
    head looking 0.41 rad down and up (half the figure's)."""
    def p(name):
        return prefix + name

    def flap(up, extra=None):
        pose = {p("WingPivot_L"): (0, 0, -up), p("WingPivot_R"): (0, 0, up)}
        pose.update(extra or {})
        return pose

    lift, sweep = wings["lift"], wings["sweep"]
    perch_lift, perch_sweep = wings["perched"]
    moving = {p("BodyPivot"): {"pos": (0, 0.05, 0), "rot": (-0.24, 0, 0.04)}}
    return {
        "rest": {},
        "idle": flap(lift),
        "wings up": flap(lift + sweep),
        "wings down": flap(lift - sweep),
        "walk +": flap(lift + sweep, moving),
        "walk -": flap(lift - sweep, {p("BodyPivot"): {"pos": (0, -0.05, 0), "rot": (-0.24, 0, -0.04)}}),
        "in the air": flap(lift + sweep, {p("BodyPivot"): {"rot": (0.12, 0, 0)}}),
        "crouch": flap(lift - sweep, {p("BodyPivot"): {"pos": (0, -0.35, 0)}}),
        "seated": flap(perch_lift + perch_sweep, {p("BodyPivot"): {"pos": (0, -0.35, 0)}}),
        "look down": flap(lift, {p("HeadPivot"): (-0.41, 0, 0)}),
        "look up": flap(lift, {p("HeadPivot"): (0.41, 0, 0)}),
    }


def crawler_poses(prefix):
    """Extremes of the crawler motion: each tripod swung forward and
    lifted, the legs splayed under a crouch, tucked under the belly when
    seated, the shell open in the air, and the head looking 0.33 rad down
    and up."""
    def p(name):
        return prefix + name

    tripods = {"A": ("L1", "R2", "L3"), "B": ("R1", "L2", "R3")}

    def legs(swing_a, lift_a, swing_b, lift_b):
        pose = {}
        for group, (swing, lift) in (("A", (swing_a, lift_a)), ("B", (swing_b, lift_b))):
            for leg in tripods[group]:
                sign = -1.0 if leg.startswith("L") else 1.0
                pose[p(f"LegPivot_{leg}")] = (0, sign * swing, sign * lift)
        return pose

    tucked = legs(0.0, 0.5, 0.0, 0.5)
    tucked[p("BodyPivot")] = {"pos": (0, -0.15, 0)}
    splayed = legs(0.0, 0.25, 0.0, 0.25)
    splayed[p("BodyPivot")] = {"pos": (0, -0.04, 0)}
    return {
        "rest": {},
        "idle": {},
        "walk +": legs(0.42, 0.0, -0.42, 0.0),
        "walk -": legs(-0.42, 0.0, 0.42, 0.0),
        "tripod A up": legs(0.0, 0.35, 0.0, 0.0),
        "tripod B up": legs(0.0, 0.0, 0.0, 0.35),
        "in the air": {p("ElytraPivot_L"): (-0.35, 0, -0.85), p("ElytraPivot_R"): (-0.35, 0, 0.85)},
        "crouch": splayed,
        "seated": tucked,
        "look down": {p("HeadPivot"): (-0.33, 0, 0)},
        "look up": {p("HeadPivot"): (0.33, 0, 0)},
    }


def hopper_poses(prefix):
    """Extremes of the hopper motion: the top of a hop (body up 0.28, hind
    legs kicked back 0.9 rad, front legs reaching forward 0.5 rad), the nose
    up 0.2 at take-off and down 0.2 on landing, stretched out in a jump, the
    legs splayed 0.5 rad under a 0.03 crouch, sitting up when seated, and the
    head looking 0.41 rad down and up.

    "seated" is drawn on the ground: on a seat the code also lifts the body
    by `SEAT_LIFT`, onto the seat's surface."""
    def p(name):
        return prefix + name

    def legs(hind, front, splay=0.0):
        pose = {}
        for side, sign in SIDES:
            pose[p(f"HindLegPivot_{side}")] = (-hind, 0, sign * splay)
            pose[p(f"FrontLegPivot_{side}")] = (front, 0, sign * splay)
        return pose

    def with_body(pose, pos=0.0, pitch=0.0):
        pose[p("BodyPivot")] = {"pos": (0, pos, 0), "rot": (pitch, 0, 0)}
        return pose

    # A quarter of the way through a hop the nose is at its highest (and at
    # three quarters its lowest), with the arc at sin(pi / 4).
    arc = math.sin(math.pi / 4)
    return {
        "rest": {},
        "idle": {},
        "take-off": with_body(legs(0.9 * arc, 0.5 * arc), 0.28 * arc, 0.2),
        "top of a hop": with_body(legs(0.9, 0.5), 0.28),
        "landing": with_body(legs(0.9 * arc, 0.5 * arc), 0.28 * arc, -0.2),
        "in the air": with_body(legs(0.9, 0.5), 0.0, 0.18),
        "crouch": with_body(legs(0.0, 0.0, 0.5), -0.03),
        "seated": with_body(legs(0.0, -0.12), 0.0, 0.12),
        "look down": {p("HeadPivot"): (-0.41, 0, 0)},
        "look up": {p("HeadPivot"): (0.41, 0, 0)},
    }


# Model units the code lifts a seated flyer, crawler or hopper, so it rests
# on the seat where a seated figure does (`gardenAvatarSeatLift`).
SEAT_LIFT = 0.2


def kind_check(kit, prefix, kind, body, legs, feet, joints, head=None, wings=None,
               glints=("EyeGlint_L", "EyeGlint_R")):
    """Size, triangles, thickness and every motion extreme of a flyer, a
    crawler or a hopper. For a flyer, `legs` are the wing nodes (each must
    stay rooted in the body: LEG GAP otherwise) and `feet` the lowest nodes
    (the hover height shows as "foot"); for a crawler or a hopper, the leg
    nodes and the feet that stand on the ground."""
    n = prefix
    kit.size_report(prefix, KIND_REFERENCE[kind], scale=SCALE)
    kit.triangle_report(prefix, BUDGET)
    kit.thickness_report(prefix, SCALE, floors=dict.fromkeys((n + g for g in glints), kit.GLINT_MINIMUM))
    print("      joints-in: " + ", ".join(f"{a}/{b}" for a, b in joints))
    motion = {"flyer": lambda: flyer_poses(prefix, wings), "crawler": lambda: crawler_poses(prefix),
              "hopper": lambda: hopper_poses(prefix)}[kind]()
    kit.procedural_report(n + body, n + head if head else None, [n + leg for leg in legs], [n + f for f in feet], [],
                          motion, joints=[(n + a, n + b) for a, b in joints])

