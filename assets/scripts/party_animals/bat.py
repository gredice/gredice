"""Bat: a round fuzzy party bat with big ears and soft violet wings.

The bat is animated only by GLB clips (Bat_Flap and Bat_Glide in flight,
Bat_Roost while it hides; entities/bats/Bats.tsx moves and banks the whole
group). The body, head and tail pivots and both wing root pivots sit at the
model origin with an identity rest. The elbow and hand pivots of each wing
sit on the elbow and the wrist (`set_wing_joints`, a rig change this module
owns; GAME_ART.md, "Rig contract"), with an identity rest rotation. The
.blend opens with Bat_Roost evaluated into the pivots, so the bat is
designed in the GLB rest (`rest_space`: every animated pivot unturned, at
its location), which is how it glides: Blender world, +Z up, facing -Y, its
L nodes on +X. Runtime scale 0.25 (batScale), so 0.03 game units is 0.12
model units: the membranes are 0.13 thick and every visible part but the
eye glints is at least 0.12 across; the glints need kit.GLINT_MINIMUM (0.02
game units, 0.08 model units).

Bat_Flap lifts a wing root from -0.66 to +1.01 rad about the body's long
axis through the origin. The old body sat 0.62 above the origin, so its
wings swung off the body in every flap; the body is centred on the wing
axis instead, and the arm panel is rooted along that axis inside the body,
so however far the clips turn it, its exit slot only slides round the round
body. Each wing is three membrane panels, one per segment: the arm panel on
the root pivot, the forearm panel on the elbow pivot and the hand panel on
the hand pivot. Deep violet bones run along the leading edge (upper arm,
forearm) and fan from the wrist to the three finger tips, and every joint is
a ball centred on its pivot (the bone caps), so the joints never open. The
elbow seam runs straight back from the elbow; the hand seam runs from the
wrist diagonally back to the trailing edge near the elbow, so the hand panel
holds the membrane behind the forearm out to the fifth finger and takes it
along when it folds: the swept hand leaves no bare forearm corner behind it.
Each seam overlaps by `LIP`, and the fold only turns the outer panel back
over the inner one, so no gap opens. `set_wing_clips` writes the elbow and
hand keys of Bat_Flap and Bat_Roost: the wing stays spread through the
downstroke and folds back at the elbow and the wrist on the upstroke, the
hand trailing down, which shortens the span by about a quarter; Bat_Glide
leaves the joints at rest, spread. The bat centre sits on the flight path
point (0.44 under the flight clearance).

Head and body are one soft egg (a smooth union of a big round head and a
smaller rump, so there is no waist, crease or seam from any side), and the
whole egg is the head node: the head pivot sits at the origin, on the wing
axis, and only nods 5 degrees in flight, so the egg nods with the face on
it while the wing roots, the tail membrane and the feet stay buried in it.
Bat_Body is a hidden nub. Big rounded ears with a pink lining pad that
follows their outline, big ink eyes with a round glint set high for the
camera above, pink blush and nose on a caramel muzzle, a small tail membrane
with cream feet, and soft violet wings with a flat top that rolls over a
round rim. The fur is a light warm cocoa so the bat still reads
against the blue-violet night it flies in.
"""

import math

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

PREFIX = "Bat_"
SCALE = 0.25  # batScale in entities/bats/Bats.tsx
BUDGET = 2000  # a small critter (GAME_ART "Budget and detail")
# The branch-point model (32f6305e9, before #5874) at its runtime scale 0.25, in the GLB rest pose:
# width x, length y, height z in game units (size_report compares at SCALE).
REFERENCE = (0.7181, 0.3508, 0.2853)
# Mesh nodes that hold the eye glints: their thickness floor is
# kit.GLINT_MINIMUM game units, not 0.03.
GLINT_NODES = ("Bat_EyeGlint_L", "Bat_EyeGlint_R")

M = {
    "fur": "Material.Bat.WarmCharcoal",
    "light": "Material.Bat.WarmBrown",
    "wing": "Material.Bat.WingMembrane",
    "wing2": "Material.Bat.WingMembraneLight",
    "pink": "Material.Bat.InnerEar",
    "claw": "Material.Bat.Claw",
    "eye": "Material.Bat.Eye",
    "glint": "Material.Bat.EyeGlint",
}

COLOURS = {
    M["fur"]: ("#c97f55", 0.8),  # warm cocoa fur, light enough to read at night
    M["light"]: ("#f0c47e", 0.8),  # caramel muzzle
    M["wing"]: ("#8c4cc8", 0.55),  # deep violet arm and finger bones
    M["wing2"]: ("#b06ae0", 0.55),  # soft violet membranes (wings and tail)
    M["pink"]: ("#f59a92", 0.55),
    M["claw"]: ("#f2d4ac", 0.5),  # warm cream: keeps 0.10 saturation under the cool night fill
    M["eye"]: ("#5c4590", 0.35),
    M["glint"]: ("#fff4dc", 0.35),
}

SIDES = (("L", 1.0), ("R", -1.0))  # the bat's L nodes are on +X

