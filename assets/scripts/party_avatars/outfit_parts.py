"""Parts the outfit gardeners share: the grandma, the botanist, the rain
gardener and the winter gardener.

Their clothes are who they are (a flowered headscarf, a utility vest, a
sou'wester and raincoat, a beanie, scarf and winter coat), on the shared rig
and face of `party_avatars/figure.py`. This module holds what two or more of
them use: a face with the options they need (other skin tones, eyes inside
glasses, a beard under the nose), round glasses, chains of soft lumps for
curls, hoops and rolls, buttons, and the coat body: a torso over a flared
skirt with a rolled hem, in place of the gardeners' pear-shaped trousers.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import figure as F


# ------------------------------------------------------------------ frames
def surface_frame(point, normal, along, lift=0.0, spin=0.0):
    """A frame on a surface: local +Z is the normal, local +X is `along`
    laid into the tangent plane (turned `spin` radians about the normal),
    the origin `lift` above the surface."""
    z = Vector(normal).normalized()
    x = Vector(along) - z * Vector(along).dot(z)
    if x.length < 1e-6:
        x = z.orthogonal()
    x.normalize()
    y = z.cross(x).normalized()
    o = Vector(point) + z * lift
    frame = Matrix(((x.x, y.x, z.x, o.x), (x.y, y.y, z.y, o.y), (x.z, y.z, z.z, o.z), (0.0, 0.0, 0.0, 1.0)))
    return frame @ Matrix.Rotation(spin, 4, "Z") if spin else frame


def turned(origin, pitch=0.0, roll=0.0, yaw=0.0):
    """A frame at `origin` turned `yaw` about +Z, then `roll` about its own
    +Y (positive lowers its +X end), then `pitch` about its own +X (positive
    leans its +Z back, toward -Y)."""
    return (Matrix.Translation(Vector(origin)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(roll, 4, "Y")
            @ Matrix.Rotation(pitch, 4, "X"))


def direction(azimuth, elevation):
    """The unit vector `azimuth` degrees round from the front (positive
    toward +X) and `elevation` degrees above level: where something lies on
    a head, a scarf or a head of hair, seen from its centre."""
    a, e = math.radians(azimuth), math.radians(elevation)
    return Vector((math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))


# ------------------------------------------------------------------ face
def face(fig, surface, ink, glint, rosy, skin=None, brow=None, centre=F.HEAD_C, reach=None, eye_x=0.2,
         eye_z=0.025, eye_size=(0.21, 0.14), glint_size=0.058, blush=(0.33, -0.125), blush_size=(0.105, 0.15),
         nose=0.046, nose_z=-0.062, ears=True, ear_size=0.098, ear_at=(0.445, 0.0, -0.05), ear_res=3, smile=True,
         smile_width=0.06, smile_z=-0.178, smile_dip=0.032,
         brow_points=((0.15, 0.198), (0.205, 0.2), (0.255, 0.176)), brow_width=0.046):
    """`figure.face` with what the outfits change: brows that clear a pair
    of glasses or a hat's edge, a blush and a nose that clear a rim or a
    beard, ears left out under curls (`ears` False, or the sides that
    show, such as "R"), a smile set in a beard. Offsets are from `centre`;
    `brow` None leaves the brows out. Returns the eye centres
    and normals by side, for glasses."""
    kit, n = fig.kit, F.NAMES

    def at(x, z):
        return F.on_face(x, centre.z + z, centre, reach)

    eyes = {}
    for name, sx in F.SIDES:
        eyes[name] = kit.eye(fig.part(f"{n['eye']}_{name}", "HeadPivot"),
                             fig.part(f"{n['glint']}_{name}", "HeadPivot"), surface,
                             centre + Vector((sx * 0.05, 0.0, 0.0)), at(sx * eye_x, eye_z), eye_size[0], eye_size[1],
                             ink, glint, glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0), dome=0.022, segments=16,
                             glint_segments=9, glint_raise=0.2, glint_side=0.14)
        if blush is not None:
            kit.blush(fig.part(f"{n['blush']}_{name}", "HeadPivot"), rosy, surface, centre,
                      at(sx * blush[0], blush[1]), blush_size[0], blush_size[1], segments=12)
        if brow is not None:
            # the inner end is the higher one: level or lower, it reads as a frown from above
            points = [surface.project(centre, at(sx * x, z))[0] for x, z in brow_points]
            fig.strip(f"{n['brow']}_{name}", brow, surface, points, brow_width, 0.036, segments=6, pivot="HeadPivot")
        if skin is not None and (ears is True or (ears and name in ears)):
            kit.blob(fig.part(f"{n['ear']}_{name}", "HeadPivot"), skin,
                     centre + Vector((sx * ear_at[0], ear_at[1], ear_at[2])), ear_size * 0.62, ear_size * 0.8,
                     ear_size, res=ear_res)
    if smile:
        points = [surface.project(centre, at(t * smile_width, smile_z - smile_dip * (1.0 - t * t)))[0]
                  for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
        kit.smile(fig.part(n["smile"], "HeadPivot"), ink, surface, points, F.SMILE_R, segments=F.SMILE_SEGMENTS)
    if nose is not None:
        tip, normal = surface.project(centre, at(0.0, nose_z))
        kit.blob(fig.part(n["nose"], "HeadPivot"), rosy, tip + normal * (nose * 0.2), nose * 1.0, nose * 0.85,
                 nose * 0.9, res=2)
    return eyes


def glasses(fig, eyes, mat, rim=0.142, tube=0.024, lift=0.03, centre=F.HEAD_C, arms=True):
    """Round rims round the eyes, a bridge over the nose and an arm back
    toward each ear, with nothing over the eyes (GAME_ART.md, "Avatar").
    `eyes` is {side: (centre, normal)} from `face`; `rim` is a rim's radius,
    `tube` its section radius and `lift` its height off the eye. `arms` True
    curves each arm round the temple to the ear; a point (on the +X side,
    mirrored for the other) runs a short straight arm to it instead, for a
    head whose hair or curls it ends in; False leaves the arms out."""
    kit = fig.kit
    part = fig.part("Glasses", "HeadPivot")
    rims = {}
    for side, _ in F.SIDES:
        eye, normal = eyes[side]
        # local +X is the wearer's +X, local -Y is up
        rims[side] = surface_frame(eye, normal, (1.0, 0.0, 0.0), lift=lift)
        ring(kit, part, mat, rims[side], rim, tube, segments=14, sides=5)
    a, b = rims["L"] @ Vector((rim * 0.97, -0.035, 0.0)), rims["R"] @ Vector((-rim * 0.97, -0.035, 0.0))
    kit.tube(part, mat, [a, (a + b) / 2 + Vector((0.0, 0.012, 0.012)), b], [tube] * 3, segments=6)
    if arms is False:
        return
    for side, sx in F.SIDES:
        start = rims[side] @ Vector((sx * rim * 0.97, -0.03, 0.0))
        if arms is not True:
            end = Vector((sx * arms[0], arms[1], arms[2]))
            kit.tube(fig.part(f"GlassesArm_{side}", "HeadPivot"), mat, [start, end], [tube] * 2, segments=5,
                     cap_end=False)
            continue
        curve, _ = kit.catmull_rom([start, Vector((sx * 0.462, 0.2, start.z)),
                                    centre + Vector((sx * 0.475, 0.03, 0.035))], samples=3)
        kit.tube(fig.part(f"GlassesArm_{side}", "HeadPivot"), mat, curve, [tube] * len(curve), segments=6)


# ------------------------------------------------------------------ soft parts
def dome(kit, part, mat, surface, core, toward, radius, height, across=None, spin=0.0, segments=12, outline=None,
         rings=(0.0, 0.4, 0.7, 0.9, 1.0)):
    """A soft dome swelling out of `surface` where the ray from `core`
    along `toward` meets it: a big curl or a lock on a head of hair, a
    quilted pad. It is `radius` up and down (`across` side to side, the
    same if None) and stands `height` proud at its middle, falling away to
    a soft edge; every triangle of it shows, so it is rounder for its cost
    than a lump half sunk in the surface. Neighbours should overlap."""
    lift = [(1.0 - t * t) ** 0.75 for t in rings[:-1]] + [None]
    kit.pad(part, mat, surface, Vector(core) + Vector(toward), core, radius, radius if across is None else across,
            height, rim=0.012, rings=rings, lift=lift, segments=segments, rotate=spin, outline=outline)


def lumps(kit, part, mat, spots, res=2, soft=0.85, sx=1.0):
    """Soft lumps in one node: curls, tufts, a bunch. `spots` are
    (x, y, z, r) or (x, y, z, rx, ry, rz) in design space; `sx` -1 mirrors
    them to the other side. Neighbours must overlap."""
    for spot in spots:
        x, y, z = spot[:3]
        rx, ry, rz = spot[3:] if len(spot) == 6 else (spot[3],) * 3
        kit.blob(part, mat, Vector((sx * x, y, z)), rx, ry, rz, res=res, ex=soft, ey=soft, ez=soft)


def ring(kit, part, mat, frame, radius, tube, segments=16, sides=6, scale_xy=(1.0, 1.0), squash=1.0):
    """A closed hoop round the frame's +Z: a rim, a collar roll, a wound
    scarf. `tube` is its section radius, `squash` flattens the section
    along the frame's +Z."""
    profile = [(radius + tube * math.cos(2 * math.pi * k / sides), tube * squash * math.sin(2 * math.pi * k / sides))
               for k in range(sides + 1)]
    kit.lathe(part, mat, frame, profile, segments, scale_xy=scale_xy)


