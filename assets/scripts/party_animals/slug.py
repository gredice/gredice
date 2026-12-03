"""Slug: a soft little garden slug figurine.

The slug is posed in code (entities/slugs/slugRig.ts, poseSlugRig, driven
by updateRig in Slugs.tsx). Its body is four segments on four pivots along
the centre line, front to back: Slug_Head, Slug_MiddleBody (under the
mantle), Slug_RearBody and Slug_Foot (the tail end of the slug's foot).
Each pivot sits on the ground at a joint: the head turns at the joint
behind it (J1), the rear at the joint in front of it (J2), the foot at J3.
The middle turns about its own centre and is the anchor of the chain: the
code yaws it, stretches it along its length (the glide) and carries the
head and rear pivots on its two ends, and the foot pivot on the rear's back
end, so every joint stays closed. A lateral wave runs from the head to the
tail, the middle and the foot stretch and contract, the head dips while
feeding and the feelers wobble about their bases. The mantle rides on the
middle (its pivot above the middle's), the eye stalks and the lower feelers
turn at their roots in the head. Design space is the stored pose: Blender
world, +Z up, the slug faces -Y, its L nodes are on +X. Runtime scale 0.21
(slugActorScale in entities/slugs/slugBehavior.ts), so 0.03 game units is
0.143 model units, and the eye glints' kit.GLINT_MINIMUM (0.02 game units)
is 0.095.

One smooth tapered body from a single loft profile: a round face at the
front, a soft rounded tail tip that curls up a little at the back. The
segments are cut from it on shared rings at the joints. Past its joint
each segment carries a dome into the next: the neighbour's own section
shrunk toward its widest line, like a ball centred on the pivot, so
whichever way the joint bends, the dome fills the inside of the bend and
no gap opens. The vertices on the body take the normals of the uncut loft,
so the cuts do not show at rest.

The mantle is a shell-like pad built in the body's own surface coordinates
(along the body, around its section): a plateau a set height above the
body, a rolled rim, and an undercut that dives into the body. The rim's
lip stays clear of the body by more than the segments move under it (the
head and the rear bending at the joints under its ends, the feeding dip),
so the body never cuts through it, and the only place the mantle meets the
body is hidden under the lip. Three big cream spots lie on its plateau.
Chunky eye stalks splay in a soft V to big ink eye balls with a round
glint 0.4 of the eye's width, two short club-tipped lower feelers stick out
forward at the front corners of the face (pointing out and a little up, so
they never read as legs), and the cheeks blush (on the Mouth node).
"""

import math

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from mathutils.kdtree import KDTree

PREFIX = "Slug_"
SCALE = 0.21  # slugActorScale in entities/slugs/slugBehavior.ts
BUDGET = 2000  # a small critter (GAME_ART "Budget and detail")
# The branch-point model (32f6305e9, before #5874) at its runtime scale 0.21, at rest:
# width x, length y, height z in game units (size_report compares at SCALE).
REFERENCE = (0.1318, 0.4002, 0.1271)
# Mesh nodes that hold the eye glints: their thickness floor is
# kit.GLINT_MINIMUM game units, not 0.03.
GLINT_NODES = ("Slug_EyeGlint_L", "Slug_EyeGlint_R")

M = {
    "body": "Material.Slug.Body",
    "body2": "Material.Slug.BodyLight",
    "foot": "Material.Slug.Foot",
    "mantle": "Material.Slug.Mantle",
    "spot": "Material.Slug.MantleSpot",
    "eye": "Material.Slug.Eye",
    "glint": "Material.Slug.EyeGlint",
}

# On-screen colour of a sunlit face, roughness band (GAME_ART.md). No
# runtime code recolours the slug (Slugs.tsx only fades its opacity).
COLOURS = {
    # warm amber: lighter and yellower than carrot orange (#ff8a1c), so a
    # tapered orange body never reads as a carrot
    M["body"]: ("#f2a64a", 0.42),
    M["body2"]: ("#f2a64a", 0.42),
    M["mantle"]: ("#c8703c", 0.45),
    M["spot"]: ("#f6dcae", 0.45),
    M["foot"]: ("#f7a99a", 0.5),  # the blush on the cheeks (the Foot node is body-coloured)
    M["eye"]: ("#5c4590", 0.35),
    M["glint"]: ("#fff4dc", 0.35),
}

SIDES = (("L", 1.0), ("R", -1.0))  # the slug's L nodes are on +X

# ------------------------------------------------------------------ body profile
# (y, half width, top) of the body between the face cap and the tail cap;
# the belly is flat on the ground and the widest line sits 42% of the way up.
CORE = [(-0.78, 0.256, 0.352), (-0.62, 0.268, 0.37), (-0.44, 0.264, 0.366), (-0.22, 0.257, 0.352),
        (0.0, 0.249, 0.33), (0.2, 0.242, 0.288), (0.4, 0.23, 0.232), (0.62, 0.205, 0.172)]
FACE_Y, FACE_CAP = CORE[0][0], 0.24  # the face rounds off over FACE_CAP in front of FACE_Y
TAIL_Y, TAIL_CAP = CORE[-1][0], 0.25  # the tail rounds off over TAIL_CAP behind TAIL_Y
TAIL_CURL = 0.045  # the tail tip lifts this much off the ground
SECTION = (0.88, 0.9, 0.6)  # superellipse exponents: sides, top, belly
SEGMENTS = 18  # around the body: the outline is the silhouette at every zoom