# One egg: a big round head (the face end) and a smaller rump, joined by a
# smooth union.
HEAD_C = Vector((0.0, -0.30, 0.10))
HEAD = dict(rx=0.42, ry=(0.36, 0.32), rz=(0.34, 0.38), ex=0.92, ey=0.95, ez=0.92)
RUMP_C = Vector((0.0, 0.06, -0.05))
# a full back: both raised wings meet over it at the top of a flap, inside the fur
RUMP = dict(rx=0.37, ry=(0.38, 0.37), rz=(0.34, 0.33), ex=0.92, ey=0.92, ez=(0.85, 0.92))
BLEND = 0.26  # smooth-union radius: fills the neck so head and rump read as one form
EGG_C = Vector((0.0, -0.12, 0.0))  # rays to the egg surface start here (inside both forms)
EGG_GUIDE = dict(rx=0.42, ry=(0.54, 0.55), rz=(0.40, 0.48))  # vertex spacing follows this ellipsoid
EGG_RES = 6

EYE_H, EYE_W = 0.30, 0.235  # about 40% of the head height: big from the game camera
GLINT = 0.093  # round: shows 0.02 game units (kit.GLINT_MINIMUM) across, 0.38 of the eye's width
GLINT_OFFSET = (0.05, 0.025)  # up, and toward the viewer's left: ink shows all round it

MEMBRANE = 0.13  # thickness, >= 0.12 model units
WING_TOP_RINGS = (0.55, 0.88)  # the top stays flat to 0.55 and rolls over a band to the rim
WING_BOTTOM_RINGS = ()  # the bottom, seen only on a raised far wing, closes in one fan
WING_CAP = 5.0
BONE_R = 0.066  # the stripe seen from above stays >= 0.12 model units (0.03 game units)
BONE_Z = 0.03  # bones stand this far above the membrane's mid-plane
BONE_SEGMENTS = 6
THUMB_R = 0.09  # the wrist knob: holds the bones' open ends (0.95 BONE_R) at any hand angle
# The L wing in its plane (x out, y back; the plane holds the wing axis).
# The joints are on the bone axis, BONE_Z above the plane, and the elbow and
# hand pivots sit on them.
SHOULDER = Vector((0.26, -0.02))  # the upper arm bone starts here, inside the body
ELBOW = Vector((0.56, -0.13))
WRIST = Vector((0.90, -0.29))
TIPS = [Vector((1.42, -0.12)), Vector((1.26, 0.36)), Vector((0.86, 0.60))]  # fingers 3, 4 and 5
FINGER_REACH = (0.86, 0.86, 0.94)  # how far each finger bone runs toward its tip
LIP = 0.06  # each seam overlaps this much
# Panel outlines, with ("scallop", bow) between finger tips bowing toward
# the panel's centre. Leading edges run 0.03 ahead of the bone axis, under
# the bone. The elbow seam runs straight back from the elbow (x = 0.56); the
# hand seam runs straight from the wrist to HAND_SEAM, just inside the
# trailing edge, so the forearm panel narrows toward the wrist and the hand
# panel holds the membrane behind it, its trailing edge running from the
# fifth finger to the arm panel. The outer panel reaches LIP under the inner
# one. Corners a fold uncovers are tucked in: the arm panel's back corner is
# cut (the forearm and hand panels fill it while the wing is spread), and
# the forearm panel's back edge sits inside the arm panel's once the elbow
# folds. Points along the forearm's straight edges keep the rounding from
# bulging its short back edge. The arm panel's root runs along the wing axis
# inside the body, 0.14 off it, so raised wings never meet over the back.
HAND_SEAM = Vector((0.66, 0.42))
_SEAM = (Vector((0.93, -0.29)), HAND_SEAM)
ARM_PANEL = (Vector((0.38, 0.16)), [(0.14, 0.02), (0.25, -0.048), (0.55, -0.158), (0.565, 0.10), (0.56, 0.38),
                                     (0.52, 0.45), ("scallop", 0.10), (0.30, 0.44), (0.16, 0.28)], 10, (0.7,))
FOREARM_PANEL = (Vector((0.66, 0.12)), [(0.50, -0.13), (0.547, -0.157), (0.887, -0.317), tuple(_SEAM[0]),
                                         tuple(_SEAM[0].lerp(_SEAM[1], 0.5)), tuple(_SEAM[0].lerp(_SEAM[1], 0.85)),
                                         tuple(HAND_SEAM), (0.58, 0.44), (0.56 - LIP, 0.46), (0.56 - LIP, 0.36),
                                         (0.56 - LIP, 0.10)], 12, WING_TOP_RINGS)
# The hand's inner edge runs from (0.87, -0.29) to (0.565, 0.485), LIP inboard
# of the forearm's; its trailing edge curves from the fifth finger to the arm.
HAND_PANEL = (Vector((1.02, 0.16)), [(0.87, -0.29), (0.909, -0.319), (1.20, -0.225), (1.429, -0.149),
                                      ("scallop", 0.15), tuple(TIPS[1]), ("scallop", 0.14), tuple(TIPS[2]),
                                      (0.78, 0.54), (0.69, 0.50), (0.61, 0.485), (0.565, 0.485)], 22,
                                     WING_TOP_RINGS)

# Bat_Flap folds the wing on the upstroke. The root's keys (left as they
# are) put the top of the stroke at frame 7 and the bottom at frame 13, so
# the downstroke is frames 7 to 13 and the upstroke 13 to 25 and 1 to 7.
# FLAP_FOLD is the share of the full fold at each key; ELBOW_FOLD and
# HAND_FOLD are the full fold of the L pivots as (rotation about the long
# axis, which lowers the outer segment when negative; rotation about the
# vertical, which sweeps it back when positive). The R pivots mirror them.
FLAP_FOLD = ((1, 0.55), (4, 0.3), (7, 0.1), (10, 0.0), (13, 0.05), (16, 0.75), (19, 1.0), (22, 0.85), (25, 0.55))
ELBOW_FOLD = (-0.12, 0.34)
HAND_FOLD = (-0.22, 0.80)
# Bat_Roost (the bat is hidden while it plays, but it shows through the
# fade into Bat_Flap as the bat emerges): the raised wings fold back.
ROOST_FOLD = ((1, 1.0), (24, 1.08), (48, 1.0))
ROOST_ELBOW = (0.0, 0.45)
ROOST_HAND = (-0.15, 0.9)

