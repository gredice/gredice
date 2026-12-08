"""Parts the bare-headed gardeners share: the braided gardener, the flower
gardener, the young farmer girl, the teen gardener and the bald gardener.

They wear the gardeners' overalls without the sun hat, so their hair and
headwear are the silhouette the game camera sees first. This module holds
what two or more of them use, on the shared rig and face of
`party_avatars/figure.py`: a face with the options they need (skin tones,
a child's face, eyes inside glasses), the cap of hair that gives a bare head
its hairline, chains of soft lumps for plaits, locks and bunches, hoops,
bands laid over the hair and flowers.

Hair that rests on the body hangs from `BodyPivot`: the head pitches up to
47 degrees each way, and a long lock under `HeadPivot` would swing through
the chest. Each such lock starts with a lump on the head, close to the head
pivot's height, which the first body lump overlaps in every pose.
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


# ------------------------------------------------------------------ head
def scaled_head(scale):
    """The gardener's head `scale` times the size (a child's is bigger)."""
    def scaled(value):
        return tuple(v * scale for v in value) if isinstance(value, tuple) else value * scale

    shape = dict(F.HEAD)
    for key in ("rx", "ry", "rz"):
        shape[key] = scaled(shape[key])
    return shape


def face(fig, surface, ink, glint, rosy, skin=None, brow=None, centre=F.HEAD_C, reach=None, eye_x=0.2,
         eye_z=0.025, eye_size=(0.21, 0.14), glint_size=0.058, blush=(0.33, -0.125), blush_size=(0.105, 0.15),
         nose=0.046, nose_z=-0.062, ear_size=0.098, ear_at=(0.445, 0.0, -0.05), smile_width=0.06,
         smile_z=-0.178, smile_dip=0.032, brow_points=((0.15, 0.198), (0.205, 0.2), (0.255, 0.176)),
         brow_width=0.046):
    """`figure.face` with what these gardeners change: ears that stand clear
    of the hair, a child's bigger eyes and smaller nose, heavier brows over
    glasses. Offsets are from `centre`; `brow` None leaves the brows out.
    Returns the eye centres and normals by side, for glasses."""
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
        kit.blush(fig.part(f"{n['blush']}_{name}", "HeadPivot"), rosy, surface, centre,
                  at(sx * blush[0], blush[1]), blush_size[0], blush_size[1], segments=12)
        if brow is not None:
            # the inner end is the higher one: level or lower, it reads as a frown from above
            points = [surface.project(centre, at(sx * x, z))[0] for x, z in brow_points]
            fig.strip(f"{n['brow']}_{name}", brow, surface, points, brow_width, 0.036, segments=6, pivot="HeadPivot")
        if skin is not None:
            kit.blob(fig.part(f"{n['ear']}_{name}", "HeadPivot"), skin,
                     centre + Vector((sx * ear_at[0], ear_at[1], ear_at[2])), ear_size * 0.62, ear_size * 0.8,
                     ear_size, res=3)
    points = [surface.project(centre, at(t * smile_width, smile_z - smile_dip * (1.0 - t * t)))[0]
              for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
    kit.smile(fig.part(n["smile"], "HeadPivot"), ink, surface, points, F.SMILE_R, segments=F.SMILE_SEGMENTS)
    if nose is not None:
        tip, normal = surface.project(centre, at(0.0, nose_z))
        kit.blob(fig.part(n["nose"], "HeadPivot"), rosy, tip + normal * (nose * 0.2), nose * 1.0, nose * 0.85,
                 nose * 0.9, res=2)
    return eyes


# ------------------------------------------------------------------ hair
def cap(fig, mat, node="Hair", offset=(0.0, -0.08, 0.07), rx=0.5, ry=(0.46, 0.4), rz=(0.37, 0.41), res=5,
        centre=F.HEAD_C, soft=0.92, **shape):
    """The hair of a bare head: one soft form a little bigger than the head
    and set back and up from it, so the face comes out of it under a
    hairline across the forehead and down past the ears. `ry` is (back,
    front) and `rz` (down, up). Returns the part."""
    part = fig.part(node, "HeadPivot")
    fig.kit.blob(part, mat, centre + Vector(offset), rx, ry, rz, res=res, ex=soft, ey=soft, ez=soft, **shape)
    return part


def lumps(kit, part, mat, path, res=2, soft=0.8, squash=(0.95, 0.9, 1.08)):
    """A chain of soft lumps through `path` [(x, y, z, radius)]: a plait, a
    wavy lock, a bunch. Neighbours must overlap."""
    for x, y, z, r in path:
        kit.blob(part, mat, Vector((x, y, z)), r * squash[0], r * squash[1], r * squash[2], res=res, ex=soft,
                 ey=soft, ez=soft)


def lobe(kit, part, mat, origin, rx, ry, rz, roll=0.0, pitch=0.0, yaw=0.0, res=3, **shape):
    """One soft tuft at `origin`, turned as `turned` describes: a fringe
    swept to one side, a tuft sticking out."""
    kit.blob(part, mat, None, rx, ry, rz, res=res, frame=turned(origin, pitch, roll, yaw), **shape)


def outer(surface, core, direction, reach=1.5):
    """The outermost point of `surface` along `direction` from `core`, and
    its normal: where something lying on a lumpy head of hair goes. (A ray
    cast out from `core` stops at the first wall it meets from inside.)"""
    direction = Vector(direction).normalized()
    hit, normal = surface.hit(Vector(core) + direction * reach, -direction)
    if hit is None:
        hit, normal = surface.nearest(Vector(core) + direction * reach)
    return hit, normal


def over_head(surface, core, angles, lean=0.0):
    """Points on `surface` along an arc over the head: for each angle in
    degrees from straight up (negative toward -X), the outermost point along
    the ray from `core`, which leans `lean` forward at the top."""
    points = []
    for angle in angles:
        a = math.radians(angle)
        points.append(outer(surface, core, (math.sin(a), lean * math.cos(a), math.cos(a)))[0])
    return points


def round_head(surface, core, azimuth, elevation):
    """The outermost point of `surface`, and its normal, seen from `core`
    `azimuth` degrees round the head (0 = the front, positive toward +X) and
    `elevation` degrees above level: where a wreath's flower or a clip goes."""
    a, e = math.radians(azimuth), math.radians(elevation)
    return outer(surface, core, (math.sin(a) * math.cos(e), math.cos(a) * math.cos(e), math.sin(e)))


