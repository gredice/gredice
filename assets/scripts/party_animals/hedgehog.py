"""Hedgehog: a round party-toy hedgehog in a coat of soft spine tufts.

The hedgehog is animated by GLB clips only (HedgehogIdle, HedgehogWalk,
HedgehogSniff); entities/hedgehogs/Hedgehog.tsx moves and turns the whole
group and never poses a node. Every clip's first frame is the stored rest,
so it is designed in HedgehogIdle frame 1: Blender world, +Z up, facing +Y
(runtime -Z, see sampleHedgehogVisit's yaw), feet on z = 0. The leg pivots
have no L/R names: LegPivot0 and 1 are the hind legs, 2 and 3 the front
legs. HedgehogIdle breathes by scaling Hedgehog_BodyPivot 2.5% in z,
HedgehogWalk swings the leg pivots 0.28 rad about local X and bobs the body
0.005, and HedgehogSniff dips the head pivot 0.16 rad and turns it 0.07.
Hedgehog.tsx draws the GLB at its own size, so 0.03 game units is 0.03
model units: the hedgehog is a small critter, a little lower than the
squirrel in the game.

A small family figurine like the squirrel and the frog: one bean body, one
big round head that overlaps it, big ink eyes with a glint at the upper
left, pink blush, small round ears and stub feet. The face is a cream mask
(the head ball) with a short cream snout and an ink nose button, and the
ears sit at its top corners like the avatar's: thick cream discs half sunk
into the head, their pink lining (a pad that follows the disc's outline)
turned forward and up so it shows from the game camera. The coat radiates
from the face, like the spines of the team's hedgehog avatar: a conker cap
hugs the crown and the back of the head and ends in a fringe round the
face (nine rounded points, one in the middle of the brow), and 22 fat
conker tufts stand in rows on the cap and the body at a growing angle from
the face axis, each leaning away from the face and over the roots of the
next row like a shingle. A tuft is the tangent hull of a buried base
circle and a round tip (`tuft`), 8 segments round, so it reads as a soft
chunky spine and not a needle, and its section is wider across than it
stands. Rows alternate their tufts round the axis, and the tufts along the
middle of the back are the biggest and stand tallest, so from behind the
coat is one round, spiky dome rather than a flat block. Only the tufts on
the outline (the crown row that frames the face, the outer flank tufts and
the rump) have a nut caramel tip, coloured from where the side meets the
round tip, so the colour edge lies on a curved outline; tips on every tuft
read as an even grid of dots from behind (a pinecone). The flank tufts lie
flatter (`side_rise`), so the coat stays within the old width, and the
crown keeps to 26 degrees either side of the top, with the ears outside
it: hedgehogModel.unit.ts bounds the head's turned bounding box in
HedgehogSniff, which a wider crown pushed past 0.25. The head tufts sink
deeper than the body's, so they pass through the cap at a steep angle and
the seam does not z-fight. No tufts on the cheeks (GAME_ART face kit: no
spikes or cheek tufts on the head silhouette) and no smile (a tube 0.03
game units thick would be a third of the snout's width).

Colours are the autumn hedgehog roles (GAME_ART "Seasonal roles"): conker
for the coat, nut caramel for the tuft tips and acorn cap for the feet,
with the animal cream, blush, ink and glint roles. The rig has one
material, `Material.Hedgehog.Palette`, whose base colour is the "Color"
attribute, and each node keeps it (one material per node), so each face
carries its colour as a vertex colour (`rebuild_coloured`). One material
means one roughness: 0.55 (satin, a painted toy) for coat, face and eyes
alike, between the face kit's 0.35 gloss on the eyes and the 0.8 of fur;
the modelled glint carries the eyes' shine. Because the face details are
vertex colours inside the head primitive, the game keeps this model at its
authored geometry at every distance (`cloneHedgehogModel` opts it out of
the derived model LOD): simplification would sink the eye, glint and
lining pads under the surfaces they sit on.

The feet are round mittens (acorn cap) that rise from the sole to just
under the leg pivot, tucked in along the swing axis (local X) so they
stand under the belly; the leg runs from the paw's open rim to a ring on
the pivot and on as a cone into the body. The bean's rump is about 10%
wider than its chest, and its low chest reaches forward under the head to
hold the front leg tops.

`check` measures attachment and proportions on the closed core forms (the
bean, the head ball and the snout), on objects it makes and never saves:
the tufts' buried, open bases inside the body node would otherwise count as
surfaces. It also reports, at every frame of each clip, the bounds
hedgehogModel.unit.ts takes (each mesh's box turned with its node), and
holds the glints, islands of Hedgehog_Head picked by their colour, to
kit.GLINT_MINIMUM and the node's other islands to 0.03
(`head_island_report`).
"""