# ------------------------------------------------------------------ segments and pivots
# The joints along the body: head|middle, middle|rear, rear|foot. J1 and J2
# lie under the mantle's ends, so the top of each of those seams is hidden
# even where the head dips; the middle's pivot is halfway between them.
J1, J2, J3 = -0.34, 0.22, 0.50
MID = 0.5 * (J1 + J2)
HEAD_CORE = (FACE_Y, -0.56, J1)  # the head's rings behind the face
# Past its joint a segment carries a dome into its neighbour: one ring at
# w sin(JOINT_DOME) past the joint (w is the half width there), shrunk to
# cos(JOINT_DOME), then a pole at w. Shrunk by more than the joint bends
# (tan(JOINT_DOME / 2) = 0.25 against at most 0.19 rad, between the rear
# and the foot), the ring stays inside the neighbour.
JOINT_DOME = math.radians(28)
MANTLE_PIVOT_Z = 0.14  # the mantle turns with the middle about the middle's long axis
STALK = [(0.08, -0.74, 0.18), (0.145, -0.79, 0.36)]  # eye stalk root (its pivot) and bend; L side
# Lower feelers: a short stalk from deep in the face out through its front
# corner, forward, out and a little up, ending in a round knob. Root (the
# pivot), where it leaves the face, knob centre; L side.
LOWER = [(0.07, -0.83, 0.2), (0.16, -0.95, 0.28), (0.24, -1.03, 0.35)]
LOWER_R = (0.072, 0.086)  # stalk and knob radius, >= 0.0715 (0.03 game units across)
BODY = ("Slug_Head", "Slug_MiddleBody", "Slug_RearBody", "Slug_Foot")
JOINTS = (("Slug_Head", "Slug_MiddleBody", J1), ("Slug_MiddleBody", "Slug_RearBody", J2),
          ("Slug_RearBody", "Slug_Foot", J3))


def pivot_targets():
    """Design-space position of every pivot, parents before children."""
    out = [("Slug_HeadPivot", (0.0, J1, 0.0)), ("Slug_MiddlePivot", (0.0, MID, 0.0)),
           ("Slug_RearPivot", (0.0, J2, 0.0)), ("Slug_FootPivot", (0.0, J3, 0.0)),
           ("Slug_MantlePivot", (0.0, MID, MANTLE_PIVOT_Z))]
    for side, sx in SIDES:
        out.append((f"Slug_UpperFeelerPivot_{side}", (sx * STALK[0][0], STALK[0][1], STALK[0][2])))
        out.append((f"Slug_LowerFeelerPivot_{side}", (sx * LOWER[0][0], LOWER[0][1], LOWER[0][2])))
    return out


# ------------------------------------------------------------------ motion
# Mirrors poseSlugRig in entities/slugs/slugRig.ts, for the pose checks.
WAVE_SPEED = 3.2  # radians of wave phase per second
WAVE_LAG = 0.9  # phase from one segment to the next, head to tail
YAW = (0.14, 0.05, 0.14, 0.24)  # head, middle, rear, foot: yaw at the top of the wave
GLIDE = (0.12, 0.16)  # middle, foot: lengthwise stretch at the top of the glide
FEED_DIP = 0.06  # the head pitches face down by up to this while feeding
FEED_LEAN = 0.14  # and the eye stalks lean forward by up to this
FEELER = 0.16  # feeler wobble
UPPER_PITCH, LOWER_PITCH, LOWER_SWEEP = 0.48, 0.9, 1.8  # times the wobble

# ------------------------------------------------------------------ mantle
MANTLE_Y = (-0.43, 0.30)  # front and back edge along the body
MANTLE_SIDE = 0.86  # how far down the side the rim reaches (1 = the widest line)
MANTLE_ROUND = 2.2  # superellipse exponent of the outline (2 = oval)
LIP = 0.028  # the lip's clearance over the body: more than the parts turn against the mantle
FRONT_LIP = 0.016  # more over the head's top at the front edge, where the head bends under it
SHELL = 0.056  # the rim's thickness; the plateau sits lip + SHELL above the body
DOME = 0.12  # and rises by this much more toward the middle
MANTLE_SEGMENTS = 26
SPOTS = {  # node: [(along y, around s, radius)] on the plateau, >= 0.06 game units across
    "Slug_MantleSpot_L": [(-0.2, 0.1, 0.146)],
    "Slug_MantleSpot_R": [(0.09, -0.09, 0.146)],
}

# ------------------------------------------------------------------ face
EYE_R = (0.122, 0.118, 0.158)  # eye ball radii x, y, z: a tall oval 0.24 wide, 0.32 tall
# Eye centres: the feeler wobble rolls each stalk up to 0.16 rad about its
# root, which swings an eye 0.16 x its height above the root sideways, and
# the two stalks swing independently, so at times both swing inward. The
# eyes sit far enough apart that they never touch.
EYE_X, EYE_Y, EYE_Z = 0.222, -0.84, 0.53
STALK_R = (0.086, 0.076)  # base, top: >= 0.0715 everywhere
GLINT = 0.123  # round glint, nominal: it wraps the ball and shows about 0.098 across (0.0205 game units)


def _catmull(values, ys, y):
    """Catmull-Rom through (ys, values) at y, clamped at the ends."""
    n = len(ys)
    if y <= ys[0]:
        return values[0]
    if y >= ys[-1]:
        return values[-1]
    k = max(i for i in range(n - 1) if ys[i] <= y)
    y0, y1 = ys[k], ys[k + 1]
    t = (y - y0) / (y1 - y0)
    p0, p1, p2, p3 = (values[max(0, k - 1)], values[k], values[k + 1], values[min(n - 1, k + 2)])
    m1 = (p2 - p0) / 2
    m2 = (p3 - p1) / 2
    t2, t3 = t * t, t * t * t
    return (2 * t3 - 3 * t2 + 1) * p1 + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * p2 + (t3 - t2) * m2


