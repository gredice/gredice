"""Winter animals: the rig, palette, face and checks the eight species share.

Each species has its own design module run by `party-animals.py`
(`winterfox.py`, `winterstoat.py`, `winterroedeer.py`, `winterreindeer.py`,
`winterrobin.py`, `winterowl.py`, `winterwoodpecker.py`, `winterpenguin.py`),
built from the animal kit (`kit.py`). The modules are `FROM_SCRATCH`: the
.blend is output only, so every run builds the whole rig in an empty file.

Rig (`entities/winterRig.ts` poses it in code; there are no clips): every
joint is a mesh node named `<Species>_<Joint>` whose origin is its pivot.
`Body` is the root, `Head`, the legs, wings and tail hang from it, and the
ears and eyes hang from the head. Each eye has a child `Glint<side>` node
that holds only the glint, so it stays under 60 triangles and the model LOD
leaves it whole. The code blinks by squashing the eye nodes along the up
axis and hides the glints while an eye is shut.

Design space is the rest pose: Blender world units, +Z up, feet on z = 0,
facing -Y (glTF +Z), L nodes on +X.

One vertex-coloured mesh per joint and two shared materials: the fur
(`Material.Winter.Coat`, roughness 0.8) and the glossy eyes and glints
(`Material.Winter.Eyes`, 0.35). A face's colour key becomes its vertex
colour: the albedo of the on-screen colour in `COLOURS`, or of a role in
`party_style` (the holiday red and gold of collars, scarves and bells).
Hooves, beaks, antlers and feet are in the fur material too: they are part
of a joint's one mesh, and a second material there would split the node
the rig poses. Built at the 0.55 of the kit's other horns and hooves they
looked the same at garden size, and the fur beside them gained a sheen.
"""

import math

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

SIDES = (("L", 1.0), ("R", -1.0))  # L nodes are on +X

# On-screen colours (GAME_ART.md, "Animals", "Colour and materials"), then
# the coats the species share. A module passes its own extra colours.
COLOURS = {
    "cream": "#f2e0c0",
    "white": "#f2ddbe",
    "white_shade": "#e8d4b5",
    "brown": "#c46c3a",
    "slate": "#73708f",
    "pink": "#f59a92",  # inner ear and blush
    "horn": "#efbd62",
    "hoof": "#8e6f80",
    "ink": "#5c4590",
    "glint": "#fff4dc",
    "tan": "#e39c44",  # the dog's fur
    "orange": "#ee6c2b",  # the fox's coat and the robin's breast
    "beak": "#f08a2c",  # the chicken's beak and feet
}
MATERIALS = (("Coat", 0.8), ("Eyes", 0.35))
LOD_MIN_TRIANGLES = 60  # scene/modelLodGeometries.ts leaves smaller meshes whole
FOOTPRINT = 0.45  # half the 0.9 hitbox of a winter animal