import math

import bmesh
import bpy
from mathutils import Vector

PREFIX = "Hedgehog_"
SCALE = 1.0  # Hedgehog.tsx draws the GLB at its own size
BUDGET = 2000  # small critter (GAME_ART "Budget and detail")
# The branch-point model (32f6305e9, before #5874) at its runtime scale 1, in HedgehogIdle frame 1:
# width x, length y, height z in game units (size_report compares at SCALE).
REFERENCE = (0.2283, 0.4312, 0.2391)
# The GLB this design replaces (the in-place party pass, cf7ea9c9f), in
# model units (game units too, at scale 1).
REPLACED = (0.2237, 0.4336, 0.2596)

PALETTE = "Material.Hedgehog.Palette"
ROUGHNESS = 0.55

# On-screen colour of a sunlit face (GAME_ART.md), written as vertex colours
# (the albedo from party_style.screen_to_albedo) into the one palette.
COLOURS = {
    "coat": "#c4683a",  # conker: the cap and the skin under the tufts
    "spine": "#c4683a",  # conker: the tufts
    "tip": "#dc9a4c",  # nut caramel: the tuft tips
    "paw": "#c28a50",  # acorn cap: the feet
    "cream": "#f2e0c0",  # cream fur: face and snout
    "pink": "#f59a92",  # blush
    "ink": "#5c4590",  # eyes, nose
    "glint": "#fff4dc",
}

# body: a squat bean, its belly flat; the low chest reaches forward under
# the head to hold the front leg tops (`chest`)
BODY_C = Vector((0.0, -0.04, 0.11))
BODY = dict(rx=0.078, ry=(0.096, 0.15), rz=(0.091, 0.073), ex=0.88, ey=0.88, ez=(0.55, 0.9), res=(4, 3, 3),
            taper={"y": ("x", -0.1)})  # the rump about 10% wider than the chest
CHEST_REACH, CHEST_WIDEN = 0.09, 0.15
# head: one big round form, a little narrower toward the snout, carried low
HEAD_C = Vector((0.0, 0.112, 0.119))
HEAD = dict(rx=0.097, ry=(0.092, 0.09), rz=(0.087, 0.09), ex=0.92, ey=0.95, ez=0.92, res=(5, 4, 5),
            taper={"y": ("x", -0.07)})
SNOUT_AT = Vector((0.0, 0.08, -0.035))  # from the head centre
SNOUT = dict(rx=0.042, ry=(0.045, 0.036), rz=(0.034, 0.034), ex=0.9, ez=0.9, res=(3, 2, 2))
NOSE_AT = Vector((0.0, 0.037, 0.008))  # from the snout centre
NOSE = (0.019, 0.016, 0.017)  # 0.032 to 0.038 across

# the cap: a shell round an axis tilted 30 degrees back from straight up
CAP_UP = Vector((0.0, -0.5, 0.866))
CAP_LIFT, CAP_DOME = 0.008, 0.01
FRINGE_LOBES = 9