def body_section(y):
    """(half width, top) of the core body at y."""
    ys = [r[0] for r in CORE]
    return _catmull([r[1] for r in CORE], ys, y), _catmull([r[2] for r in CORE], ys, y)


def _spow(x, e):
    return math.copysign(abs(x) ** e, x)


def _middle(top):
    """Height of a section's widest line (the belly is on the ground)."""
    return 0.42 * top


def section_point(w, top, alpha, shrink=1.0, lift=0.0):
    """Point (x, z) of a section at loft angle alpha (pi/2 is the top),
    scaled by `shrink` about its widest line and raised by `lift`."""
    ex, ezt, ezb = SECTION
    zm = _middle(top)
    c, sn = math.cos(alpha), math.sin(alpha)
    x = w * shrink * _spow(c, ex)
    z = zm + ((top - zm) * _spow(sn, ezt) if sn >= 0 else zm * _spow(sn, ezb)) * shrink
    return x, z + lift


def loft(part, material, rings, front, back, segments=SEGMENTS):
    """A closed body through rings [(y, half width, top, shrink, lift)],
    closed on poles `front` and `back` ((y, z) each)."""
    verts, ring_ids = [], []
    for y, w, top, s, lift in rings:
        ids = []
        for j in range(segments):
            x, z = section_point(w, top, math.pi / 2 + 2 * math.pi * j / segments, s, lift)
            ids.append(len(verts))
            verts.append(Vector((x, y, z)))
        ring_ids.append(ids)
    first = len(verts)
    verts.append(Vector((0.0, front[0], front[1])))
    last = len(verts)
    verts.append(Vector((0.0, back[0], back[1])))
    faces = [[first, ring_ids[0][(j + 1) % segments], ring_ids[0][j]] for j in range(segments)]
    for lower, upper in zip(ring_ids, ring_ids[1:]):
        faces.extend([lower[j], lower[(j + 1) % segments], upper[(j + 1) % segments], upper[j]]
                     for j in range(segments))
    faces.extend([ring_ids[-1][j], ring_ids[-1][(j + 1) % segments], last] for j in range(segments))
    # orient outward: a side quad must face away from the body axis
    a, b, c = (verts[i] for i in faces[segments][:3])
    centre = Vector((0.0, a.y, _middle(rings[0][2])))
    if (b - a).cross(c - a).dot(a - centre) < 0:
        faces = [list(reversed(f)) for f in faces]
    return part.add(verts, faces, material)


def core_ring(y, shrink=1.0):
    w, top = body_section(y)
    return (y, w, top, shrink, 0.0)


def face_rings():
    """The round face: the section shrinks about its widest line toward a
    pole FACE_CAP in front of FACE_Y, so the chin rounds up too."""
    w, top = body_section(FACE_Y)
    out = []
    for phi in (72, 47, 22):
        f = math.radians(phi)
        out.append((FACE_Y - FACE_CAP * math.sin(f), w, top, math.cos(f), 0.0))
    return out, (FACE_Y - FACE_CAP, _middle(top))


def tail_rings():
    """A soft round tail tip that curls up a little."""
    w, top = body_section(TAIL_Y)
    out = []
    for phi in (28, 56):
        f = math.radians(phi)
        t = math.sin(f)
        out.append((TAIL_Y + TAIL_CAP * t, w, top, math.cos(f), TAIL_CURL * t * t))
    return out, (TAIL_Y + TAIL_CAP, _middle(top) + TAIL_CURL)


def joint_dome(joint, direction):
    """The dome a segment carries past `joint` into its neighbour
    (`direction` +1 toward the tail, -1 toward the face): one ring of the
    neighbour's section shrunk toward its widest line, and a pole. Returns
    (rings in loft order, pole)."""
    w, _ = body_section(joint)
    ring = core_ring(joint + direction * w * math.sin(JOINT_DOME), math.cos(JOINT_DOME))
    end = joint + direction * w
    return [ring], (end, _middle(body_section(end)[1]))


def build_body(parts):
    """The four body segments, cut from one loft on shared rings at the
    joints, each with a dome into its neighbours. Returns the uncut loft,
    whose normals the segments take."""
    face, face_pole = face_rings()
    tail, tail_pole = tail_rings()
    head_back, head_pole = joint_dome(J1, 1)
    loft(parts["Slug_Head"], M["body2"], face + [core_ring(y) for y in HEAD_CORE] + head_back, face_pole,
         head_pole)
    segments = (("Slug_MiddleBody", M["body2"], J1, J2), ("Slug_RearBody", M["body"], J2, J3))
    for name, material, front, back in segments:
        before, front_pole = joint_dome(front, -1)
        after, back_pole = joint_dome(back, 1)
        loft(parts[name], material, before + [core_ring(front), core_ring(back)] + after, front_pole, back_pole)
    before, front_pole = joint_dome(J3, -1)
    loft(parts["Slug_Foot"], M["body"], before + [core_ring(J3), core_ring(TAIL_Y)] + tail, front_pole, tail_pole)

    from party_animals.kit import Part
    uncut = Part("uncut")
    stations = HEAD_CORE + (J2, J3, TAIL_Y)
    loft(uncut, M["body"], face + [core_ring(y) for y in stations] + tail, face_pole, tail_pole)
    return uncut