class Rig:
    """The joints of one animal: a `kit.Part` and a pivot per mesh node."""

    def __init__(self, kit, party_style, species, colours=None):
        self.kit = kit
        self.style = party_style
        self.species = species
        self.prefix = species + "_"
        self.colours = {**COLOURS, **(colours or {})}
        self.parts = {}
        self.pivots = {}
        self.parents = {}
        self.gloss = set()
        self.body = self.joint("Body", (0.0, 0.0, 0.0), None)

    def joint(self, name, pivot=None, parent="Body", gloss=False):
        """A new mesh node under `parent`. `pivot` (design space) may be
        set later with `place`, for a node whose origin a builder finds
        (an eye's centre)."""
        if name in self.parts:
            raise RuntimeError(f"{self.prefix}{name} exists already")
        self.parts[name] = self.kit.Part(self.prefix + name)
        self.parents[name] = parent
        if pivot is not None:
            self.pivots[name] = Vector(pivot)
        if gloss:
            self.gloss.add(name)
        return self.parts[name]

    def place(self, name, pivot):
        self.pivots[name] = Vector(pivot)

    def frame(self, name):
        """The joint's pivot as a design-space matrix, for the kit's limb
        builders (`pivot_leg`, `pivot_foot`)."""
        return Matrix.Translation(self.pivots[name])

    def surface(self, *names):
        """One ray target of one or more joints, for details laid on them."""
        merged = self.kit.Part()
        for name in names:
            merged.extend(self.parts[name])
        return self.kit.Surface(merged)

    def albedo(self, key):
        if key in self.colours:
            return self.style.screen_to_albedo(self.colours[key])
        return self.style.seasonal_role_albedo(key)[0]

    def finish(self):
        """Write every joint as a mesh node of an empty file."""
        kit, style = self.kit, self.style
        if any(o.name.startswith(self.prefix) for o in bpy.data.objects):
            raise RuntimeError(f"{self.species}: the file is not empty; the build starts from nothing")
        materials = {}
        for suffix, roughness in MATERIALS:
            material = bpy.data.materials.new("Material.Winter." + suffix)
            shader = style.principled(material)
            style.set_surface(material, roughness)
            colour = material.node_tree.nodes.new("ShaderNodeVertexColor")
            colour.layer_name = "Color"
            material.node_tree.links.new(colour.outputs["Color"], shader.inputs["Base Color"])
            materials[suffix] = material
        objects = {}
        for name, part in self.parts.items():
            if not part.verts:
                raise RuntimeError(f"{part.name} has no geometry")
            if name not in self.pivots:
                raise RuntimeError(f"{part.name} has no pivot")
            pivot = self.pivots[name]
            shades = [(*self.albedo(key), 1.0) for key in part.materials]
            mesh = bpy.data.meshes.new(part.name)
            bm = bmesh.new()
            layer = bm.loops.layers.float_color.new("Color")
            verts = [bm.verts.new(v - pivot) for v in part.verts]
            for face, slot in part.faces:
                try:
                    f = bm.faces.new([verts[i] for i in face])
                except ValueError:
                    continue
                f.smooth = True
                for loop in f.loops:
                    loop[layer] = shades[slot]
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
            bm.normal_update()
            bm.to_mesh(mesh)
            bm.free()
            mesh.materials.append(materials["Eyes" if name in self.gloss else "Coat"])
            mesh.color_attributes.active_color = mesh.color_attributes["Color"]
            mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
            obj = bpy.data.objects.new(part.name, mesh)
            bpy.context.scene.collection.objects.link(obj)
            parent = self.parents[name]
            if parent:
                obj.parent = objects[parent]
                obj.location = pivot - self.pivots[parent]
            else:
                obj.location = pivot
            objects[name] = obj
            kit.REBUILT.add(obj.name)
        bpy.context.view_layer.update()
        coords = [v for part in self.parts.values() for v in part.verts]
        lowest = min(v.z for v in coords)
        reach = max(max(abs(v.x), abs(v.y)) for v in coords)
        if abs(lowest) > 1e-5:
            raise RuntimeError(f"{self.species}: the lowest point is at z {lowest:+.5f}, not on the ground")
        if reach > FOOTPRINT:
            raise RuntimeError(f"{self.species}: reaches {reach:.4f} from the middle, past the {FOOTPRINT} footprint")
        return objects


# ------------------------------------------------------------------ builders
def egg(kit, part, role, centre, radii, rot=(0.0, 0.0, 0.0), res=4, **options):
    """`kit.blob` turned by the Euler angles `rot` about its centre."""
    frame = Matrix.Translation(Vector(centre)) @ Euler(rot).to_matrix().to_4x4()
    return kit.blob(part, role, centre, *radii, frame=frame, res=res, **options)


def outside(core, at, sx=1.0, distance=0.5):
    """A point outside the head on the line from `core` through `at`. A pad
    cast from there lands on whatever is on top (a face decal), where one
    cast from `core` lands on the skull under it."""
    core, at = Vector((sx * core[0], core[1], core[2])), Vector((sx * at[0], at[1], at[2]))
    return at + (at - core).normalized() * distance


def eyes(rig, surface, core, at, height, width, glint, head="Head", role="ink", pupil=None, dome=0.02,
         segments=14, glint_segments=9, glint_raise=0.17, glint_side=0.12, on_top=False):
    """Both eyes as `kit.eye` pads on `surface` (the head, with whatever
    marking the eyes lie on), each in its own `Eye<side>` joint whose pivot
    is the eye's centre, with the glint alone in a child `Glint<side>`
    joint. `at` is the left eye's target; the right eye mirrors it. `pupil`
    is (role, height fraction, width fraction, raise fraction) for an ink
    pupil on a coloured iris (`role` is then the iris). `on_top` casts the
    eye from outside the head, for an eye that lies on a face decal.
    Returns the left eye's centre and normal."""
    kit = rig.kit
    out = None
    for suffix, sx in SIDES:
        eye = rig.joint("Eye" + suffix, None, head, gloss=True)
        shine = rig.joint("Glint" + suffix, None, "Eye" + suffix, gloss=True)
        target = Vector((sx * at[0], at[1], at[2]))
        spec = (eye, pupil[0], pupil[1], pupil[2], pupil[3]) if pupil else None
        origin = outside(core, at, sx) if on_top else Vector((sx * core[0], core[1], core[2]))
        centre, normal = kit.eye(eye, shine, surface, origin, target, height,
                                 width, role, "glint", glint_size=glint, dome=dome, segments=segments, pupil=spec,
                                 glint_segments=glint_segments, glint_raise=glint_raise, glint_side=glint_side)
        rig.place("Eye" + suffix, centre)
        rig.place("Glint" + suffix, sum(shine.verts, Vector()) / len(shine.verts))
        out = out or (centre, normal)
    return out


def blush(rig, part, surface, core, at, height, width, role="pink", segments=10, on_top=False):
    """A blush oval below and outside each eye (`at` is the left one);
    `on_top` as for `eyes`."""
    for _, sx in SIDES:
        origin = outside(core, at, sx) if on_top else Vector((sx * core[0], core[1], core[2]))
        rig.kit.blush(part, role, surface, origin, Vector((sx * at[0], at[1], at[2])), height, width,
                      segments=segments)