# Ears: rounded triangles, wide at the base, with a round tip.
EAR_R0, EAR_R1, EAR_LEN, EAR_FLAT = 0.24, 0.12, 0.42, 0.7
EAR_TILT = 0.58  # radians out from vertical
EAR_SEGMENTS = 12


def _animated(o):
    return bool(o.animation_data and o.animation_data.nla_tracks)


def rest_space(objects):
    """World matrices in the GLB rest: every animated pivot unturned.

    The .blend opens with Bat_Roost evaluated into the pivots, so their
    stored rotations are not the rest three.js starts from. The GLB gives
    every pivot its stored location (the elbow and hand pivots sit on their
    joints, the others at the origin) with no rotation or scale. Only
    Bat_BodyPivot has a location key (in Bat_Flap and Bat_Glide), and its
    stored location and first key are both zero, so its stored location is
    still its rest.
    """
    out = {}

    def world(o):
        if o.name not in out:
            if _animated(o):
                local = o.matrix_parent_inverse @ Matrix.Translation(o.location)
            else:
                local = o.matrix_parent_inverse @ o.matrix_basis
            out[o.name] = world(o.parent) @ local if o.parent else local
        return out[o.name]

    for o in objects:
        world(o)
    return out


def rest_pose():
    """Set every animated pivot to the GLB rest (unturned, at its location),
    as `kit.glb_rest_pose` would from the exported GLB, which is stale
    until the rebuilt .blend is exported."""
    for o in bpy.data.objects:
        if _animated(o):
            o.rotation_euler = (0.0, 0.0, 0.0)
            o.scale = (1.0, 1.0, 1.0)
    bpy.context.view_layer.update()


# ------------------------------------------------------------------ rig
def _wing_point(v, sx, z=0.0):
    return Vector((sx * v[0], v[1], z))


def set_wing_joints():
    """Put each wing's elbow and hand pivots on the elbow and the wrist.

    The pivots keep their names, parents and (animated) rotations; only
    their location changes, so the clips turn the forearm about the elbow
    and the hand about the wrist instead of about the model origin.
    """
    for side, sx in SIDES:
        root = bpy.data.objects[f"Bat_WingRootPivot_{side}"]
        elbow = bpy.data.objects[f"Bat_WingElbowPivot_{side}"]
        hand = bpy.data.objects[f"Bat_WingHandPivot_{side}"]
        for pivot, parent in ((elbow, root), (hand, elbow)):
            if pivot.parent is not parent or pivot.matrix_parent_inverse != Matrix.Identity(4):
                raise RuntimeError(f"{pivot.name}: unexpected parent or parent inverse")
        elbow.location = (0.0, 0.0, 0.0)
        hand.location = (0.0, 0.0, 0.0)
        space = rest_space([root, elbow, hand])
        elbow.location = space[root.name].inverted() @ _wing_point(ELBOW, sx, BONE_Z)
        space = rest_space([root, elbow, hand])
        hand.location = space[elbow.name].inverted() @ _wing_point(WRIST, sx, BONE_Z)
    bpy.context.view_layer.update()


def _channel_fcurves(action):
    return [fc for layer in action.layers for strip in layer.strips for bag in strip.channelbags
            for fc in bag.fcurves]


def _write_keys(action_name, keys):
    """Replace the rotation keys of one pivot's clip action: `keys` is a
    list of (frame, (x, y, z)) radians, Bezier with auto-clamped handles
    like the rest of the clip."""
    action = bpy.data.actions[action_name]
    curves = {fc.array_index: fc for fc in _channel_fcurves(action) if fc.data_path == "rotation_euler"}
    if sorted(curves) != [0, 1, 2]:
        raise RuntimeError(f"{action_name}: expected rotation_euler X, Y and Z curves")
    for index, fc in curves.items():
        fc.keyframe_points.clear()
        for frame, value in keys:
            key = fc.keyframe_points.insert(frame, value[index], options={"FAST"})
            key.interpolation = "BEZIER"
            key.handle_left_type = "AUTO_CLAMPED"
            key.handle_right_type = "AUTO_CLAMPED"
        fc.update()


def set_wing_clips():
    """Write the elbow and hand keys of Bat_Flap and Bat_Roost (see
    FLAP_FOLD); the wing roots, the body, head and tail keep their keys."""
    for side, sx in SIDES:
        for track, schedule, elbow, hand in (("Bat_Flap", FLAP_FOLD, ELBOW_FOLD, HAND_FOLD),
                                             ("Bat_Roost", ROOST_FOLD, ROOST_ELBOW, ROOST_HAND)):
            for pivot, (hinge, sweep) in (("Elbow", elbow), ("Hand", hand)):
                keys = [(frame, (0.0, sx * hinge * share, sx * sweep * share)) for frame, share in schedule]
                _write_keys(f"{track}_Bat_Wing{pivot}Pivot_{side}", keys)


# ------------------------------------------------------------------ one egg
def _pair(r):
    return (r, r) if isinstance(r, (int, float)) else r


