"""Parts the sun-hat gardeners share: the bearded farmer, the grandpa, the
young farmer boy and the orchard keeper.

They all wear the default figure's outfit (`party_avatars/figure.py`: the
straw sun hat, bib overalls, wellingtons) and differ in hair, face, skin,
age and shirt. This module holds what two or more of them use: a face with
the options a beard, a moustache, an old man or a child needs, moustache
tufts, the back of a head of hair, hair lumps and pointed locks. What only
one of them has (the gingham shirt, the child's bigger head and hat) is in
its own module.
"""

from mathutils import Matrix, Vector

from party_avatars import figure as F


# ------------------------------------------------------------------ frames
def surface_frame(point, normal, along, lift=0.0):
    """A frame on a surface: local +Z is the normal, local +X is `along`
    laid into the tangent plane, the origin `lift` above the surface."""
    z = Vector(normal).normalized()
    x = Vector(along) - z * Vector(along).dot(z)
    x.normalize()
    y = z.cross(x).normalized()
    o = Vector(point) + z * lift
    return Matrix(((x.x, y.x, z.x, o.x), (x.y, y.y, z.y, o.y), (x.z, y.z, z.z, o.z), (0.0, 0.0, 0.0, 1.0)))


# ------------------------------------------------------------------ face
def face(fig, surface, ink, glint, rosy, skin=None, brow=None, centre=F.HEAD_C, reach=None, eye_x=0.2,
         eye_z=0.025, eye_size=(0.21, 0.14), glint_size=0.058, blush=(0.33, -0.125), blush_size=(0.105, 0.15),
         nose=0.046, nose_z=-0.062, ears=True, ear_size=0.098, ear_at=(0.445, 0.0, -0.05), smile_width=0.06,
         smile_z=-0.178, smile_dip=0.032, brow_points=((0.15, 0.198), (0.205, 0.2), (0.255, 0.176)),
         brow_width=0.046):
    """`figure.face` with what these gardeners change: a blush that clears
    a beard or a moustache (or none, under freckles), a bigger nose and
    ears on an old face, a smile set lower under a moustache, and every
    offset usable on a bigger head. Offsets are from `centre`."""
    kit, n = fig.kit, F.NAMES

    def at(x, z):
        return F.on_face(x, centre.z + z, centre, reach)

    for name, sx in F.SIDES:
        kit.eye(fig.part(f"{n['eye']}_{name}", "HeadPivot"), fig.part(f"{n['glint']}_{name}", "HeadPivot"), surface,
                centre + Vector((sx * 0.05, 0.0, 0.0)), at(sx * eye_x, eye_z), eye_size[0], eye_size[1], ink, glint,
                glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0), dome=0.022, segments=16, glint_segments=9,
                glint_raise=0.2, glint_side=0.14)
        if blush is not None:
            kit.blush(fig.part(f"{n['blush']}_{name}", "HeadPivot"), rosy, surface, centre,
                      at(sx * blush[0], blush[1]), blush_size[0], blush_size[1], segments=12)
        if brow is not None:
            points = [surface.project(centre, at(sx * x, z))[0] for x, z in brow_points]
            fig.strip(f"{n['brow']}_{name}", brow, surface, points, brow_width, 0.036, segments=6, pivot="HeadPivot")
        if ears and skin is not None:
            kit.blob(fig.part(f"{n['ear']}_{name}", "HeadPivot"), skin,
                     centre + Vector((sx * ear_at[0], ear_at[1], ear_at[2])), ear_size * 0.62, ear_size * 0.8,
                     ear_size, res=3)
    points = [surface.project(centre, at(t * smile_width, smile_z - smile_dip * (1.0 - t * t)))[0]
              for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
    kit.smile(fig.part(n["smile"], "HeadPivot"), ink, surface, points, F.SMILE_R, segments=F.SMILE_SEGMENTS)
    if nose is not None:
        tip, normal = surface.project(centre, at(0.0, nose_z))
        kit.blob(fig.part(n["nose"], "HeadPivot"), rosy, tip + normal * (nose * 0.2), nose * 1.0, nose * 0.85,
                 nose * 0.9, res=2 if nose < 0.06 else 3)


def moustache(fig, mat, head, centre, at=(0.12, -0.13), size=(0.15, 0.075, 0.07), droop=0.35, lift=0.02,
              taper=0.4, res=3, reach=None, node="Moustache"):
    """A moustache of two tufts from under the nose, out round the face and
    down by `droop` (the tangent of the fall), thinner at the outer end.
    `size` is a tuft's half length, half height and half depth."""
    for side, sx in F.SIDES:
        hit, normal = head.project(centre, F.on_face(sx * at[0], centre.z + at[1], centre, reach))
        fig.kit.blob(fig.part(f"{node}_{side}", "HeadPivot"), mat, None, size[0], size[1], size[2], res=res,
                     frame=surface_frame(hit, normal, (sx, 0.0, -droop), lift=lift), ex=0.9,
                     taper={"x": ("y", -taper)})


# ------------------------------------------------------------------ hair
def hair_cap(fig, mat, centre, node="Hair", scale=1.0, drop=0.0, res=5):
    """The back of a head of hair: a cap behind the ears that stays low at
    the back, under the sun hat's brim (hair standing through a brim shows
    as a patch). `drop` lengthens it down the neck."""
    s = scale
    fig.kit.blob(fig.part(node, "HeadPivot"), mat, centre + Vector((0.0, -0.1 * s, -0.08 * s)), 0.495 * s,
                 (0.38 * s, 0.27 * s), (0.31 * s + drop, 0.27 * s), res=res, ex=0.92, ey=0.92, ez=0.92)


def lumps(fig, node, mat, spots, res=2, soft=0.85, pivot="HeadPivot"):
    """Soft lumps in one node: curls, tufts, locks. `spots` are
    (x, y, z, rx, ry, rz) or (x, y, z, r) in design space."""
    part = fig.part(node, pivot)
    for spot in spots:
        x, y, z = spot[:3]
        rx, ry, rz = spot[3:] if len(spot) == 6 else (spot[3],) * 3
        fig.kit.blob(part, mat, Vector((x, y, z)), rx, ry, rz, res=res, ex=soft, ey=soft, ez=soft)


def tuft(kit, part, mat, root, tip, width, thickness, face=(0.0, 1.0, 0.0), res=2, point=0.6):
    """A soft pointed lock or leaf from `root` to `tip`, its flat side
    toward `face`: full at the root and narrowing by `point` to the tip."""
    root, tip = Vector(root), Vector(tip)
    axis = tip - root
    frame = kit.frame_from(root + axis * 0.5, axis, face)  # local z along the lock, local y its face
    kit.blob(part, mat, None, width / 2, thickness / 2, axis.length / 2, res=res, frame=frame, ex=0.85, ez=0.85,
             taper={"z": ("x", -point)})


def mirrored(spots, sx):
    """`spots` of the +X side, for the side with sign `sx`."""
    return [(sx * s[0],) + tuple(s[1:]) for s in spots]