TUFT_SEGMENTS = 8
TUFT_TIP = 0.018  # tip radius: 0.03 game units across after the 0.85 section
TUFT_SECTION = (1.2, 0.85)  # wider across than it stands
TUFT_SINK = 0.02
HEAD_TUFT_SINK = 0.032  # through the cap at a steeper angle, so the seam does not z-fight
# The coat radiates from the face: rows of tufts at a growing angle from the
# face axis, each leaning away from the face.
# Rows: (theta from the face axis, [phi round it from straight up...],
# base radius, rise, sweep, |phi| from which the tufts have a caramel tip or
# None), angles in degrees.
BODY_AXIS = Vector((0.0, 1.0, 0.3))
BODY_ROWS = [
    (60.0, [-78.0, 0.0, 78.0], 0.042, 0.034, 0.038, 70.0),  # behind the head
    (88.0, [-100.0, -50.0, 0.0, 50.0, 100.0], 0.048, 0.042, 0.044, 90.0),  # the top of the dome
    (120.0, [-76.0, -26.0, 26.0, 76.0], 0.046, 0.038, 0.042, 70.0),
    (148.0, [-34.0, 34.0], 0.04, 0.018, 0.034, 0.0),  # the rump
]
HEAD_AXIS = Vector((0.0, 1.0, 0.15))
HEAD_ROWS = [  # on the crown and the back of the head, standing on the cap
    (66.0, [-26.0, 0.0, 26.0], 0.038, 0.026, 0.03, 0.0),  # the crown over the face
    (94.0, [-40.0, 0.0, 40.0], 0.046, 0.032, 0.038, None),
    (124.0, [-26.0, 26.0], 0.048, 0.03, 0.04, None),
]

# eyes: the squirrel's construction, about the size the critters show in the
# game (squirrel 0.068 tall, rabbit 0.079); the glint pad's rim tucks under
# the eye, so about 0.02 of it shows (kit.GLINT_MINIMUM), 0.38 of the eye's
# width
EYE_AT = Vector((0.046, 0.09, 0.016))  # from the head centre, x mirrored
EYE_H, EYE_W = 0.08, 0.064  # 45% of the head height (critters: about half)
GLINT = 0.0235
GLINT_UP, GLINT_SIDE = 0.18, 0.08
BLUSH_AT = Vector((0.07, 0.068, -0.03))
BLUSH_H, BLUSH_W = 0.037, 0.052

# ears: small round cream discs at the top corners of the face, the pink
# lining turned forward and up
EAR_AT = (64.0, 54.0)  # theta from HEAD_AXIS, phi from straight up (x mirrored)
EAR_R, EAR_T = 0.027, 0.015  # radius, half thickness
EAR_FACING = Vector((0.3, 0.75, 0.6))  # x mirrored
EAR_SINK = 0.012
LINING_R = 0.018
EAR_SEGMENTS = 10

LEG_INWARD = 0.04  # along the swing axis, under the belly
LEG_R = 0.019
LEG_ABOVE = 0.06  # the stub's cone reaches this far above the pivot
PAW_R, PAW_H = 0.03, 0.04
FOOT_SEGMENTS = 8


def face_dir(axis, up, theta, phi):
    """Unit direction `theta` degrees from `axis`, turned `phi` degrees round
    it from `up`, and the direction of growing theta there (away from the
    face)."""
    c = Vector(axis).normalized()
    e1 = Vector(up) - c * Vector(up).dot(c)
    e1.normalize()
    e2 = c.cross(e1).normalized()
    t, p = math.radians(theta), math.radians(phi)
    u = e1 * math.cos(p) + e2 * math.sin(p)
    return c * math.cos(t) + u * math.sin(t), -c * math.sin(t) + u * math.cos(t)


def side_rise(kit, rise, phi):
    """Tufts on the flanks lie flatter, so the coat stays within the old
    width."""
    return rise * (1.0 - 0.4 * kit.smoothstep(45.0, 100.0, abs(phi)))