def hull(kit, surfaces, origin, axis, half, rows=8, segments=32):
    """A guide tube round several overlapping forms (a head on a body): for
    `kit.band_decal`, which casts from the axis and would stop at the first
    surface. Every ring point is the farthest hit among `surfaces`."""
    o, ax = Vector(origin), Vector(axis).normalized()
    e1 = ax.orthogonal().normalized()
    e2 = ax.cross(e1).normalized()
    part = kit.Part()
    verts, faces = [], []
    for r in range(rows + 1):
        start = o + ax * (half * (2.0 * r / rows - 1.0))
        for j in range(segments):
            a = 2 * math.pi * j / segments
            d = e1 * math.cos(a) + e2 * math.sin(a)
            reach = 0.0
            for surface in surfaces:
                # walk out through every layer of this surface
                at = start
                for _ in range(6):
                    hit, _ = surface.hit(at, d)
                    if hit is None:
                        break
                    reach = max(reach, (hit - start).length)
                    at = hit + d * 1e-4
            verts.append(start + d * reach)
    for r in range(rows):
        for j in range(segments):
            a, b = r * segments + j, r * segments + (j + 1) % segments
            faces.append([a, b, b + segments, a + segments])
    part.add(verts, faces, "guide")
    return part


def toe_sections(scale, reach):
    """`sections` for `kit.paw_profile`, like `kit.PAW_TOE`: the sole is
    `scale` times as long as it is wide and reaches `reach` forward, and
    the top ring stays round on the leg."""
    return [(1.0, 1.0 + (scale - 1.0) * f, -reach * f) for f in (1.0, 1.0, 0.87, 0.6, 0.3, 0.1, 0.0)]


def paw(rig, name, coat, sock, radius, top_radius, foot_radius, foot_height, bottom=0.052, toe=(1.18, 0.03),
        segments=10):
    """A leg and a mitten paw in the joint's own frame (`kit.pivot_leg`,
    `kit.pivot_foot` with `paw_profile`): the top sphere is centred on the
    hip pivot, the paw is revolved about the leg and reaches a toe forward
    (`toe`: sole length to width, forward reach)."""
    kit, part, pivot = rig.kit, rig.parts[name], rig.frame(name)
    hip = rig.pivots[name].z
    kit.pivot_leg(part, coat, pivot, radius, hip - bottom, arc=1, top_radius=top_radius, segments=segments)
    neck = radius + (top_radius - radius) * (foot_height - bottom) / (hip - bottom)
    kit.pivot_foot(part, sock, pivot, 0.0, -hip, kit.paw_profile(foot_radius, foot_height, neck),
                   segments=segments, sections=toe_sections(*toe))


def hoof(rig, name, coat, radius, top_radius, hoof_radius, hoof_height, bottom=0.052, bevel=0.02):
    """A leg on a chunky hoof (`kit.hoof_profile` with `HOOF_RINGS`)."""
    kit, part, pivot = rig.kit, rig.parts[name], rig.frame(name)
    hip = rig.pivots[name].z
    kit.pivot_leg(part, coat, pivot, radius, hip - bottom, arc=1, top_radius=top_radius)
    neck = radius + (top_radius - radius) * (hoof_height - bottom) / (hip - bottom)
    kit.pivot_foot_rings(part, "hoof", pivot, 0.0, -hip, kit.hoof_profile(hoof_radius, hoof_height, neck, bevel),
                         kit.HOOF_RINGS)


def bird_foot(rig, name, role, leg_radius, radius, height, reach, spread=1.0, lobes=0.0, leg_role=None, segments=10):
    """A bird's short leg and foot in the leg joint's frame.

    The leg is a stub from the pivot inside the body. The foot is revolved
    about it (`kit.pivot_foot`): a low pad whose sole reaches `reach`
    forward of the leg and is `spread` times as wide as it is at the heel.
    `lobes` scallops the front into three toes, for a foot big enough to
    keep every toe 0.03 game units wide."""
    kit, part, pivot = rig.kit, rig.parts[name], rig.frame(name)
    hip = rig.pivots[name].z
    bottom = max(height * 0.6, leg_radius + 0.006)  # the leg's end stays inside the foot
    kit.pivot_leg(part, leg_role or role, pivot, leg_radius, hip - bottom, arc=1, segments=segments)
    profile = [(0.0, 0.0), (radius * 0.7, 0.0), (radius, height * 0.22), (radius * 0.96, height * 0.5),
               (radius * 0.8, height * 0.82), (leg_radius, height)]
    sections = []
    for k, (_, z) in enumerate(profile):
        f = max(0.0, 1.0 - z / height) ** 0.7  # the toes spread on the ground, the top stays round
        length = 1.0 + (reach / radius - 1.0) * f * 0.5
        sections.append((1.0 + (spread - 1.0) * f, length, -(length - 1.0) * radius))
    ids = kit.pivot_foot(part, role, pivot, 0.0, -hip, profile, segments=segments, sections=sections)
    if lobes:
        origin = rig.pivots[name]
        for i in ids:
            v = part.verts[i]
            dx, dy = v.x - origin.x, v.y - origin.y
            if dy < 0 and v.z < height * 0.6:
                a = math.atan2(dx, -dy)  # 0 straight ahead
                k = 1.0 - lobes * (0.5 - 0.5 * math.cos(3.0 * a)) * min(1.0, -dy / radius)
                part.verts[i] = Vector((origin.x + dx * k, origin.y + dy * k, v.z))