def _form_distance(p, centre, spec):
    """Approximate signed distance to a blob-style superellipsoid (the
    implicit form of `kit.blob` without taper)."""
    q = p - centre
    total = 0.0
    radii = []
    for axis, value in zip("xyz", q):
        r = _pair(spec["r" + axis])
        e = _pair(spec.get("e" + axis, 1.0))
        side = 1 if value >= 0 else 0
        radius = r[side]
        radii.append(radius)
        total += abs(value / radius) ** (2.0 / e[side])
    return (total ** 0.5 - 1.0) * (sum(radii) / 3.0)


def _smooth_min(a, b, k):
    h = max(k - abs(a - b), 0.0) / k
    return min(a, b) - h * h * k * 0.25


def egg_distance(p):
    """The bat's head-and-body egg: head and rump joined with a smooth
    union, so there is no neck crease."""
    head = _form_distance(p, HEAD_C, HEAD)
    rump = _form_distance(p, RUMP_C, RUMP)
    return _smooth_min(head, rump, BLEND)


def egg(kit, part, material, res=EGG_RES):
    """Sample the egg along rays from `EGG_C`, with `kit.blob`'s even
    cube-sphere directions spread like the `EGG_GUIDE` ellipsoid; each ray
    takes the outermost crossing of the surface."""
    def deform(local, d):
        direction = local.normalized()
        t, step = 1.6, 0.02
        while t > 0 and egg_distance(EGG_C + direction * t) > 0:
            t -= step
        lo, hi = t, t + step
        for _ in range(30):
            mid = (lo + hi) / 2
            if egg_distance(EGG_C + direction * mid) > 0:
                hi = mid
            else:
                lo = mid
        return direction * ((lo + hi) / 2)

    kit.blob(part, material, EGG_C, res=res, deform=deform, **EGG_GUIDE)


# ------------------------------------------------------------------ wings
def outline_points(points, centre):
    """Closed outline with scalloped edges (bowing toward `centre`), in
    L-wing plane coordinates."""
    out = []
    pending = None
    for p in points:
        if isinstance(p[0], str):
            pending = p[1]
            continue
        q = Vector(p)
        if pending is not None:
            a = out[-1]
            for k in (1, 2, 3):
                t = k / 4
                m = a.lerp(q, t)
                inward = (centre - m).normalized()
                out.append(m + inward * (pending * math.sin(math.pi * t) * (q - a).length))
            pending = None
        out.append(q)
    return out


def pillow(kit, part, material, frame, outline, thickness, segments, top_rings, bottom_rings, cap):
    """`kit.slab` with its own ring sets for the top and the bottom.

    The top (the side the game camera sees) keeps a flat plateau out to
    `top_rings[0]` and rolls down over a band to the rim, so its fan from
    the centre shades flat instead of in radial spokes; the bottom, seen
    only on a raised far wing, gets fewer rings.
    """
    pts = kit._closed_catmull([Vector((p[0], p[1], 0.0)) for p in outline], 4)
    pts = kit._resample_closed(pts, segments)
    h = thickness / 2
    verts, faces = [], []

    def ring(f, z):
        ids = []
        for p in pts:
            ids.append(len(verts))
            verts.append(frame @ Vector((p.x * f, p.y * f, z)))
        return ids

    def height(f):
        return (1 - f ** cap) ** (1 / cap)

    top_pole = len(verts)
    verts.append(frame @ Vector((0.0, 0.0, h)))
    top = [ring(f, h * height(f)) for f in top_rings]
    rim = ring(1.0, 0.0)
    bottom = [ring(f, -h * height(f)) for f in reversed(bottom_rings)]
    bottom_pole = len(verts)
    verts.append(frame @ Vector((0.0, 0.0, -h)))
    n = len(pts)
    faces.extend([top_pole, top[0][j], top[0][(j + 1) % n]] for j in range(n))
    chain = top + [rim] + bottom
    for lower, upper in zip(chain, chain[1:]):
        faces.extend([lower[j], upper[j], upper[(j + 1) % n], lower[(j + 1) % n]] for j in range(n))
    faces.extend([chain[-1][j], bottom_pole, chain[-1][(j + 1) % n]] for j in range(n))
    a, b, c = (verts[i] for i in faces[0])
    if (b - a).cross(c - a).dot(frame.to_3x3() @ Vector((0.0, 0.0, 1.0))) < 0:
        faces = [list(reversed(f)) for f in faces]
    return part.add(verts, faces, material)


def panel(kit, part, material, spec, sx):
    """One wing segment's membrane: a rounded pillow in the wing plane,
    from an L-wing (centre, outline, segments, top rings) spec, mirrored
    for R. The R outline runs backwards from the same first point, so the
    pillow resamples it at the mirrored points and R is an exact mirror."""
    centre, points, segments, top_rings = spec
    outline = outline_points(points, centre)
    frame = Matrix.Translation((sx * centre.x, centre.y, 0.0))
    local = [(sx * (p.x - centre.x), p.y - centre.y) for p in outline]
    if sx < 0:
        local = local[:1] + local[:0:-1]
    pillow(kit, part, material, frame, local, MEMBRANE, segments, top_rings, WING_BOTTOM_RINGS, WING_CAP)