def tuft(kit, part, surface, core, direction, base_r, rise, sweep, back, tipped, tip_r=TUFT_TIP,
         section=TUFT_SECTION, segments=TUFT_SEGMENTS, sink=TUFT_SINK):
    """A soft spine tuft: a fat cone with a round tip that leans back.

    It rises from inside `surface` where the ray from `core` along
    `direction` meets it; the centre of its round tip stands `rise` above
    the surface and `sweep` along it toward `back`, so the tufts of one row
    lie over the roots of the next. The profile is the tangent hull of a
    base circle `base_r` (buried `sink` under the surface, left open) and the
    tip sphere, so the side runs into the tip with no crease. The section is
    wider across than it stands (`section`). A `tipped` tuft is the tip
    colour from where its side meets the round tip, so the colour edge lies
    on the rounded part of the outline."""
    hit, normal = surface.project(core, Vector(core) + Vector(direction))
    b = Vector(back) - normal * normal.dot(Vector(back))
    if b.length < 1e-6:
        b = normal.orthogonal()
    b.normalize()
    tip = hit + normal * rise + b * sweep
    base = hit - normal * sink
    length = (tip - base).length
    frame = kit.frame_from(base, tip - base, b)
    alpha = math.asin(max(-0.95, min(0.95, (base_r - tip_r) / length)))
    start = (base_r, 0.0)
    tangent = (tip_r * math.cos(alpha), length + tip_r * math.sin(alpha))
    half = alpha + (math.pi / 2 - alpha) / 2
    cap = [(tip_r * math.cos(half), length + tip_r * math.sin(half)), (0.0, length + tip_r)]
    if not tipped:
        kit.lathe(part, "spine", frame, [start, tangent] + cap, segments, scale_xy=section)
        return
    kit.lathe(part, "spine", frame, [start, tangent], segments, scale_xy=section)
    kit.lathe(part, "tip", frame, [tangent] + cap, segments, scale_xy=section)


def cap_radius(phi):
    """Angular radius of the cap round CAP_UP (phi 0 toward the face): high
    over the brow, low over the cheeks at the sides, with a fringe of
    rounded points round the face, one in the middle of the brow."""
    c = math.cos(phi)
    base = 1.34 - 0.2 * c if c > 0 else 1.34 - 0.05 * c
    base += 0.22 * math.sin(phi) ** 2
    fringe = (0.05 + 0.11 * max(0.0, c) ** 0.7) * (abs(math.cos(FRINGE_LOBES * phi / 2)) ** 1.6 - 0.45)
    return base + fringe


def shell(kit, part, material, surface, core, up, front, radius, lift, dome, tuck=0.006, segments=54,
          rings=((0.4, 3), (0.75, 3), (0.92, 2))):
    """A soft cap hugging a head (the sheep's `tuft`): a shell `lift` above
    `surface` round the direction `up` (seen from `core`), domed `dome`
    higher in the middle, its outline the angular radius `radius(phi)` (phi 0
    toward `front`), rolling down to a rim `tuck` under the surface. Each
    ring is (fraction of the radius, step): the inner rings take every third
    or second rim vertex, so only the rim carries the fine outline (54
    segments, six to each of the nine fringe points, so each point is
    rounded and not a V of straight edges), and the facets of the inner
    rings stay above the head."""
    core, c = Vector(core), Vector(up).normalized()
    e1 = Vector(front) - c * Vector(front).dot(c)
    e1.normalize()
    e2 = c.cross(e1).normalized()

    def point(theta, phi, height):
        d = c * math.cos(theta) + (e1 * math.cos(phi) + e2 * math.sin(phi)) * math.sin(theta)
        hit, normal = surface.hit(core, d)
        if hit is None:
            hit, normal = surface.nearest(core + d)
        return hit + normal * height

    phis = [2 * math.pi * k / segments for k in range(segments)]
    verts = [point(0.0, 0.0, lift + dome)]
    ring_ids = [[0]]
    for t, step in list(rings) + [(1.0, 1)]:
        ids = []
        for phi in phis[::step]:
            height = -tuck if t >= 1.0 else (lift + dome * (1.0 - t * t)) * (1.0 - t ** 6) ** 0.5
            ids.append(len(verts))
            verts.append(point(radius(phi) * t, phi, height))
        ring_ids.append(ids)
    faces = []
    for lower, upper in zip(ring_ids, ring_ids[1:]):
        faces += kit._stitch(lower, upper)
    a, b, cc = (verts[i] for i in faces[0][:3])
    if (b - a).cross(cc - a).dot(verts[0] - core) < 0:
        faces = [list(reversed(f)) for f in faces]
    return part.add(verts, faces, material)