def fan(kit, part, role, root, tip, normal, width, thickness, root_width=0.55, widest=0.6, segments=14):
    """A short tail fan: one `kit.wing_panel` from inside the rump."""
    return kit.wing_panel(part, role, root, tip, normal, width, thickness, root_width=root_width, widest=widest,
                          segments=segments)


def stripe(kit, part, role, surface, at, normal, along, half_length, half_width, height=0.008, segments=12,
           square=0.0):
    """A flat bar or oval marking on a wing or body: a long `kit.pad` laid
    on the face of `surface` that looks along `normal` at the point `at`.
    `square` (0 to 1) pushes the oval's corners out towards a bar with
    square ends."""
    at, normal = Vector(at), Vector(normal).normalized()
    power = 2.0 + 4.0 * square

    def outline(angle):
        return (abs(math.cos(angle)) ** power + abs(math.sin(angle)) ** power) ** (-1.0 / power)

    return kit.pad(part, role, surface, at - normal * 0.3, at + normal * 0.3, half_length, half_width, height,
                   u_hint=along, rim=0.008, segments=segments, rings=(0.0, 0.75, 1.0), lift=(1.0, 0.8, None),
                   project="parallel", outline=outline if square else None)


# ------------------------------------------------------------------ poses
# The stoat's bound: `stoatBound` and `stoatPairPose` in entities/winterWalk.ts.
STOAT_STRIDE, STOAT_STANCE = 0.25, 0.33  # a bound's length, and the share of it a pair stays planted
STOAT_LEG, STOAT_SOLE = 0.083, 0.012  # hip height, and how far the sole's middle is ahead of the hip
STOAT_SOLE_HALF = 0.0204  # half the length of the flat sole, whose ends the paw rolls over
STOAT_RIM_HALF, STOAT_RIM_HEIGHT = 0.031, 0.0058  # the rounded rim above the flat sole reaches further out
STOAT_SWING_LIFT = 0.018  # how high a paw swings; the stub legs cannot fold, so more shows their tops through the back
STOAT_FRONT_CONTACT_OFFSET = -0.014  # forepaw contact sits back under the chest in motion
STOAT_SETTLE = (0.024, 0.03)  # how far its body sinks and slides forward when it tucks in
PENGUIN_DIVE_FEET = 0.045  # how far the penguin trails its feet back at full dive


def yxz(x, y, z):
    """three.js Euler 'YXZ' angles as the 'XYZ' angles `kit.apply_pose`
    adds to a node at rest (the winter rig's rest rotations are zero)."""
    e = Euler((x, y, z), "ZXY").to_matrix().to_euler("ZYX")
    return (e.x, e.y, e.z)


def _merge(*poses):
    out = {}
    for pose in poses:
        for node, spec in pose.items():
            if not isinstance(spec, dict):
                spec = {"rot": spec}
            have = out.setdefault(node, {})
            for key, value in spec.items():
                if key == "scale":
                    have[key] = tuple(a * b for a, b in zip(have.get(key, (1.0, 1.0, 1.0)), value))
                else:
                    have[key] = tuple(a + b for a, b in zip(have.get(key, (0.0, 0.0, 0.0)), value))
    return out


def _ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3.0 - 2.0 * x)