def bone(kit, part, material, sx, start, end, radii, cap_start, cap_end):
    """A bone from `start` to `end` (L-wing plane points), BONE_Z above
    the plane, standing proud of the membrane's top. Round end caps are
    centred on the joints: the upper arm's tube and end cap fill a ball
    round the elbow pivot, so the forearm's start cap stays inside it
    however the elbow turns. Open ends sit inside the body or the wrist
    knob."""
    kit.tube(part, material, [_wing_point(start, sx, BONE_Z), _wing_point(end, sx, BONE_Z)], radii,
             segments=BONE_SEGMENTS, cap_start=cap_start, cap_end=cap_end)


# ------------------------------------------------------------------ ears
def _ear_frame(base, tip, face):
    axis = (tip - base).normalized()
    f = Vector(face) - axis * Vector(face).dot(axis)
    f.normalize()
    side = axis.cross(f).normalized()
    return axis, f, side


def ear(kit, ear_part, inner_part, base, tip, face):
    """A big rounded-triangle ear and a pink lining pad on its front face.

    The ear is the tangent hull of a wide base sphere (buried in the head)
    and a round tip, flattened front to back; its buried base closes with
    one pole instead of a full hemisphere, so the triangles go to the part
    the camera sees. The lining is a pad cast straight onto the ear's front
    face with the same rounded-triangle outline, a little smaller, and its
    rim tucked under the fur, so its edge is one smooth curve.
    """
    base, tip = Vector(base), Vector(tip)
    axis, f, side = _ear_frame(base, tip, face)
    length = (tip - base).length
    prof = kit.capsule_profile(EAR_R0, EAR_R1, length, arc=3, mid=0)
    prof = [(0.0, -EAR_R0 * 0.55)] + prof[2:]  # buried base: a pole instead of the lower arc
    kit.lathe(ear_part, M["fur"], kit.frame_from(base, axis, side), prof, EAR_SEGMENTS, (EAR_FLAT, 1.0))

    surface = kit.Surface(ear_part)
    s = math.asin(max(-0.95, min(0.95, (EAR_R0 - EAR_R1) / length)))
    # lining outline in the ear plane: discs along the axis, k times the ear's own half width
    z0, z1, k = 0.10 * length, 0.74 * length, 0.62

    def half_width(z):
        t = max(0.0, min(1.0, z / length))
        return (EAR_R0 + (EAR_R1 - EAR_R0) * t) / math.cos(s)

    discs = [(z0 + (z1 - z0) * i / 24, k * half_width(z0 + (z1 - z0) * i / 24)) for i in range(25)]
    zc = 0.36 * length

    def inside(x, z):
        return any((z - dz) ** 2 + x * x <= r * r for dz, r in discs)

    def reach(angle):
        cu, cv = math.cos(angle), math.sin(angle)
        lo, hi = 0.0, length
        for _ in range(24):
            mid = (lo + hi) / 2
            if inside(mid * cv, zc + mid * cu):
                lo = mid
            else:
                hi = mid
        return lo

    centre = base + axis * zc + f * (EAR_R0 * EAR_FLAT)
    kit.pad(inner_part, M["pink"], surface, centre, centre + f * 0.6, 1.0, 1.0, 0.018, u_hint=axis, rim=0.012,
            rings=(0.0, 0.5, 0.86, 1.0), lift=(1.0, 0.97, 0.55, None), segments=16,
            project="parallel", outline=reach)


# ------------------------------------------------------------------ face
def glint(kit, part, eye_part, centre, normal):
    """A round glint well inside the eye, up and to the viewer's left (the
    same world direction for both eyes), so ink shows all round it. It
    stands 0.012 off the eye, clear of the eye's dome facets."""
    up = Vector((0.0, 0.0, 1.0)) - normal * normal.z
    up.normalize()
    left = Vector((-1.0, 0.0, 0.0))
    side = left - normal * normal.dot(left) - up * up.dot(left)
    side.normalize()
    target = centre + up * GLINT_OFFSET[0] + side * GLINT_OFFSET[1]
    kit.pad(part, M["glint"], kit.Surface(eye_part), target, centre + normal * 0.4, GLINT / 2, GLINT / 2, 0.012,
            u_hint=(0, 0, 1), rim=0.006, segments=12, rings=(0.0, 0.7, 1.0), lift=(1.0, 0.8, None))