# ------------------------------------------------------------------ details
def ring(kit, part, mat, frame, radius, tube, segments=16, sides=6, scale_xy=(1.0, 1.0), squash=1.0):
    """A closed hoop round the frame's +Z: a rim, a hair tie, a rolled
    scarf. `tube` is its section radius, `squash` flattens the section
    along the frame's +Z."""
    profile = [(radius + tube * math.cos(2 * math.pi * k / sides), tube * squash * math.sin(2 * math.pi * k / sides))
               for k in range(sides + 1)]
    kit.lathe(part, mat, frame, profile, segments, scale_xy=scale_xy)


def leaf(kit, part, mat, frame, length, width, thickness, point=0.55, res=(2, 2, 1)):
    """A soft leaf lying in the frame's XY plane from the origin along +X,
    narrowing to its tip."""
    kit.blob(part, mat, None, length / 2, width / 2, thickness / 2, res=res, ex=0.9,
             frame=frame @ Matrix.Translation(Vector((length / 2, 0.0, 0.0))), taper={"x": ("y", -point)})


def flower(kit, petal_part, petal_mat, centre_part, centre_mat, frame, radius, petals=6, thickness=0.05,
           notch=0.32, eye=0.36):
    """A flower lying in the frame's XY plane: one soft disc scalloped into
    `petals`, domed on top and closed underneath, and a round centre.
    `notch` is how deep the gaps between petals cut, `eye` the centre's
    radius as a fraction. 4 * 4 * petals + 18 triangles."""
    count = petals * 4
    half = thickness / 2
    verts = [Vector((0.0, 0.0, half))]
    for f, z in ((0.55, half * 0.86), (1.0, 0.0)):
        for k in range(count):
            a = 2 * math.pi * k / count
            r = f * radius * (1.0 - notch * (0.5 - 0.5 * math.cos(petals * a)) ** 1.5)
            verts.append(Vector((r * math.cos(a), r * math.sin(a), z)))
    verts.append(Vector((0.0, 0.0, -half)))
    under = len(verts) - 1
    faces = []
    for k in range(count):
        n = (k + 1) % count
        faces.append([0, 1 + k, 1 + n])
        faces.append([1 + k, 1 + count + k, 1 + count + n, 1 + n])
        faces.append([1 + count + n, 1 + count + k, under])
    petal_part.add([frame @ v for v in verts], faces, petal_mat)
    # the centre: a low dome, its open edge sunk in the petals
    sides, r = 6, radius * eye
    verts = [Vector((0.0, 0.0, half + r * 0.55))]
    for f, z in ((0.62, half + r * 0.38), (1.0, half * 0.6)):
        verts += [Vector((f * r * math.cos(2 * math.pi * k / sides), f * r * math.sin(2 * math.pi * k / sides), z))
                  for k in range(sides)]
    faces = []
    for k in range(sides):
        n = (k + 1) % sides
        faces.append([0, 1 + k, 1 + n])
        faces.append([1 + k, 1 + sides + k, 1 + sides + n, 1 + n])
    centre_part.add([frame @ v for v in verts], faces, centre_mat)