def eye(kit, part, surface, core, target):
    """The squirrel's eye: a big ink pad with a round glint up and to the
    viewer's left (+X for a hedgehog facing +Y, the same world direction for
    both eyes), set in from the rim so the eye's edge does not fold it."""
    pad = kit.Part("eye")
    centre, normal = kit.pad(pad, "ink", surface, target, core, EYE_H / 2, EYE_W / 2, 0.006, u_hint=(0, 0, 1),
                             rim=0.006, dome=0.006, segments=10, rings=(0.0, 0.6, 0.9, 1.0),
                             lift=(1.0, 0.85, 0.35, None))
    up = Vector((0, 0, 1)) - normal * normal.z
    up.normalize()
    side = Vector((1.0, 0.0, 0.0)) - normal * normal.x - up * up.x
    side.normalize()
    glint_centre = centre + up * (EYE_H * GLINT_UP) + side * (EYE_W * GLINT_SIDE)
    kit.pad(pad, "glint", kit.Surface(pad), glint_centre, centre + normal * 0.2, GLINT / 2, GLINT / 2, 0.004,
            u_hint=(0, 0, 1), rim=0.004, segments=10, rings=(0.0, 0.8, 1.0), lift=(1.0, 0.9, None))
    part.extend(pad)


def ear(kit, part, surface, sx):
    """A small round ear at a top corner of the face: a thick cream disc
    revolved about its facing (forward and up, so the lining shows from the
    game camera), its back half sunk into the head, with a pink lining pad
    that follows its outline."""
    theta, phi = EAR_AT
    d, _ = face_dir(HEAD_AXIS, (0.0, 0.0, 1.0), theta, sx * phi)
    hit, normal = surface.project(HEAD_C, HEAD_C + d)
    centre = hit + normal * (EAR_R - EAR_SINK)
    facing = Vector((sx * EAR_FACING.x, EAR_FACING.y, EAR_FACING.z)).normalized()
    frame = kit.frame_from(centre, facing, normal)
    disc = kit.Part("ear")
    profile = [(0.0, -EAR_T), (EAR_R * 0.8, -EAR_T * 0.8), (EAR_R, 0.0), (EAR_R * 0.8, EAR_T * 0.8), (0.0, EAR_T)]
    kit.lathe(disc, "cream", frame, profile, EAR_SEGMENTS)
    kit.pad(disc, "pink", kit.Surface(disc), centre + facing * EAR_T, centre, LINING_R, LINING_R,
            0.003, u_hint=normal, rim=0.004, segments=EAR_SEGMENTS, rings=(0.0, 0.75, 1.0), lift=(1.0, 0.7, None),
            project="parallel")
    part.extend(disc)


def stub_leg(kit, part, material, pivot, inward, length):
    """The leg: from the paw's open top rim, `length` under the pivot, a
    short band to a ring on the pivot (which no swing moves), then a cone up
    into the body to LEG_ABOVE over the pivot."""
    profile = [(LEG_R, 0.0), (LEG_R * 0.85, length), (0.0, length + LEG_ABOVE)]
    return kit.lathe(part, material, kit._leg_frame(pivot, inward, -length), profile, FOOT_SEGMENTS)


def paw_profile():
    """A round mitten from the sole up to the leg: the whole visible foot.
    The sole is a shallow cone nobody sees."""
    return [(0.0, 0.0), (PAW_R, PAW_H * 0.34), (PAW_R * 0.8, PAW_H * 0.78), (LEG_R, PAW_H)]