def place_pivots():
    """Put every pivot on its joint. Children keep their place in the world,
    so the rest pose and the meshes' design space do not change. Pivots
    carry no rotation or scale, so a child's location moves by the pivot's
    move. Locations are rounded to 1e-6, so the result does not depend on
    where the pivots were before: rerunning, or running on the rig with
    every pivot at the origin, gives the same file."""
    def rounded(v):
        return Vector(tuple(round(c, 6) + 0.0 for c in v))

    O = bpy.data.objects
    for name, target in pivot_targets():
        pivot = O[name]
        if pivot.rotation_euler.to_matrix() != pivot.rotation_euler.to_matrix().Identity(3) \
                or tuple(pivot.scale) != (1.0, 1.0, 1.0):
            raise RuntimeError(f"{name}: a pivot must carry no rotation or scale")
        local = rounded(pivot.parent.matrix_world.inverted() @ Vector(target))
        delta = local - pivot.location
        for child in pivot.children:
            child.location = rounded(child.location - delta)
        pivot.location = local
        bpy.context.view_layer.update()


def _design_verts(obj, space):
    matrix = space[obj.name]
    return [matrix @ v.co for v in obj.data.vertices]


def uncut_normals(objs, uncut, space, tolerance=1e-5):
    """Every vertex of a segment that lies on the uncut loft takes its
    smooth normal (as horse.py's `shared_normals`), so a joint ring shades
    like the body around it instead of leaning into the dome behind it.
    Dome vertices keep their own normals."""
    from party_animals.kit import Surface
    surface = Surface(uncut)
    tree = KDTree(len(surface.verts))
    for i, v in enumerate(surface.verts):
        tree.insert(v, i)
    tree.balance()
    for obj in objs:
        to_design = space[obj.name].to_3x3().inverted().transposed()
        to_local = space[obj.name].to_3x3().transposed()
        normals = []
        for p, v in zip(_design_verts(obj, space), obj.data.vertices):
            _, index, dist = tree.find(p)
            n = surface.normals[index] if dist < tolerance else (to_design @ v.normal).normalized()
            normals.append((to_local @ n).normalized())
        obj.data.normals_split_custom_set_from_vertices(normals)


# ------------------------------------------------------------------ body-surface coordinates
class BodyMap:
    """The core body surface by (y, s): y along the body, s the arc length
    around the section from the top line (positive toward +X). `point`
    returns the surface point and outward normal."""

    def __init__(self):
        self.cache = {}

    def table(self, y):
        key = round(y, 4)
        if key not in self.cache:
            w, top = body_section(y)
            alphas = [math.pi / 2 - math.pi * k / 400 for k in range(301)]  # top, down the +X side
            pts = [section_point(w, top, a) for a in alphas]
            arc = [0.0]
            for p, q in zip(pts, pts[1:]):
                arc.append(arc[-1] + math.hypot(q[0] - p[0], q[1] - p[1]))
            widest = arc[200]  # alpha = 0
            self.cache[key] = (alphas, arc, widest, w, top)
        return self.cache[key]

    def widest(self, y):
        return self.table(y)[2]

    def surface(self, y, s):
        alphas, arc, _, w, top = self.table(y)
        d = abs(s)
        k = 0
        while k < len(arc) - 2 and arc[k + 1] < d:
            k += 1
        f = (d - arc[k]) / max(arc[k + 1] - arc[k], 1e-9)
        a = alphas[k] + (alphas[k + 1] - alphas[k]) * min(1.0, f)
        x, z = section_point(w, top, a)
        return Vector((math.copysign(x, s) if s != 0 else x, y, z))

    def point(self, y, s, h=0.0):
        p = self.surface(y, s)
        e = 1e-3
        dy = self.surface(y + e, s) - self.surface(y - e, s)
        ds = self.surface(y, s + e) - self.surface(y, s - e)
        n = dy.cross(ds).normalized()
        if n.dot(p - Vector((0.0, y, _middle(body_section(y)[1])))) < 0:
            n = -n
        return p + n * h, n


def lip(y, s):
    """Clearance of the mantle's lip over the body at (y, s): LIP, plus
    FRONT_LIP over the top of the front edge."""
    from party_animals.kit import smoothstep
    return LIP + FRONT_LIP * smoothstep(-0.24, -0.44, y) * (1.0 - smoothstep(0.08, 0.26, abs(s)))


def mantle_rho(body, y, s):
    """Where (y, s) lies in the mantle outline: 0 at the centre, 1 on it."""
    yc = (MANTLE_Y[0] + MANTLE_Y[1]) / 2
    ay = (MANTLE_Y[1] - MANTLE_Y[0]) / 2
    n = MANTLE_ROUND
    return (abs((y - yc) / ay) ** n + abs(s / (MANTLE_SIDE * body.widest(y))) ** n) ** (1 / n)


def mantle_top(body, y, s):
    """Height of the mantle's top over the body: the lip and the rim's
    thickness, plus a soft dome toward the middle."""
    rho = min(1.0, mantle_rho(body, y, s))
    return lip(y, s) + SHELL + DOME * (1.0 - rho * rho) ** 1.5