def stoat_bound(prefix, phase, sway=1.0):
    """The stoat at `phase` (0 to 1) of a bound on a straight run at full
    strength, as `walkStoat` and `poseStoatPaw` place it: the front pair
    lands at phase 0 and the hind pair half a bound later. A planted pair
    stays where it landed while the body passes over it, rolling from heel
    to toe over the ends of its sole; both pairs lean toward their hips and
    follow the body's rise between contacts. `sway`
    is the sign of the head's nod and the tail's flick."""
    n = prefix
    beat = phase % 0.5
    if beat < STOAT_STANCE:
        body = -0.008 * math.sin(math.pi * beat / STOAT_STANCE) ** 2
    else:
        body = 0.018 * math.sin(math.pi * (beat - STOAT_STANCE) / (0.5 - STOAT_STANCE)) ** 2
    flight_lift = max(0.0, body)

    def pair(cycle, contact_offset):
        swing = max(0.0, (cycle - STOAT_STANCE) / (1.0 - STOAT_STANCE))
        arc = math.sin(math.pi * swing) ** 2
        # fore-aft reach relative to the center of the pair's stance
        ahead = STOAT_STRIDE * (_ease(swing) - (cycle - STOAT_STANCE / 2))
        lean = -math.atan2(ahead, STOAT_LEG)
        pitch = lean + 0.45 * math.sin(2 * math.pi * swing) * arc
        roll = math.copysign(STOAT_SOLE_HALF * (1.0 - math.cos(pitch)), pitch)
        sole = STOAT_SOLE * math.cos(pitch) - STOAT_LEG * math.sin(pitch) - roll
        tilt = abs(math.sin(pitch))
        lift = max(STOAT_SWING_LIFT * arc + flight_lift, STOAT_SOLE_HALF * tilt,
                   STOAT_RIM_HALF * tilt - STOAT_RIM_HEIGHT * math.cos(pitch))
        hip = STOAT_LEG * (math.cos(pitch) - 1) + STOAT_SOLE * math.sin(pitch)
        return {"pos": (0.0,
                        lift - body + hip,
                        ahead + contact_offset - (sole - STOAT_SOLE)),
                "rot": (pitch, 0, 0)}

    front = pair(phase % 1.0, STOAT_FRONT_CONTACT_OFFSET)
    hind = pair((phase + 0.5) % 1.0, 0.0)
    return {n + "Body": {"pos": (0.0, body, 0.0)},
            n + "LegFL": front, n + "LegFR": front, n + "LegBL": hind, n + "LegBR": hind,
            n + "Head": (0.05 + 0.06 * sway + 0.043, 0.035, 0),
            n + "Tail": (0.12 * sway, 0.045, 0)}


def stoat_poses(prefix):
    """Extremes of the stoat's branch of `createWinterRig().pose`: it stands
    looking up, settles beside cover with its soles planted, and bounds."""
    n = prefix
    sink, slide = STOAT_SETTLE

    def settle(rest):
        pose = {n + "Body": {"pos": (0.0, -sink * rest, slide * rest)}}
        for leg in ("LegFL", "LegFR", "LegBL", "LegBR"):
            pose[n + leg] = {"pos": (0.0, sink * rest, -slide * rest)}
        return pose

    def head(rest, sniff, turn):
        return {n + "Head": {"pos": (0.0, 0.007 - 0.016 * rest, 0.0),
                             "rot": (-0.11 + 0.26 * rest + sniff, turn, 0)}}

    def tail(rest, flick):
        return {n + "Tail": (0.18 * rest, flick + 0.42 * rest, 0)}

    poses = {
        "stand": _merge(head(0.0, 0.0, 0.0)),
        "look +": _merge(head(0.0, 0.043, 0.19), tail(0.0, 0.11)),
        "look -": _merge(head(0.0, -0.043, -0.19), tail(0.0, -0.11)),
        "ear twitch": _merge(head(0.0, 0.0, 0.0), {n + "EarL": (0, 0, 0.25), n + "EarR": (0, 0, -0.1)}),
        "half tuck": _merge(settle(0.5), head(0.5, 0.043, 0.19), tail(0.5, 0.11)),
        "tuck": _merge(settle(1.0), head(1.0, 0.043, 0.19), tail(1.0, 0.11)),
    }
    half = STOAT_STANCE / 2
    flight = (STOAT_STANCE + 0.5) / 2
    for label, phase, sway in (
            ("front lands", 0.0, 1.0), ("front planted", half, -1.0), ("front pushes off", STOAT_STANCE, 1.0),
            ("flight to hind", flight, -1.0), ("hind lands", 0.5, 1.0), ("hind planted", 0.5 + half, -1.0),
            ("hind pushes off", 0.5 + STOAT_STANCE, 1.0), ("flight to front", 0.5 + flight, -1.0)):
        poses["bound: " + label] = stoat_bound(n, phase, sway)

    def limbs(front, hind):
        return {n + "LegFL": (front, 0, 0), n + "LegFR": (front, 0, 0), n + "LegBL": (hind, 0, 0),
                n + "LegBR": (hind, 0, 0)}

    # The acts of winterActPoses.ts. The whole body tips on a carrier there,
    # so only what turns against the body is an extreme here.
    for label, turn in (("+", 0.94), ("-", -0.94)):
        poses["upright " + label] = _merge(limbs(0.55, 1.12), {
            n + "Head": {"rot": yxz(0.95, turn, 0)}, n + "Tail": (1.02, 0, 0)})
        poses["war dance " + label] = _merge(limbs(-0.7, 0.7), {
            n + "Head": {"rot": yxz(-0.45, 0.63 * turn, 0)}, n + "Tail": (0.7, 0, 0)})
    poses["burrow"] = limbs(0.5, 0.5)
    return poses