def toe(profile, forward, spread):
    """`lathe` sections that reach a paw's toe forward (+Y in the leg frame
    here) and widen it, as the squirrel's."""
    top = profile[-1][1]
    out = []
    for _, z in profile:
        w = (1.0 - z / top) ** 1.2
        out.append((1.0, 1.0 + (spread - 1.0) * w, forward * w))
    return out


def bean(kit):
    """The body's core form."""
    def chest(p, d):
        low = kit.smoothstep(0.6, -0.4, d.z) * max(0.0, d.y)
        p.y += CHEST_REACH * low
        p.x *= 1.0 + CHEST_WIDEN * low
        return p

    part = kit.Part("bean")
    kit.blob(part, "coat", BODY_C, deform=chest, **BODY)
    return part


def head_ball(kit):
    part = kit.Part("head")
    kit.blob(part, "cream", HEAD_C, **HEAD)
    return part


def snout(kit):
    part = kit.Part("snout")
    kit.blob(part, "cream", HEAD_C + SNOUT_AT, **SNOUT)
    return part


def build_parts(kit, space):
    parts = {o.name: kit.Part(o.name) for o in bpy.data.objects if o.type == "MESH"}

    # body: the bean, and the rows of tufts on it
    body_part = parts["Hedgehog_Body"]
    core_form = bean(kit)
    body_part.extend(core_form)
    body = kit.Surface(core_form)
    core = BODY_C + Vector((0.0, 0.03, 0.0))
    for theta, phis, base_r, rise, sweep, tip_at in BODY_ROWS:
        for phi in phis:
            d, away = face_dir(BODY_AXIS, (0.0, 0.0, 1.0), theta, phi)
            tuft(kit, body_part, body, core, d, base_r, side_rise(kit, rise, phi), sweep, away,
                 tip_at is not None and abs(phi) >= tip_at)

    # head: the cream ball, the cap with its fringe, the crown tufts
    head_part = parts["Hedgehog_Head"]
    ball = head_ball(kit)
    head_part.extend(ball)
    head = kit.Surface(ball)
    shell(kit, head_part, "coat", head, HEAD_C, CAP_UP, (0.0, 1.0, 0.0), cap_radius, CAP_LIFT, CAP_DOME)
    for theta, phis, base_r, rise, sweep, tip_at in HEAD_ROWS:
        for phi in phis:
            d, away = face_dir(HEAD_AXIS, (0.0, 0.0, 1.0), theta, phi)
            tuft(kit, head_part, head, HEAD_C, d, base_r, side_rise(kit, rise, phi), sweep, away,
                 tip_at is not None and abs(phi) >= tip_at, sink=HEAD_TUFT_SINK)

    # snout and nose button
    head_part.extend(snout(kit))
    kit.blob(head_part, "ink", HEAD_C + SNOUT_AT + NOSE_AT, *NOSE, res=2)

    # eyes, blush and ears on the cream face
    for sx in (1.0, -1.0):
        ear(kit, head_part, head, sx)
        eye(kit, head_part, head, HEAD_C + Vector((sx * 0.01, 0.0, 0.0)),
            HEAD_C + Vector((sx * EYE_AT.x, EYE_AT.y, EYE_AT.z)))
        kit.blush(head_part, "pink", head, HEAD_C, HEAD_C + Vector((sx * BLUSH_AT.x, BLUSH_AT.y, BLUSH_AT.z)),
                  BLUSH_H, BLUSH_W, segments=8)

    # feet: round mittens on stubs, in each leg pivot's frame
    for i in range(4):
        pivot = space[f"Hedgehog_LegPivot{i}"]
        foot = parts[f"Hedgehog_Foot{i}"]
        hip = pivot.translation
        inward = -LEG_INWARD if hip.x > 0 else LEG_INWARD
        stub_leg(kit, foot, "paw", pivot, inward, hip.z - PAW_H)
        profile = paw_profile()
        kit.pivot_foot(foot, "paw", pivot, inward, -hip.z, profile, segments=FOOT_SEGMENTS,
                       sections=toe(profile, 0.012, 1.15))
    return parts