def mantle_outline(kit, body, count):
    """Closed outline of the mantle in (y, s), evenly spaced, with outward
    normals in the same plane."""
    yc = (MANTLE_Y[0] + MANTLE_Y[1]) / 2
    ay = (MANTLE_Y[1] - MANTLE_Y[0]) / 2
    dense = []
    for k in range(720):
        t = 2 * math.pi * k / 720
        u = _spow(math.cos(t), 2 / MANTLE_ROUND)
        v = _spow(math.sin(t), 2 / MANTLE_ROUND)
        y = yc + ay * u
        dense.append(Vector((y, v * MANTLE_SIDE * body.widest(y), 0.0)))
    pts = kit._resample_closed(dense, count)
    out = []
    n = len(pts)
    for j, p in enumerate(pts):
        t = pts[(j + 1) % n] - pts[j - 1]
        normal = Vector((t.y, -t.x, 0.0)).normalized()
        if normal.dot(p - Vector((yc, 0.0, 0.0))) < 0:
            normal = -normal
        out.append((Vector((p.x, p.y)), Vector((normal.x, normal.y))))
    return out, Vector((yc, 0.0))


def build_mantle(kit, part, material, body):
    """The mantle shell: a domed plateau, a rolled rim, an undercut.

    Rings are (fraction of the outline from the centre, or None and an
    in-surface offset outward from the outline, then the height over the
    body: None for the domed top, or (times the local lip, plus)). The rim
    is a round lip: the plateau rolls over to the lip's outermost point and
    back under it to the lip's bottom, a clearance above the body, and the
    undercut dives steeply into the body, so the body only ever meets the
    mantle under the lip."""
    rings = [(0.36, 0.0, None), (0.7, 0.0, None), (None, -0.055, None), (None, -0.012, (1, SHELL - 0.012)),
             (None, 0.012, (1, SHELL * 0.5)), (None, -0.004, (1, 0.004)), (None, -0.034, (0, -0.05))]
    outline, centre = mantle_outline(kit, body, MANTLE_SEGMENTS)
    verts = [body.point(centre.x, centre.y, mantle_top(body, centre.x, centre.y))[0]]
    ids = [[0]]
    for frac, u, height in rings:
        ring = []
        for p, n in outline:
            q = centre + (p - centre) * frac if frac is not None else p + n * u
            h = mantle_top(body, q.x, q.y) if height is None else height[0] * lip(q.x, q.y) + height[1]
            ring.append(len(verts))
            verts.append(body.point(q.x, q.y, h)[0])
        ids.append(ring)
    count = len(outline)
    faces = [[0, ids[1][j], ids[1][(j + 1) % count]] for j in range(count)]
    for lower, upper in zip(ids[1:], ids[2:]):
        faces.extend([lower[j], upper[j], upper[(j + 1) % count], lower[(j + 1) % count]] for j in range(count))
    a, b, c = (verts[i] for i in faces[0])
    if (b - a).cross(c - a).z < 0:
        faces = [list(reversed(f)) for f in faces]
    return part.add(verts, faces, material)


def build_spot(part, material, body, y0, s0, radius, segments=16):
    """A round cream spot on the mantle's plateau: a flat top that follows
    the dome, a crisp shoulder and a rim tucked under the mantle."""
    lift, tuck, shoulder = 0.013, 0.014, 0.016
    verts = [body.point(y0, s0, mantle_top(body, y0, s0) + lift)[0]]
    ids = [[0]]
    for r, h in ((radius * 0.55, lift), (radius, lift), (radius + shoulder * 0.5, lift * 0.4),
                 (radius + shoulder, -tuck)):
        ring = []
        for j in range(segments):
            a = 2 * math.pi * j / segments
            y, s = y0 + r * math.cos(a), s0 + r * math.sin(a)
            ring.append(len(verts))
            verts.append(body.point(y, s, mantle_top(body, y, s) + h)[0])
        ids.append(ring)
    faces = [[0, ids[1][j], ids[1][(j + 1) % segments]] for j in range(segments)]
    for lower, upper in zip(ids[1:], ids[2:]):
        faces.extend([lower[j], upper[j], upper[(j + 1) % segments], lower[(j + 1) % segments]]
                     for j in range(segments))
    a, b, c = (verts[i] for i in faces[0])
    if (b - a).cross(c - a).z < 0:
        faces = [list(reversed(f)) for f in faces]
    return part.add(verts, faces, material)