def woodland_poses(prefix, kind):
    """Extremes of `createWinterRig().pose` for the four-legged species, as
    three.js node-local offsets on the rest pose (`kit.apply_pose`). `kind`
    is "fox", "stoat", "roe" or "reindeer". Keep in step with winterRig.ts
    and winterActPoses.ts (and, for the stoat, the bound in winterWalk.ts).
    The acts tip the whole body on a carrier, so only what turns against the
    body is an extreme here."""
    n = prefix
    if kind == "stoat":
        return stoat_poses(n)
    deer = kind in ("roe", "reindeer")
    reach = 0.36 if deer else 0.52
    drop = {"fox": 0.012, "roe": 0.012, "reindeer": 0.005}[kind]

    def legs(fl, fr, bl, br, body=0.0):
        return {n + "LegFL": (fl, 0, 0), n + "LegFR": (fr, 0, 0), n + "LegBL": (bl, 0, 0), n + "LegBR": (br, 0, 0),
                n + "Body": {"pos": (0.0, body, 0.0)}}

    def walk(s):
        w = reach * s
        return legs(w, -w, -w, w, -drop * s * s)

    def step(sign):
        lifted = ("LegFL", "LegBR") if sign > 0 else ("LegFR", "LegBL")
        return {n + leg: {"pos": (0.0, 0.04, 0.0)} for leg in lifted}

    fold = legs(1.1, 1.1, -1.08, -1.08, -0.061)
    poses = {
        "rest": {},
        "walk +": walk(1.0),
        "walk -": walk(-1.0),
        "step +": step(1.0),
        "step -": step(-1.0),
        "bound": legs(-0.8, -0.8, 0.78, 0.78),
        "sniff +": {n + "Head": (0.043, 0.19, 0)},
        "sniff -": {n + "Head": (-0.043, -0.19, 0)},
        "tail +": {n + "Tail": (0, 0.11, 0)},
        "tail -": {n + "Tail": (0, -0.11, 0)},
        "ear twitch": {n + "EarL": (0, 0, 0.25), n + "EarR": (0, 0, -0.1)},
    }
    if kind == "fox":
        # asleep: the face tipped up with a cheek on the white brush tip,
        # which bends in under the chin at the colour seam. The fox curls
        # to the side the camera looks from: `side` is 1 for its left, -1
        # for its right and 0 halfway through turning over, with its head
        # lifted and the brush over its back. The brush sweeps left at
        # rest, so the right curl has its own brush angles: they are not
        # the left ones with the signs turned.
        def curl(side):
            right, settled = (1.0 - side) / 2.0, side * side

            def mix(left, other):
                return left + (other - left) * right

            return _merge(fold, {
                n + "Head": {"pos": (0.01 * side, -0.135 * (0.35 + 0.65 * settled), -0.02),
                             "rot": yxz(-0.8 * settled + 0.043, 1.45 * side, 0.4 * side)},
                n + "Tail": {"rot": yxz(mix(0.0, -0.65), mix(-0.84, 0.725), mix(-0.68, 2.8))},
                n + "TailTip": {"rot": yxz(mix(0.0, 0.66), mix(-0.72, -0.15), mix(0.0, 0.17))},
                n + "EarL": (0, 0, -0.08 + 0.25), n + "EarR": (0, 0, 0.08 + 0.1),
            })

        poses["sit +"] = _merge(legs(0.36, 0.36, -0.95, -0.95), {n + "Head": (0.34, 0, 0.36), n + "Tail": (0, 0.4, 0)})
        poses["sit -"] = _merge(legs(0.36, 0.36, -0.95, -0.95), {n + "Head": (0.34, 0, -0.36), n + "Tail": (0, -0.36, 0)})
        poses["stretch"] = _merge(legs(-1.52, -1.52, -0.3, -0.3), {n + "Head": (-0.54, 0, 0), n + "Tail": (0.5, 0, 0)})
        poses["crouch"] = legs(1.0, 1.0, -1.0, -1.0, -0.05)
        poses["leap"] = _merge(legs(-0.75, -0.75, 0.88, 0.32), {n + "Tail": (0.35, 0.49, 0)})
        poses["trail +"] = {n + "Head": {"rot": yxz(0.66, 0.34, 0)}}
        poses["trail -"] = {n + "Head": {"rot": yxz(0.66, -0.34, 0)}}
        poses["curl"] = curl(1.0)
        poses["curl right"] = curl(-1.0)
        poses["turning over"] = curl(0.0)
    elif kind == "roe":
        poses["alert"] = {n + "Head": (-0.19 - 0.043, 0.19, 0), n + "EarL": (0, 0, 0.49 + 0.25),
                          n + "EarR": (0, 0, -0.49 - 0.1)}
        for label, turn in (("+", 1.0), ("-", -1.0)):
            poses["listen " + label] = {
                n + "Head": {"rot": yxz(-0.24, 0.5 * turn, 0)}, n + "LegFR": {"pos": (0.0, 0.05, 0.0), "rot": (-0.62, 0, 0)},
                n + "EarL": {"rot": yxz(0, 0.45 * turn, 0.67)}, n + "EarR": {"rot": yxz(0, 0.45 * turn, -0.52)}}
        poses["pronk"] = _merge(legs(-0.3, -0.3, 0.34, 0.34), {n + "Head": (-0.18, 0, 0), n + "Tail": (0.75, 0, 0)})
    else:
        poses["bow"] = {n + "Head": (0.62 + 0.09 + 0.043, 0, 0)}
        poses["scrape"] = {n + "Head": (0.54, 0, 0), n + "LegFR": {"pos": (0.0, 0.06, 0.0), "rot": (-0.82, 0, 0)}}
        poses["rear up"] = _merge(legs(-0.85, -0.25, 0.46, 0.46), {n + "Head": (0.24, 0, 0), n + "Tail": (0.4, 0, 0)})
        for label, turn in (("+", 1.0), ("-", -1.0)):
            poses["shake " + label] = {n + "Head": {"rot": yxz(0.16, 0.29 * turn, 0.3 * turn)},
                                       n + "EarL": (0, 0, 0.1 + 0.55 * turn), n + "EarR": (0, 0, 0.54 * turn)}
    if deer:
        poses["graze"] = _merge(legs(-1.3, 0.6, -0.35, -0.35), {
            n + "Head": {"pos": (0.0, 0.0, 0.02), "rot": (1.07, 0, 0)}, n + "EarL": (0, 0, 0.37), n + "EarR": (0, 0, -0.29)})
        poses["lie"] = _merge(legs(1.22, 1.22, -1.22, -1.22, 0.0), {n + "Head": (0.36, 0.08, 0.04)})
    return poses