def leaf(kit, part, mat, root, tip, face, width, thickness, res=2, point=0.55, belly=0.0):
    """A soft leaf or a cloth tail from `root` to `tip`, its flat face
    toward `face`: narrowing by `point` to the tip (negative: wider at the
    tip). `belly` bows the middle toward `face`."""
    root, tip = Vector(root), Vector(tip)
    axis = tip - root
    length = axis.length
    frame = kit.frame_from(root + axis * 0.5, axis, face)  # local z along the leaf, local y its face

    def bow(local, direction):
        t = local.z / (length / 2)
        return Vector((local.x, local.y + belly * (1.0 - t * t), local.z))

    kit.blob(part, mat, None, width / 2, thickness / 2, length / 2, res=res, frame=frame, ex=0.85, ez=0.85,
             taper={"z": ("x", -point)}, deform=bow if belly else None)


def button(fig, node, mat, at, radius, pivot="BodyPivot", proud=0.45, squash=1.0):
    """A round button half sunk into a surface at `at`, a (point, normal)
    pair such as `on_body` or `Surface.project` returns. `squash` under 1
    makes it a toggle, taller than it is wide."""
    hit, normal = at
    depth = radius * 0.5
    fig.kit.blob(fig.part(node, pivot), mat, None, radius * squash, radius, depth, res=2,
                 frame=surface_frame(hit, normal, (1.0, 0.0, 0.0), lift=depth * (proud - 0.5)))