def build(kit, party_style):
    place_pivots()
    objects = list(bpy.data.objects)
    space = kit.design_space(objects)
    parts = {o.name: kit.Part(o.name) for o in objects if o.type == "MESH"}
    body = BodyMap()

    uncut = build_body(parts)

    build_mantle(kit, parts["Slug_Mantle"], M["mantle"], body)
    for name, items in SPOTS.items():
        for y0, s0, radius in items:
            build_spot(parts[name], M["spot"], body, y0, s0, radius)

    # eye stalks: one chunky stalk per side from deep in the head (its root
    # on the stalk's pivot), splayed in a soft V, to a big ink eye ball; the
    # tip slice is the top of the same stalk
    for side, sx in SIDES:
        base, mid = (Vector((sx * p[0], p[1], p[2])) for p in STALK)
        eye_c = Vector((sx * EYE_X, EYE_Y, EYE_Z))
        kit.sliced_tail([base, mid, eye_c], lambda t: STALK_R[0] + (STALK_R[1] - STALK_R[0]) * t,
                        [(parts[f"Slug_UpperFeeler_{side}"], M["body2"]),
                         (parts[f"Slug_UpperFeelerTip_{side}"], M["body2"])],
                        samples=1, segments=kit.LEG_SEGMENTS, cap_rings=1)
        kit.blob(parts[f"Slug_Eye_{side}"], M["eye"], eye_c, *EYE_R, ex=0.95, ey=0.95, ez=0.95, res=4)
        ball = kit.Surface(parts[f"Slug_Eye_{side}"])
        # a round glint up, forward and to the viewer's upper left (world
        # -X) on both eyes, toward the rim so most of the eye stays ink
        target = eye_c + Vector((-0.55, -0.6, 0.8)).normalized()
        kit.pad(parts[f"Slug_EyeGlint_{side}"], M["glint"], ball, target, eye_c, GLINT * 0.5, GLINT * 0.5, 0.012,
                u_hint=(0, 0, 1), rim=0.008, segments=16, rings=(0.0, 0.8, 1.0), lift=(1.0, 0.75, None))

    # lower feelers: a stalk from its root (the pivot) deep in the face out
    # through the face's front corner, its end inside a round knob
    for side, sx in SIDES:
        root, out, knob = (Vector((sx * p[0], p[1], p[2])) for p in LOWER)
        kit.tube(parts[f"Slug_LowerFeeler_{side}"], M["body2"], [root, out, knob],
                 [LOWER_R[0], LOWER_R[0], LOWER_R[0]], segments=kit.LEG_SEGMENTS, cap_rings=1)
        r = LOWER_R[1]
        kit.lathe(parts[f"Slug_LowerFeelerTip_{side}"], M["body2"], kit.frame_from(knob, knob - out),
                  [(r * math.sin(math.radians(a)), -r * math.cos(math.radians(a))) for a in (0, 50, 90, 130, 180)],
                  segments=kit.LEG_SEGMENTS)

    # blush: one soft pink oval on each cheek (the Mouth node carries both),
    # lifted more than on big animals: the slug renders at 0.21
    head_c = Vector((0.0, -0.66, 0.17))
    head = kit.Surface(parts["Slug_Head"])
    for side, sx in SIDES:
        kit.pad(parts["Slug_Mouth"], M["foot"], head, head_c + Vector((sx * 0.2, -0.3, -0.01)), head_c, 0.085, 0.11,
                0.014, u_hint=(0, 0, 1), rim=0.01, segments=12, rings=(0.0, 0.6, 1.0), lift=(1.0, 0.8, None))

    kit.rebuild_all(parts, space)
    uncut_normals([bpy.data.objects[name] for name in BODY], uncut, space)
    kit.apply_colours(party_style, COLOURS)


# ------------------------------------------------------------------ code poses
def _yaw(v, angle):
    """Rotate a three.js vector about +Y (Euler y), as Object3D.rotation.y."""
    c, s = math.cos(angle), math.sin(angle)
    return Vector((v.x * c + v.z * s, v.y, -v.x * s + v.z * c))


def body_pose(kit, w, glide=0.0, tail_glide=0.0, wave=1.0, feeding=0.0, dip=0.0):
    """What poseSlugRig writes on the body pivots at wave phase `w`, with
    the body-wave blend `wave`, the glide and tail glide (0 to 1) and the
    feeding dip (0 to 1), as kit.apply_pose offsets. The middle turns and
    stretches about its own pivot, which stays put; the head and rear pivots
    ride on its two ends, the foot pivot on the rear's back end, the mantle
    on the middle."""
    O = bpy.data.objects
    rest = {name: kit.three_local(O[name])[0] for name in
            ("Slug_HeadPivot", "Slug_MiddlePivot", "Slug_RearPivot", "Slug_FootPivot", "Slug_MantlePivot")}
    yaw = [a * wave * math.sin(w - k * WAVE_LAG) for k, a in enumerate(YAW)]
    stretch = 1.0 + GLIDE[0] * glide * wave
    foot_stretch = 1.0 + GLIDE[1] * tail_glide * wave
    mid = rest["Slug_MiddlePivot"]

    def carry(anchor, posed, angle, k, point):
        v = point - anchor
        return posed + _yaw(Vector((v.x, v.y, v.z * k)), angle)

    rear = carry(mid, mid, yaw[1], stretch, rest["Slug_RearPivot"])
    foot = carry(rest["Slug_RearPivot"], rear, yaw[2], 1.0, rest["Slug_FootPivot"])
    head = carry(mid, mid, yaw[1], stretch, rest["Slug_HeadPivot"])
    mantle = carry(mid, mid, yaw[1], stretch, rest["Slug_MantlePivot"])
    return {
        "Slug_MiddlePivot": {"rot": (0.0, yaw[1], 0.0), "scale": (1.0, 1.0, stretch)},
        "Slug_HeadPivot": {"pos": head - rest["Slug_HeadPivot"], "rot": (-FEED_DIP * feeding * dip, yaw[0], 0.0)},
        "Slug_RearPivot": {"pos": rear - rest["Slug_RearPivot"], "rot": (0.0, yaw[2], 0.0)},
        "Slug_FootPivot": {"pos": foot - rest["Slug_FootPivot"], "rot": (0.0, yaw[3], 0.0),
                           "scale": (1.0, 1.0, foot_stretch)},
        "Slug_MantlePivot": {"pos": mantle - rest["Slug_MantlePivot"], "rot": (0.0, yaw[1], 0.0)},
    }


def feelers(waves, feeding=0.0, extra=None):
    """Feeler offsets for wobbles `waves` (upper L, upper R, lower L, lower
    R; each -1 to 1 of FEELER): the eye stalks pitch and roll about their
    roots and lean forward while feeding, the lower feelers pitch and sweep
    side to side."""
    out = dict(extra or {})
    for k, (name, side) in enumerate((("Upper", "L"), ("Upper", "R"), ("Lower", "L"), ("Lower", "R"))):
        f = FEELER * waves[k]
        flip = -1.0 if k % 2 == 0 else 1.0
        if name == "Upper":
            rot = (f * UPPER_PITCH - FEED_LEAN * feeding, 0.0, f * flip)
        else:
            rot = (f * LOWER_PITCH, f * LOWER_SWEEP * flip, 0.0)
        out[f"Slug_{name}FeelerPivot_{side}"] = rot
    return out