# ------------------------------------------------------------------ build
def build(kit, party_style):
    set_wing_joints()
    set_wing_clips()
    objects = list(bpy.data.objects)
    space = rest_space(objects)
    parts = {o.name: kit.Part(o.name) for o in objects if o.type == "MESH"}

    # head and body: one egg on the head node (see the module notes); the
    # body and chest nodes are nubs inside it
    egg(kit, parts["Bat_Head"], M["fur"])
    head = kit.Surface(parts["Bat_Head"])
    kit.hidden_nub(parts["Bat_Body"], M["fur"], RUMP_C)
    kit.hidden_nub(parts["Bat_Chest"], M["light"], RUMP_C + Vector((0.0, -0.08, 0.0)))

    # wings: one membrane panel and its bones per segment, each on the
    # pivot that turns it (arm: root, forearm: elbow, hand: wrist)
    for side, sx in SIDES:
        panel(kit, parts[f"Bat_InnerMembrane_{side}"], M["wing2"], ARM_PANEL, sx)
        panel(kit, parts[f"Bat_OuterMembrane_{side}"], M["wing2"], FOREARM_PANEL, sx)
        panel(kit, parts[f"Bat_HandMembrane_{side}"], M["wing2"], HAND_PANEL, sx)
        bone(kit, parts[f"Bat_UpperArm_{side}"], M["wing"], sx, SHOULDER, ELBOW, [BONE_R * 1.1, BONE_R], False, True)
        bone(kit, parts[f"Bat_Forearm_{side}"], M["wing"], sx, ELBOW, WRIST, [BONE_R, BONE_R], True, False)
        for name, tip, reach in zip(("FingerFront", "FingerMid", "FingerBack"), TIPS, FINGER_REACH):
            bone(kit, parts[f"Bat_{name}_{side}"], M["wing"], sx, WRIST, WRIST.lerp(tip, reach),
                 [BONE_R * 0.95, BONE_R * 0.92], False, True)
        # the wrist: a cream thumb knob centred on the hand pivot, poking a
        # little forward, that holds the open ends of the forearm and fingers
        thumb = _wing_point(WRIST, sx, BONE_Z)
        kit.blob(parts[f"Bat_ThumbClaw_{side}"], M["claw"], thumb, THUMB_R, (THUMB_R * 1.25, THUMB_R), THUMB_R,
                 res=2)

    # tail membrane and feet, rooted in the rump under the tail pivot
    tail = [(-0.10, 0.16), (0.10, 0.16), (0.19, 0.40), (0.17, 0.56), (0.07, 0.62), (0.0, 0.58), (-0.07, 0.62),
            (-0.17, 0.56), (-0.19, 0.40)]
    kit.slab(parts["Bat_TailMembrane"], M["wing2"], Matrix.Translation((0.0, 0.36, -0.2)),
             [(x, y - 0.36) for x, y in tail], MEMBRANE, segments=12, rings=(0.8,), cap=WING_CAP)
    for side, sx in SIDES:
        kit.hidden_nub(parts[f"Bat_Leg_{side}"], M["fur"], RUMP_C + Vector((sx * 0.1, 0.2, -0.1)))
        kit.blob(parts[f"Bat_Foot_{side}"], M["claw"], Vector((sx * 0.16, 0.57, -0.2)), 0.08, 0.08, 0.07, res=2)

    # muzzle: a light puff low on the face, a pink nose on top
    muzzle_c = HEAD_C + Vector((0.0, -0.30, -0.09))
    kit.blob(parts["Bat_Muzzle"], M["light"], muzzle_c, 0.19, (0.11, 0.08), (0.11, 0.12), ex=0.9, ez=0.9, res=2)
    muzzle = kit.Surface(parts["Bat_Muzzle"])
    nose_c, _ = muzzle.project(muzzle_c, muzzle_c + Vector((0.0, -1.0, 0.8)))
    kit.blob(parts["Bat_Nose"], M["pink"], nose_c, 0.09, 0.064, 0.07, res=2, taper={"z": ("x", 0.3)})

    # ears: big rounded triangles with a pink lining facing forward and up
    for side, sx in SIDES:
        base = HEAD_C + Vector((sx * 0.2, -0.06, 0.24))
        tip = base + Vector((sx * EAR_LEN * math.sin(EAR_TILT), -0.02, EAR_LEN * math.cos(EAR_TILT)))
        ear(kit, parts[f"Bat_Ear_{side}"], parts[f"Bat_InnerEar_{side}"], base, tip, face=(0.0, -1.0, 0.45))

    # eyes with glints; the blush shares the ear lining's node and material
    for side, sx in SIDES:
        eye_part = parts[f"Bat_Eye_{side}"]
        centre, normal = kit.eye(eye_part, kit.Part("unused glint"), head, HEAD_C + Vector((sx * 0.03, 0.0, 0.0)),
                                 HEAD_C + Vector((sx * 0.18, -0.5, 0.13)), EYE_H, EYE_W, M["eye"], M["glint"],
                                 glint_size=GLINT, dome=0.012, segments=12)
        glint(kit, parts[f"Bat_EyeGlint_{side}"], eye_part, centre, normal)
        blush = kit.Part(f"blush_{side}")
        kit.blush(blush, M["pink"], head, HEAD_C, HEAD_C + Vector((sx * 0.28, -0.27, -0.04)), 0.13, 0.17,
                  segments=10)
        parts[f"Bat_InnerEar_{side}"].extend(blush)

    kit.rebuild_all(parts, space)
    kit.apply_colours(party_style, COLOURS)