def rebuild_coloured(kit, party_style, obj, part, space):
    """`kit.rebuild_mesh` for a node whose faces share the palette material.

    Each face's colour key (`part.materials`) becomes its vertex colour, the
    albedo for the on-screen colour in COLOURS, written to the "Color"
    attribute the palette material reads; the node keeps the one material.
    Names, transform, parent and animation stay as they are."""
    if not part.verts:
        raise RuntimeError(f"{obj.name}: empty part")
    albedo = {key: party_style.screen_to_albedo(value) for key, value in COLOURS.items()}
    inv = space[obj.name].inverted()
    old = obj.data
    name = old.name
    old.name = name + ".old"
    mesh = bpy.data.meshes.new(name)
    bm = bmesh.new()
    colour = bm.loops.layers.float_color.new("Color")
    bverts = [bm.verts.new(inv @ v) for v in part.verts]
    for face, slot in part.faces:
        try:
            f = bm.faces.new([bverts[i] for i in face])
        except ValueError:
            continue
        f.smooth = True
        rgb = albedo[part.materials[slot]]
        for loop in f.loops:
            loop[colour] = (rgb[0], rgb[1], rgb[2], 1.0)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bm.normal_update()
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(bpy.data.materials[PALETTE])
    mesh.color_attributes.active_color = mesh.color_attributes["Color"]
    mesh.color_attributes.render_color_index = mesh.color_attributes.active_color_index
    obj.data = mesh
    for slot in obj.material_slots:
        slot.link = "DATA"
    for modifier in list(obj.modifiers):
        obj.modifiers.remove(modifier)
    if old.users == 0:
        bpy.data.meshes.remove(old)
    kit.REBUILT.add(obj.name)


def build(kit, party_style):
    space = kit.clip_pose_space(list(bpy.data.objects), "HedgehogIdle", 1)
    for name, part in build_parts(kit, space).items():
        rebuild_coloured(kit, party_style, bpy.data.objects[name], part, space)
    party_style.set_surface(bpy.data.materials[PALETTE], ROUGHNESS)


# ------------------------------------------------------------------ checks
def core_object(name, part, parent, space):
    """A closed core form as an object under `parent`, for the checks only
    (never saved): at rest it sits where `build` put it."""
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([tuple(v) for v in part.verts], [], [list(f) for f, _ in part.faces])
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = bpy.data.objects[parent]
    obj.matrix_parent_inverse = space[parent].inverted()
    return obj


def head_island_report(kit):
    """The glint check for Hedgehog_Head, whose islands include the eye
    glints: each island's narrowest width across at the runtime scale, as
    kit.thickness_report measures it. The glints are the islands whose
    every face carries the glint colour (COLOURS["glint"] as the vertex
    colour `rebuild_coloured` writes) and need kit.GLINT_MINIMUM; every
    other island of the node needs kit.THICKNESS_MINIMUM."""
    import party_style

    glint = Vector(party_style.screen_to_albedo(COLOURS["glint"]))
    dirs = []
    for i in range(300):
        z = 1 - (i + 0.5) / 300
        r = math.sqrt(1 - z * z)
        a = i * 2.399963
        dirs.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    obj = bpy.data.objects["Hedgehog_Head"]
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.transform(obj.matrix_world)
    bm.faces.ensure_lookup_table()
    colour = bm.loops.layers.float_color["Color"]
    glints, others = [], []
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
        thin, dmin = min(widths, key=lambda w: w[0])
        across = min(w for w, d in widths if abs(d.dot(dmin)) < 0.1) * SCALE
        is_glint = all((Vector(loop[colour][:3]) - glint).length < 1e-3 for g in island for loop in g.loops)
        (glints if is_glint else others).append((across, thin * SCALE))
    bm.free()
    glint_text = ", ".join(f"{a:.4f}" + (" <--" if a < kit.GLINT_MINIMUM else "") for a, _ in sorted(glints))
    if len(glints) != 2:
        glint_text += f"  <-- {len(glints)} GLINT ISLANDS, 2 EXPECTED"
    under = [a for a, thin in others if a < kit.THICKNESS_MINIMUM and thin < 0.2]
    narrowest = min(a for a, _ in others)
    other_text = f"{len(others)} other islands, narrowest {narrowest:.3f}"
    if under:
        other_text += " <-- UNDER: " + ", ".join(f"{a:.3f}" for a in sorted(under))
    print(f"CHECK Hedgehog_Head islands across (game units): glints (at least {kit.GLINT_MINIMUM}) {glint_text}; "
          f"{other_text} (at least {kit.THICKNESS_MINIMUM})")