def pose_table(kit):
    """Extremes of poseSlugRig: creep at sixteen wave phases with the glide
    at both ends, feeler wobbles, and feeding (the body wave runs at 0.18)
    at the deepest dip."""
    poses = {"rest": {}}
    for k in range(16):
        w = k * math.pi / 8
        for g in (0.0, 1.0):
            poses[f"creep {k * 22.5:5.1f} deg glide {g:.0f}"] = body_pose(kit, w, g, g)
    for k, waves in enumerate(((1, 1, 1, 1), (-1, -1, -1, -1), (1, -1, 1, -1), (-1, 1, -1, 1))):
        poses[f"feelers {k}"] = feelers(waves, 0.0, body_pose(kit, math.pi / 2, 1.0, 1.0))
    for k in range(4):
        w = k * math.pi / 2
        waves = (1, -1, -1, 1) if k % 2 else (-1, 1, 1, -1)
        poses[f"feed w{k * 90}"] = feelers(waves, 1.0, body_pose(kit, w, 1.0, 1.0, wave=0.18, feeding=1.0, dip=1.0))
    return poses


def _rest_pose(rest):
    O = bpy.data.objects
    for o in O:
        o.matrix_basis = rest[o.name]
    bpy.context.view_layer.update()


def seam_report(kit, poses):
    """Every joint in every pose: how far either segment's joint ring
    stands out of the other segment's closed surface (the step a seam
    shows; at rest 0, in a bend the other's dome fills the gap), and how
    far the two rings part (the dome showing on the inside of the bend)."""
    O = bpy.data.objects
    rest = {o.name: o.matrix_basis.copy() for o in O}
    rings = {}
    for a, b, y in JOINTS:
        for name in (a, b):
            m = O[name].matrix_world
            rings[(name, y)] = [i for i, v in enumerate(O[name].data.vertices) if abs((m @ v.co).y - y) < 1e-4]
            if len(rings[(name, y)]) != SEGMENTS:
                raise RuntimeError(f"{name}: {len(rings[(name, y)])} vertices on the joint ring at y = {y}")
    worst = {y: (0.0, 0.0, "") for _, _, y in JOINTS}
    for label, offsets in poses.items():
        _rest_pose(rest)
        kit.apply_pose(offsets)
        dg = bpy.context.evaluated_depsgraph_get()
        meshes = {name: kit._world_mesh(O[name], dg) for name in BODY}
        trees = {name: BVHTree.FromPolygons(*meshes[name]) for name in BODY}
        for a, b, y in JOINTS:
            step = 0.0
            for one, other in ((a, b), (b, a)):
                for i in rings[(one, y)]:
                    p = meshes[one][0][i]
                    loc, normal, _, dist = trees[other].find_nearest(p)
                    if (p - loc).dot(normal) > 0:
                        step = max(step, dist)
            ra = [meshes[a][0][i] for i in rings[(a, y)]]
            rb = [meshes[b][0][i] for i in rings[(b, y)]]
            opening = max(min((p - q).length for q in rb) for p in ra)
            if step > worst[y][0]:
                worst[y] = (step, max(opening, worst[y][1]), label)
            else:
                worst[y] = (worst[y][0], max(opening, worst[y][1]), worst[y][2])
    _rest_pose(rest)
    print("CHECK seams (model units; ring standing out of its neighbour, worst pose; widest opening): " + ", ".join(
        f"y {y:+.2f} step {s:.4f} ({label.strip()}) opening {o:.3f}" + (" <-- STEP" if s > 0.012 else "")
        for y, (s, o, label) in worst.items()))


def sole_report(kit, poses):
    """The lowest point of every body segment in every pose: the sole stays
    within 0.03 of the ground (GAME_ART "Rig contract")."""
    O = bpy.data.objects
    rest = {o.name: o.matrix_basis.copy() for o in O}
    lows, highs = {}, {}
    for label, offsets in poses.items():
        _rest_pose(rest)
        kit.apply_pose(offsets)
        dg = bpy.context.evaluated_depsgraph_get()
        for name in BODY:
            z = min(v.z for v in kit._world_mesh(O[name], dg)[0])
            if z < lows.get(name, (1e9, ""))[0]:
                lows[name] = (z, label)
            if z > highs.get(name, (-1e9, ""))[0]:
                highs[name] = (z, label)
    _rest_pose(rest)
    bad = any(abs(v) > 0.03 for v, _ in list(lows.values()) + list(highs.values()))
    print("CHECK sole (lowest point of each segment, lowest and highest over the poses): " + ", ".join(
        f"{name[5:]} {lows[name][0]:+.3f} ({lows[name][1].strip()}) / {highs[name][0]:+.3f}" for name in BODY)
          + (" <-- OFF THE GROUND" if bad else ""))