# ------------------------------------------------------------------ coat
COAT_SKIRT = dict(top=1.0, hem=0.53, waist=0.262, flare=0.325, roll=0.016, depth=0.8, segments=20)


def coat(fig, mat, torso=None, skirt=None, hem=None, names=("Torso", "CoatSkirt", "CoatHem")):
    """A coat's body in place of the overalls: the gardener's torso and,
    over the hips, a skirt that flares to a rolled hem at mid thigh, closed
    underneath. The thighs' hip balls stand inside it, so it is the body the
    legs are checked against. `hem` is the hem roll's material (None: the
    coat's). Returns the surfaces later details lie on: {"torso", "skirt",
    "body" (both), "core"}."""
    kit = fig.kit
    s = dict(COAT_SKIRT, **(skirt or {}))
    kit.blob(fig.part(names[0], "BodyPivot"), mat, F.TORSO_C, **(torso or F.TORSO))
    top, low, waist, flare, roll = s["top"], s["hem"], s["waist"], s["flare"], s["roll"]
    span = top - low
    # from the pole underneath, out to the hem, up the flare and in under the torso
    profile = [(0.0, low + 0.05), (flare * 0.82, low + 0.03), (flare - 0.012, low + 0.004)]
    body = [(flare, low + span * 0.1), (flare * 0.985 + waist * 0.015, low + span * 0.22),
            (flare * 0.62 + waist * 0.38, low + span * 0.52), (waist, low + span * 0.8),
            (waist * 0.86, top - 0.02), (0.0, top + 0.02)]
    if hem is None:
        profile += body
    else:
        profile += [(flare * 0.9, low + span * 0.12), (0.0, low + span * 0.12)]
    part = fig.part(names[1], "BodyPivot")
    frame = Matrix.Identity(4)
    if hem is None:
        kit.lathe(part, mat, frame, profile, s["segments"], scale_xy=(1.0, s["depth"]))
    else:
        # the skirt stands in a hem roll of another colour
        kit.lathe(part, mat, frame, [(0.0, low + 0.02), (flare * 0.9, low + 0.02)] + body, s["segments"],
                  scale_xy=(1.0, s["depth"]))
        ring(kit, fig.part(names[2], "BodyPivot"), hem, Matrix.Translation(Vector((0.0, 0.0, low + 0.045))),
             flare - 0.01, 0.045 + roll, segments=s["segments"], sides=6, scale_xy=(1.0, s["depth"]), squash=0.95)
    torso_surface = kit.Surface(fig.part(names[0]))
    return {"torso": torso_surface, "skirt": kit.Surface(part), "body": fig.surface(names[0], names[1]),
            "core": F.TORSO_C + Vector((0.0, 0.0, 0.05))}