def bounds_report(kit):
    """Per clip, at every frame, the bounds hedgehogModel.unit.ts takes:
    three.js `Box3.setFromObject`, which turns each mesh's own bounding box
    with its node, so a turned head counts with the corners of its box.
    Its limits: lowest point -0.012, width 0.25, length 0.46, top 0.27."""
    scene = bpy.context.scene
    objs = list(bpy.data.objects)
    meshes = kit.mesh_objects(PREFIX)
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
        low, size = 1e9, Vector((0.0, 0.0, 0.0))
        for frame in range(1, end + 1):
            for o in objs:
                o.location, o.rotation_euler, o.scale = rest[o.name]
            scene.frame_set(frame)
            dg = bpy.context.evaluated_depsgraph_get()
            pts = [o.evaluated_get(dg).matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
            lo = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
            hi = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
            low = min(low, lo.z)
            size = Vector(map(max, size, Vector((hi.x - lo.x, hi.y - lo.y, hi.z))))
        flag = "" if low >= -0.012 and size.x <= 0.25 and size.y <= 0.46 and size.z <= 0.27 else "  <-- OUT OF BOUNDS"
        print(f"CHECK bounds {track:14s} (mesh boxes) lowest {low:+.3f}, width {size.x:.3f}, length {size.y:.3f}, "
              f"top {size.z:.3f}{flag}")
    for o in objs:
        if o.animation_data:
            for t in o.animation_data.nla_tracks:
                t.mute = mutes[(o.name, t.name)]
        o.location, o.rotation_euler, o.scale = rest[o.name]
    scene.frame_set(1)
    bpy.context.view_layer.update()


def check(kit):
    objects = list(bpy.data.objects)
    idle = kit.clip_pose_space(objects, "HedgehogIdle", 1)
    kit.size_report(PREFIX, REFERENCE, space=idle, scale=SCALE)
    kit.size_report(PREFIX, REPLACED, space=idle)
    kit.triangle_report(PREFIX, BUDGET)
    # The glints are islands of Hedgehog_Head (one palette node with the
    # head and its face parts), so the node takes the glint floor here and
    # head_island_report holds every other island of it to 0.03.
    kit.thickness_report(PREFIX, SCALE, floors={"Hedgehog_Head": kit.GLINT_MINIMUM})
    head_island_report(kit)
    bounds_report(kit)
    # attachment and proportions on the closed core forms (see the module
    # docstring); the feet are measured as they are
    made = [core_object("Check_BodyCore", bean(kit), "Hedgehog_BodyPivot", idle),
            core_object("Check_HeadCore", head_ball(kit), "Hedgehog_HeadPivot", idle),
            core_object("Check_SnoutCore", snout(kit), "Hedgehog_HeadPivot", idle)]
    bpy.context.view_layer.update()
    kit.proportion_report("Check_BodyCore", ["Check_HeadCore", "Check_SnoutCore"])
    feet = [f"Hedgehog_Foot{i}" for i in range(4)]
    kit.clip_report("Check_BodyCore", "Check_HeadCore", feet, feet, [])
    for obj in made:
        mesh = obj.data
        bpy.data.objects.remove(obj)
        bpy.data.meshes.remove(mesh)