def island_report(names, scale, minimum):
    """Narrowest width across each island of `names` at the runtime scale
    (spots, glints, blush), as kit.thickness_report measures it."""
    import bmesh
    dirs = []
    for i in range(300):
        z = 1 - (i + 0.5) / 300
        r = math.sqrt(1 - z * z)
        a = i * 2.399963
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    out = []
    for name in names:
        bm = bmesh.new()
        bm.from_mesh(bpy.data.objects[name].data)
        bm.transform(bpy.data.objects[name].matrix_world)
        bm.faces.ensure_lookup_table()
        seen = set()
        for f in bm.faces:
            if f.index in seen:
                continue
            stack, island = [f], []
            while stack:
                g = stack.pop()
                if g.index in seen:
                    continue
                seen.add(g.index)
                island.append(g)
                stack.extend(h for e in g.edges for h in e.link_faces if h.index not in seen)
            pts = list({v.co.copy().freeze() for g in island for v in g.verts})
            widths = [(max(p.dot(d) for p in pts) - min(p.dot(d) for p in pts), d) for d in dirs]
            _, dmin = min(widths, key=lambda w: w[0])
            across = min(w for w, d in widths if abs(d.dot(dmin)) < 0.1) * scale
            out.append(f"{name} {across:.3f}" + ("" if across >= minimum else " <--"))
        bm.free()
    print(f"CHECK across (game units, at least {minimum}): " + ", ".join(out))


def lip_report(kit, poses):
    """How far the body reaches through the visible mantle (lip, rim and
    plateau) in each pose: the vertices outside the body segments under it
    at rest must stay outside (positive clearance), and the undercut's open
    edge, inside them at rest, must stay inside (negative)."""
    O = bpy.data.objects
    rest = {o.name: o.matrix_basis.copy() for o in O}
    mantle = O["Slug_Mantle"]
    visible = None
    out, hidden = [], []
    for label, offsets in poses.items():
        for o in O:
            o.matrix_basis = rest[o.name]
        kit.apply_pose(offsets)
        dg = bpy.context.evaluated_depsgraph_get()
        trees = []
        for name in ("Slug_Head", "Slug_MiddleBody", "Slug_RearBody"):
            verts, polys = kit._world_mesh(O[name], dg)
            trees.append(BVHTree.FromPolygons(verts, polys))
        pts = [mantle.matrix_world @ v.co for v in mantle.data.vertices]

        def clearance(p):
            best = 1e9
            for tree in trees:
                loc, normal, _, dist = tree.find_nearest(p)
                if loc is not None:
                    best = min(best, -dist if (p - loc).dot(normal) < 0 else dist)
            return best

        values = [clearance(p) for p in pts]
        if visible is None:
            visible = [i for i, v in enumerate(values) if v > 0.0]
            buried = [i for i, v in enumerate(values) if v <= 0.0]
        worst = min(values[i] for i in visible)
        out.append((worst, label))
        hidden.append((max(values[i] for i in buried), label))
    for o in O:
        o.matrix_basis = rest[o.name]
    bpy.context.view_layer.update()
    out.sort()
    print("CHECK mantle clearance (model units, visible mantle vertices; worst first): "
          + ", ".join(f"{label.strip()} {v:+.3f}" for v, label in out[:6])
          + (" <-- BODY THROUGH MANTLE" if out[0][0] < -0.004 else ""))
    hidden.sort(reverse=True)
    print("CHECK mantle undercut edge inside the body (model units; worst first): "
          + ", ".join(f"{label.strip()} {v:+.3f}" for v, label in hidden[:4])
          + (" <-- UNDERCUT SHOWS" if hidden[0][0] > 0.0 else ""))


def check(kit):
    kit.size_report(PREFIX, REFERENCE, scale=SCALE)
    island_report(["Slug_MantleSpot_L", "Slug_MantleSpot_R"], SCALE, 0.06)
    island_report(list(GLINT_NODES), SCALE, kit.GLINT_MINIMUM)
    island_report(["Slug_Mouth"], SCALE, kit.THICKNESS_MINIMUM)
    kit.proportion_report("Slug_MiddleBody", ["Slug_Head"])
    kit.triangle_report(PREFIX, BUDGET)
    kit.thickness_report(PREFIX, SCALE, floors=dict.fromkeys(GLINT_NODES, kit.GLINT_MINIMUM))
    # The slug has no legs: "legs" is how deep the rear reaches into the
    # middle, "head" how deep the head reaches into it, "foot" the lowest
    # point of the body, "tail" the mantle in the middle; the joints are the
    # stalks and lower feelers in the head and the foot in the rear.
    poses = pose_table(kit)
    joints = [(f"Slug_{kind}_{side}", "Slug_Head") for kind in ("UpperFeeler", "LowerFeeler") for side in "LR"]
    joints += [("Slug_LowerFeeler_L", "Slug_LowerFeelerTip_L"), ("Slug_Foot", "Slug_RearBody")]
    kit.procedural_report("Slug_MiddleBody", "Slug_Head", ["Slug_RearBody"], list(BODY), ["Slug_Mantle"], poses,
                          joints=joints)
    seam_report(kit, poses)
    sole_report(kit, poses)
    lip_report(kit, poses)
    eye_gap_report(kit)


def eye_gap_report(kit):
    """Closest approach of the two eyes when both stalks swing inward (and
    outward), as the independent feeler wobbles can line up, with the
    feeding lean and without."""
    O = bpy.data.objects
    rest = {o.name: o.matrix_basis.copy() for o in O}
    out = []
    for label, sign in (("inward", 1), ("outward", -1)):
        for feeding in (0.0, 1.0):
            kit.apply_pose(feelers((sign, sign, sign, sign), feeding))
            m = kit.pose_metrics("Slug_Head", None, ["Slug_RearBody"], ["Slug_Head"],
                                 joints=[("Slug_Eye_L", "Slug_Eye_R")])
            gap = -m["joints"][0]  # pose_metrics: positive = reaching inside
            out.append(f"{label} feeding {feeding:.0f} {gap:+.3f}" + (" <-- EYES TOUCH" if gap < 0.01 else ""))
            _rest_pose(rest)
    print("CHECK eye gap (model units): " + ", ".join(out))