def tapered_strip(fig, node, mat, surface, points, widths, thickness, segments=6, sink=0.3, samples=2,
                  pivot="BodyPivot"):
    """`Figure.strip` with a width that changes along it: `widths` are
    spread evenly from the first point to the last, and `thickness` is the
    thickness where it is of average width (it grows with the width). A
    sideburn that broadens into a beard, a scarf's end."""
    kit = fig.kit
    curve, _ = kit.catmull_rom(points, samples=samples)
    centres, normals = [], []
    for p in curve:
        hit, normal = surface.nearest(p)
        centres.append(hit + normal * (thickness * (0.5 - sink)))
        normals.append(normal)
    last = len(centres) - 1
    tangents = [(centres[min(last, i + 1)] - centres[max(0, i - 1)]).normalized() for i in range(len(centres))]
    sides = [t.cross(n).normalized() for t, n in zip(tangents, normals)]
    # the sweep's section is `radius` across the surface and `radius * squash` out of it
    radii = [w / 2 for w in kit.lerp_radii(list(widths), len(centres))]
    kit._sweep(fig.part(node, pivot), mat, centres, tangents, sides, radii, segments, 2,
               squash=thickness / (sum(widths) / len(widths)))


def on_body(surface, x, z, y=1.0):
    """The point of a body surface (and its normal) straight in front of
    (`x`, `z`) on the figure's middle plane, or behind it with `y` -1."""
    hit, normal = surface.hit(Vector((x, y, z)), Vector((0.0, -y, 0.0)))
    if hit is None:
        hit, normal = surface.nearest(Vector((x, y * 0.3, z)))
    return hit, normal


def front_strip(fig, node, mat, surface, x, z_top, z_low, width, thickness, steps=6, sink=0.3):
    """A band straight down the front of a body at `x`: a coat's placket,
    the opening of a vest."""
    points = [on_body(surface, x, z_top + (z_low - z_top) * k / steps)[0] for k in range(steps + 1)]
    fig.strip(node, mat, surface, points, width, thickness, sink=sink)