def _clip_frames(samples=8):
    """Yield (track, frame) with only that NLA track playing, as three.js
    plays one clip and leaves every other node at its (GLB) rest."""
    scene = bpy.context.scene
    objs = list(bpy.data.objects)
    rest = {o.name: (o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in objs}
    tracks = sorted({t.name for o in objs if o.animation_data for t in o.animation_data.nla_tracks})
    mutes = {(o.name, t.name): t.mute for o in objs if o.animation_data for t in o.animation_data.nla_tracks}
    for track in tracks:
        for o in objs:
            if o.animation_data:
                for t in o.animation_data.nla_tracks:
                    t.mute = t.name != track
        end = max(int(s.frame_end) for o in objs if o.animation_data for t in o.animation_data.nla_tracks
                  if t.name == track for s in t.strips)
        for k in range(samples):
            f = 1 + round((end - 1) * k / (samples - 1))
            for o in objs:
                o.location, o.rotation_euler, o.scale = rest[o.name]
            scene.frame_set(f)
            yield track, f
    for o in objs:
        if o.animation_data:
            for t in o.animation_data.nla_tracks:
                t.mute = mutes[(o.name, t.name)]
        o.location, o.rotation_euler, o.scale = rest[o.name]
    scene.frame_set(1)
    for o in objs:
        o.location, o.rotation_euler, o.scale = rest[o.name]
    bpy.context.view_layer.update()


def _mesh(name, dg):
    """World vertices, triangles and BVH of one node, or of a group of
    nodes given as a tuple of names (a whole wing)."""
    verts, tris = [], []
    for node in name if isinstance(name, tuple) else (name,):
        ev = bpy.data.objects[node].evaluated_get(dg)
        me = ev.to_mesh()
        base = len(verts)
        verts.extend(ev.matrix_world @ v.co for v in me.vertices)
        for p in me.polygons:
            for i in range(1, len(p.vertices) - 1):
                tris.append((base + p.vertices[0], base + p.vertices[i], base + p.vertices[i + 1]))
        ev.to_mesh_clear()
    return verts, tris, BVHTree.FromPolygons(verts, tris)


WING_NODES = ("InnerMembrane", "UpperArm", "OuterMembrane", "Forearm", "HandMembrane", "FingerFront", "FingerMid",
              "FingerBack", "ThumbClaw")


def wing_nodes(side):
    return tuple(f"Bat_{name}_{side}" for name in WING_NODES)


def fold_report():
    """The L wing through Bat_Flap, frame by frame: the root pivot's
    distance to the farthest hand point (tip span), the wing's reach out
    from the wing axis, and how far each seam still overlaps (the outer
    panel or bone reaching into the inner one; below 0.01 it is a gap)."""
    scene = bpy.context.scene
    objs = list(bpy.data.objects)
    rest = {o.name: (o.location.copy(), o.rotation_euler.copy(), o.scale.copy()) for o in objs}
    mutes = {(o.name, t.name): t.mute for o in objs if o.animation_data for t in o.animation_data.nla_tracks}
    for o in objs:
        if o.animation_data:
            for t in o.animation_data.nla_tracks:
                t.mute = t.name != "Bat_Flap"
    # (a, b): how deep a reaches into b. Panels overlap their neighbour, the
    # forearm's elbow cap sits in the upper arm's, and the open ends of the
    # forearm and finger bones (every vertex within 1.05 BONE_R of the
    # wrist) must stay inside the wrist knob.
    seams = (("OuterMembrane", "InnerMembrane"), ("HandMembrane", "OuterMembrane"), ("Forearm", "UpperArm"),
             ("Forearm", "ThumbClaw"), ("FingerFront", "ThumbClaw"), ("FingerMid", "ThumbClaw"),
             ("FingerBack", "ThumbClaw"))
    spans = {}
    worst = 1e9
    for f in range(1, 26):
        for o in objs:
            o.location, o.rotation_euler, o.scale = rest[o.name]
        scene.frame_set(f)
        dg = bpy.context.evaluated_depsgraph_get()
        root = bpy.data.objects["Bat_WingRootPivot_L"].evaluated_get(dg).matrix_world.translation
        wrist = bpy.data.objects["Bat_WingHandPivot_L"].evaluated_get(dg).matrix_world.translation
        hand, _, _ = _mesh("Bat_HandMembrane_L", dg)
        span = max((v - root).length for v in hand)
        wing, _, _ = _mesh(wing_nodes("L"), dg)
        reach = max(math.hypot(v.x, v.z) for v in wing)
        depths = []
        for a, b in seams:
            av, _, _ = _mesh(f"Bat_{a}_L", dg)
            _, _, bvh = _mesh(f"Bat_{b}_L", dg)
            signed = [d if (v - loc).dot(n) < 0 else -d for v in av for loc, n, _, d in [bvh.find_nearest(v)]]
            if b == "ThumbClaw":
                ends = [s for v, s in zip(av, signed) if (v - wrist).length < BONE_R * 1.05]
                depths.append(min(ends))
            else:
                depths.append(max(signed))
        worst = min(worst, min(depths))
        spans[f] = span
        flag = "  <-- SEAM GAP" if min(depths) < 0.01 else ""
        print(f"FOLD Bat_Flap f={f:3d} tip span {span:.3f} reach {reach:.3f} seams-in "
              + "/".join(f"{d:+.3f}" for d in depths) + flag)
    for o in objs:
        if o.animation_data:
            for t in o.animation_data.nla_tracks:
                t.mute = mutes[(o.name, t.name)]
        o.location, o.rotation_euler, o.scale = rest[o.name]
    scene.frame_set(1)
    for o in objs:
        o.location, o.rotation_euler, o.scale = rest[o.name]
    bpy.context.view_layer.update()
    down = min(spans[f] for f in range(7, 14))
    up = min(spans.values())
    print(f"CHECK fold: tip span {max(spans.values()):.3f} spread, at least {down:.3f} through the downstroke, "
          f"{up:.3f} folded ({1 - up / max(spans.values()):.0%} shorter); seams overlap at least {worst:.3f}"
          + ("  <-- SEAM GAP" if worst < 0.01 else ""))


def clash_report(pairs, hide_in="Bat_Head", samples=8):
    """Triangles of part a that cut through part b in every clip frame,
    counting only crossings outside `hide_in` (the egg hides the rest),
    with how far outside the egg the worst one lies. For parts that must
    never meet, such as a raised wing and the ears. A part may be a tuple
    of node names (a whole wing)."""
    worst = {}
    for track, f in _clip_frames(samples):
        dg = bpy.context.evaluated_depsgraph_get()
        cache = {}
        for n in {n for pair in pairs for n in pair} | {hide_in}:
            cache[n] = _mesh(n, dg)
        hv, _, hbvh = cache[hide_in]
        line = []
        for a, b in pairs:
            av, at, abvh = cache[a]
            hits, far = 0, 0.0
            for i, _ in abvh.overlap(cache[b][2]):
                c = sum((av[k] for k in at[i]), Vector()) / 3
                loc, normal, _, dist = hbvh.find_nearest(c)
                if loc is not None and (c - loc).dot(normal) < 0:
                    continue  # inside the body: hidden
                hits += 1
                far = max(far, dist)
            line.append(f"{hits:3d}/{far:.2f}")
            if track != "Bat_Roost":
                h, d = worst.get((a, b), (0, 0.0))
                worst[(a, b)] = (max(h, hits), max(d, far))
        print(f"CLASH {track:10s} f={f:3d} " + " ".join(line))
    def label(n):
        return f"wing {n[0][-1]}" if isinstance(n, tuple) else n

    for (a, b), (h, d) in worst.items():
        flag = "  <-- CUTS THROUGH" if h else ""
        print(f"CLASH worst in flight {label(a)} x {label(b)}: {h} triangles, up to {d:.2f} outside the egg{flag}")


def buried_report(nodes, egg="Bat_Head", samples=8):
    """How far inside the egg the shallowest vertex of each hidden nub
    stays in every clip frame (negative: it shows)."""
    worst = {n: 1e9 for n in nodes}
    for _track, _f in _clip_frames(samples):
        dg = bpy.context.evaluated_depsgraph_get()
        _, _, bvh = _mesh(egg, dg)
        for n in nodes:
            verts, _, _ = _mesh(n, dg)
            for v in verts:
                loc, normal, _, dist = bvh.find_nearest(v)
                depth = dist if (v - loc).dot(normal) < 0 else -dist
                worst[n] = min(worst[n], depth)
    shallow = min(worst.values())
    flag = "" if shallow > 0.02 else "  <-- SHOWS"
    name = min(worst, key=worst.get)
    print(f"CHECK hidden nubs inside the egg in every clip: shallowest {shallow:.3f} ({name}){flag}")


def check(kit):
    objects = list(bpy.data.objects)
    rest = rest_space(objects)
    kit.size_report(PREFIX, REFERENCE, space=rest, scale=SCALE)
    egg_obj = bpy.data.objects["Bat_Head"]
    pts = [rest["Bat_Head"] @ v.co for v in egg_obj.data.vertices]
    ext = [max(p[i] for p in pts) - min(p[i] for p in pts) for i in range(3)]
    print(f"CHECK egg (head and body): width {ext[0]:.3f}, length {ext[1]:.3f}, height {ext[2]:.3f}, "
          f"length / height {ext[1] / ext[2]:.2f}")
    kit.triangle_report(PREFIX, BUDGET)
    kit.thickness_report(PREFIX, SCALE, floors=dict.fromkeys(GLINT_NODES, kit.GLINT_MINIMUM))
    # the .blend opens with Bat_Roost evaluated into the pivots; three.js
    # starts from the GLB rest (the runner has saved already)
    rest_pose()
    for side, _ in SIDES:
        elbow = bpy.data.objects[f"Bat_WingElbowPivot_{side}"].matrix_world.translation
        wrist = bpy.data.objects[f"Bat_WingHandPivot_{side}"].matrix_world.translation
        print(f"CHECK {side} pivots at rest: elbow ({elbow.x:+.3f}, {elbow.y:+.3f}, {elbow.z:+.3f}), "
              f"wrist ({wrist.x:+.3f}, {wrist.y:+.3f}, {wrist.z:+.3f})")
    egg = "Bat_Head"  # the whole head-and-body egg
    joints = [("Bat_InnerMembrane_L", egg), ("Bat_InnerMembrane_R", egg), ("Bat_UpperArm_L", egg),
              ("Bat_UpperArm_R", egg), ("Bat_TailMembrane", egg), ("Bat_Foot_L", "Bat_TailMembrane"),
              ("Bat_Foot_R", "Bat_TailMembrane"), ("Bat_OuterMembrane_L", "Bat_InnerMembrane_L"),
              ("Bat_HandMembrane_L", "Bat_OuterMembrane_L"), ("Bat_OuterMembrane_R", "Bat_InnerMembrane_R"),
              ("Bat_HandMembrane_R", "Bat_OuterMembrane_R")]
    kit.clip_report(egg, None, ["Bat_Leg_L", "Bat_Leg_R"], ["Bat_Foot_L", "Bat_Foot_R"], ["Bat_TailMembrane"],
                    joints=joints)
    fold_report()
    nubs = [o.name for o in kit.mesh_objects(PREFIX) if o.name in kit.HIDDEN]
    buried_report(nubs, egg)
    # parts that must never cut through each other in flight (Roost is
    # printed but not counted: the bat is hidden while it roosts)
    print("CLASH columns (triangles/outside egg): wing L x R, L x ear L, L x lining L, L x ear R, L x eye L, "
          "L x tail, L x foot L, L x muzzle")
    wing = wing_nodes("L")
    clash_report([(wing, wing_nodes("R")), (wing, "Bat_Ear_L"), (wing, "Bat_InnerEar_L"), (wing, "Bat_Ear_R"),
                  (wing, "Bat_Eye_L"), (wing, "Bat_TailMembrane"), (wing, "Bat_Foot_L"), (wing, "Bat_Muzzle")],
                 hide_in=egg)