def bird_poses(prefix, kind):
    """Extremes of `createWinterRig().pose` for the birds: "robin", "owl",
    "woodpecker" or "penguin". Keep in step with winterRig.ts and
    winterActPoses.ts."""
    n = prefix
    flutter = 1.5 if kind == "owl" else 1.82
    poses = {
        "rest": {},
        "sniff +": {n + "Head": (0.043, 0.19, 0), n + "WingL": (0, 0, 0.005), n + "WingR": (0, 0, -0.005)},
        "sniff -": {n + "Head": (-0.043, -0.19, 0)},
        "flight": {n + "WingL": (0, 0, flutter), n + "WingR": (0, 0, -flutter), n + "LegFL": (0.91, 0, 0),
                   n + "LegFR": (0.91, 0, 0)},
    }
    if kind == "owl":
        poses["gaze +"] = {n + "Head": (0.043, 1.36, 0)}
        poses["gaze -"] = {n + "Head": (-0.043, -1.36, 0)}
    elif kind == "woodpecker":
        climb = {n + "LegFL": (-0.6, 0, 0), n + "LegFR": (-0.6, 0, 0), n + "Tail": (-1.12, 0, 0)}
        poses["tap back"] = {n + "Head": (-0.42, 0, 0)}
        poses["tap hit"] = {n + "Head": (0.11, 0, 0)}
        poses["climb back"] = _merge(climb, {n + "Head": {"pos": (0.0, 0.0, -0.04), "rot": (-0.42, 0, 0)}})
        poses["climb hit"] = _merge(climb, {n + "Head": (0.11, 0, 0)})
    elif kind == "penguin":
        del poses["flight"]
        poses["waddle L"] = {n + "LegFL": {"pos": (0.0, 0.038, 0.0)}, n + "WingL": (0, 0, 0.44),
                             n + "WingR": (0, 0, -0.44)}
        poses["waddle R"] = {n + "LegFR": {"pos": (0.0, 0.038, 0.0)}, n + "WingL": (0, 0, 0.12),
                             n + "WingR": (0, 0, -0.12)}
        poses["dive"] = {n + "WingL": (0, 0, 1.22), n + "WingR": (0, 0, -1.22), n + "Head": (-0.9, 0, 0),
                         n + "LegFL": {"pos": (0.0, 0.0, -PENGUIN_DIVE_FEET)},
                         n + "LegFR": {"pos": (0.0, 0.0, -PENGUIN_DIVE_FEET)}}
    else:
        poses["tilt +"] = {n + "Head": (0.043, 0.19, 0.21), n + "Tail": (0.17, 0, 0)}
        poses["tilt -"] = {n + "Head": (-0.043, -0.19, -0.21), n + "Tail": (-0.17, 0, 0)}

    def wings(left, right):
        return {n + "WingL": (0, 0, left), n + "WingR": (0, 0, -right)}

    # The acts of winterActPoses.ts.
    feet = {n + "LegFL": (-0.52, 0, 0), n + "LegFR": (-0.52, 0, 0)}
    if kind != "robin":
        poses["preen"] = _merge(wings(0.68 if kind == "penguin" else 0.25, 0.05),
                                {n + "Head": {"rot": yxz(0.5, 1.15, 0)}})
    if kind in ("robin", "woodpecker"):
        poses["peck"] = _merge(feet, {n + "Head": (0.69, 0, 0), n + "Tail": (0.42 if kind == "robin" else 0.3, 0, 0)})
    if kind == "robin":
        poses["sing"] = {n + "Head": (-0.6, 0.1, 0.28), n + "Tail": (0.38, 0, 0)}
        poses["fluff"] = _merge(wings(0.29, 0.29), {n + "Head": {"pos": (0.0, -0.02, 0.0), "rot": (0, 0, 0.37)}})
    elif kind == "owl":
        poses["hunt"] = _merge(wings(0.9, 0.9), {n + "LegFL": (-0.16, 0, 0), n + "LegFR": (-0.16, 0, 0),
                                                 n + "Head": {"rot": yxz(0.54, 0.83, 0)}})
        poses["stretch L"] = _merge(wings(1.61, 0.0), {n + "Head": (0, -0.55, 0)})
        poses["stretch R"] = _merge(wings(0.0, 1.61), {n + "Head": (0, 0.55, 0)})
        poses["bob"] = {n + "Head": {"pos": (0.045, -0.03, 0.0)}}
    elif kind == "woodpecker":
        poses["listen"] = {n + "Head": {"rot": yxz(-0.14, 0.49, 0.42)}}
    else:
        poses["flap"] = _merge(wings(1.99, 1.99), {n + "Head": (-0.36, 0, 0)})
        poses["wave"] = _merge(wings(2.81, 0.44), {n + "Head": (-0.08, 0, -0.14)})
    return poses


# ------------------------------------------------------------------ checks
def _triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def glint_report(kit, prefix, scale):
    """Each glint node against the model LOD's floor, and each glint
    against its eye: seen straight down the eye, every glint vertex must
    lie inside the eye's visible outline (the eye's rim ring is tucked
    under the head, so the outline is taken 8% inside it). On an eye
    with an iris the outline is the pupil's."""
    out = []
    for suffix, _ in SIDES:
        eye = bpy.data.objects[prefix + "Eye" + suffix]
        glint = bpy.data.objects[prefix + "Glint" + suffix]
        tris = _triangles(glint)
        text = f"Glint{suffix} {tris} triangles" + (" <-- SIMPLIFIED BY THE MODEL LOD" if tris >= LOD_MIN_TRIANGLES
                                                    else "")
        normal = Vector()
        for poly in eye.data.polygons:
            normal += poly.normal * poly.area
        normal.normalize()
        up = Vector((0.0, 0.0, 1.0)) - normal * normal.z
        up.normalize()
        side = normal.cross(up)
        centre = eye.matrix_world.translation
        bm = bmesh.new()
        bm.from_mesh(eye.data)
        rim = []
        for edge in bm.edges:
            if edge.is_boundary:
                for v in edge.verts:
                    p = eye.matrix_world @ v.co - centre
                    rim.append((math.atan2(p.dot(side), p.dot(up)), math.hypot(p.dot(side), p.dot(up))))
        bm.free()
        margin = 1e9
        for v in glint.data.vertices:
            p = glint.matrix_world @ v.co - centre
            angle, radius = math.atan2(p.dot(side), p.dot(up)), math.hypot(p.dot(side), p.dot(up))
            # the innermost rim near this direction: the pupil's on an eye with an iris
            near = sorted(rim, key=lambda r: abs(math.atan2(math.sin(r[0] - angle), math.cos(r[0] - angle))))[:3]
            margin = min(margin, min(r for _, r in near) * 0.92 - radius)
        text += f", {margin * scale:+.4f} inside the eye" + ("" if margin >= 0 else " <-- GLINT OVER THE RIM")
        out.append(text)
    print(f"CHECK glints (the model LOD leaves under {LOD_MIN_TRIANGLES} triangles whole): " + "; ".join(out))


def core_objects(prefix, body, head):
    """The closed body and head forms as objects under their joints, for
    the proportion check only (never saved): markings and face parts are
    open shells or small, and would spoil the volumes."""
    made = []
    for name, part, joint in (("Check_BodyCore", body, "Body"), ("Check_HeadCore", head, "Head")):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata([tuple(v) for v in part.verts], [], [list(f) for f, _ in part.faces])
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.scene.collection.objects.link(obj)
        made.append(obj)
    bpy.context.view_layer.update()
    return made


def check(kit, prefix, scale, budget, reference, poses, body_core, head_core, legs, tails=(), joints=()):
    """The runner's report: size at the smallest runtime scale against the
    model this one replaced, proportions, triangles, thickness, the glints
    and every code pose. Node names are without the prefix."""
    n = prefix
    kit.size_report(prefix, reference, scale=scale)
    made = core_objects(prefix, body_core, head_core)
    kit.proportion_report("Check_BodyCore", ["Check_HeadCore"])
    for obj in made:
        mesh = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
    kit.triangle_report(prefix, budget)
    kit.thickness_report(prefix, scale, floors={n + "Glint" + s: kit.GLINT_MINIMUM for s, _ in SIDES})
    glint_report(kit, prefix, scale)
    feet = [n + leg for leg in legs]
    if joints:
        print("      joints-in: " + ", ".join(f"{a}/{b}" for a, b in joints))
    kit.procedural_report(n + "Body", n + "Head", feet, feet, [n + t for t in tails], poses,
                          joints=[(n + a, n + b) for a, b in joints])
