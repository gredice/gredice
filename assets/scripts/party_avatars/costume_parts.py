"""Parts the costume avatars share: the garden gnome, the mushroom sprite,
the beekeeper and the garden chef.

Each of them wears something the gardeners do not (a pointed hat, a
toadstool cap, a veil, a toque), on the shared rig and face of
`party_avatars/figure.py`. This module holds what two or more of them use:
a face with the options the costumes need, frames for tilted hats and for
details laid on a surface, leaves, buttons, a belt and the smaller head
that leaves room for a tall hat under the height limit.
"""

import math

from mathutils import Matrix, Vector

from party_avatars import figure as F


# ------------------------------------------------------------------ frames
def tilted(origin, tilt, roll=0.0):
    """A hat frame at `origin`: local +Z leans `tilt` radians back (toward
    -Y) and `roll` toward +X, local +Y stays forward."""
    return Matrix.Translation(Vector(origin)) @ Matrix.Rotation(roll, 4, "Y") @ Matrix.Rotation(tilt, 4, "X")


def surface_frame(point, normal, along, lift=0.0):
    """A frame on a surface: local +Z is the normal, local +X is `along`
    laid into the tangent plane, the origin `lift` above the surface."""
    z = Vector(normal).normalized()
    x = Vector(along) - z * Vector(along).dot(z)
    x.normalize()
    y = z.cross(x).normalized()
    o = Vector(point) + z * lift
    return Matrix(((x.x, y.x, z.x, o.x), (x.y, y.y, z.y, o.y), (x.z, y.z, z.z, o.z), (0.0, 0.0, 0.0, 1.0)))


def spline(kit, points, radii, samples=2):
    """Catmull-Rom through `points` with a radius per control point: the
    curve and one radius per curve point, for `kit.tube`."""
    curve, _ = kit.catmull_rom(points, samples=samples)
    radius, _ = kit.catmull_rom([(r, 0.0, 0.0) for r in radii], samples=samples)
    return curve, [max(0.0, r.x) for r in radius]


# ------------------------------------------------------------------ head
def small_head(scale=0.94):
    """The gardener's head a little smaller, for a figure whose tall hat
    needs the room (the height limit is 1.70 game units)."""
    def scaled(value):
        return tuple(v * scale for v in value) if isinstance(value, tuple) else value * scale

    shape = dict(F.HEAD)
    for key in ("rx", "ry", "rz"):
        shape[key] = scaled(shape[key])
    return shape


def face(fig, surface, ink, glint, rosy, skin=None, brow=None, centre=F.HEAD_C, reach=None, eye_x=0.2,
         eye_z=0.025, eye_size=(0.21, 0.14), glint_size=0.058, blush=(0.33, -0.125), blush_size=(0.105, 0.15),
         nose=0.046, nose_z=-0.062, ears=True, ear_size=0.098, ear_at=(0.445, 0.0, -0.05), smile=True,
         smile_width=0.06, smile_z=-0.178, smile_dip=0.032,
         brow_points=((0.15, 0.198), (0.205, 0.2), (0.255, 0.176)), brow_width=0.046):
    """`figure.face` with what the costumes change: no smile under a beard,
    a blush that clears a moustache, bigger ears, heavier brows, and every
    offset usable on a smaller head. Offsets are from `centre`."""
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
    if smile:
        points = [surface.project(centre, at(t * smile_width, smile_z - smile_dip * (1.0 - t * t)))[0]
                  for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
        kit.smile(fig.part(n["smile"], "HeadPivot"), ink, surface, points, F.SMILE_R, segments=F.SMILE_SEGMENTS)
    if nose is not None:
        tip, normal = surface.project(centre, at(0.0, nose_z))
        kit.blob(fig.part(n["nose"], "HeadPivot"), rosy, tip + normal * (nose * 0.2), nose * 1.0, nose * 0.85,
                 nose * 0.9, res=2 if nose < 0.06 else 3)


# ------------------------------------------------------------------ details
def button(fig, node, mat, surface, core, target, radius, pivot="BodyPivot", proud=0.45):
    """A round button half sunk into a surface, where the ray from `core`
    through `target` meets it."""
    kit = fig.kit
    hit, normal = surface.project(core, target)
    depth = radius * 0.5
    kit.blob(fig.part(node, pivot), mat, None, radius, radius, depth, res=2,
             frame=surface_frame(hit, normal, (1.0, 0.0, 0.0), lift=depth * (proud - 0.5)))


def leaf(kit, part, mat, root, tip, face, width, thickness, res=3, point=0.55, belly=0.0):
    """A soft leaf from `root` to `tip`, its flat face toward `face`: widest
    a third of the way along and narrowing to the tip. `belly` bows the
    middle toward `face`."""
    root, tip = Vector(root), Vector(tip)
    axis = tip - root
    length = axis.length
    frame = kit.frame_from(root + axis * 0.5, axis, face)  # local z along the leaf, local y its face

    def bow(local, direction):
        t = local.z / (length / 2)
        return Vector((local.x, local.y + belly * (1.0 - t * t), local.z))

    kit.blob(part, mat, None, width / 2, thickness / 2, length / 2, res=res, frame=frame, ex=0.85, ez=0.85,
             taper={"z": ("x", -point)}, deform=bow if belly else None)


def belt(fig, node, mat, z, rx, ry, half_height, bulge=0.018, segments=20, pivot="BodyPivot"):
    """A belt round a body at height `z`: a rounded band on the ellipse
    (rx, ry), its edges tucked into the body."""
    kit = fig.kit
    tuck = 0.03
    profile = [(rx - tuck, -half_height - 0.012), (rx + bulge * 0.7, -half_height * 0.7), (rx + bulge, 0.0),
               (rx + bulge * 0.7, half_height * 0.7), (rx - tuck, half_height + 0.012)]
    kit.lathe(fig.part(node, pivot), mat, Matrix.Translation(Vector((0.0, 0.0, z))), profile, segments,
              scale_xy=(1.0, ry / rx))


def add_closed(part, mat, verts, faces):
    """Add a closed shell whose faces all wind the same way, turned so its
    normals point out (by its signed volume)."""
    volume = 0.0
    for face in faces:
        a = verts[face[0]]
        for i in range(1, len(face) - 1):
            volume += a.dot(verts[face[i]].cross(verts[face[i + 1]]))
    if volume < 0:
        faces = [list(reversed(face)) for face in faces]
    part.add(verts, faces, mat)


# ------------------------------------------------------------------ outfits
STRAP_PATH = ((30, 0.122), (58, 0.138), (90, 0.15), (125, 0.135), (158, 0.1), (196, 0.06))


def straps(fig, mat, torso, path=STRAP_PATH, width=0.08, thickness=0.036, node="Strap"):
    """A strap over each shoulder, laid on the torso through `path`:
    (angle over the shoulder with 0 = front, 90 = top, 180 = back; x)."""
    for name, sx in F.SIDES:
        points = []
        for phi, x in path:
            a = math.radians(phi)
            hit, _ = torso.project(Vector((sx * x, 0.0, 1.0)), Vector((sx * x, math.cos(a), 1.0 + math.sin(a))))
            points.append(hit)
        fig.strip(f"{node}_{name}", mat, torso, points, width, thickness)


def overalls(fig, shirt, trousers, pocket, buckles, bib_z=1.075, bib_half=(0.18, 0.175), pocket_z=1.03,
             buckle_at=(0.118, 1.2), strap_path=STRAP_PATH, torso=None, waist=None):
    """`figure.overalls` with the bib where the costume wants it (a chef's
    bib is lower, under the jacket's buttons) and no collar. Returns the
    same surfaces: {"torso", "bib", "chest", "core"}."""
    kit, n = fig.kit, F.NAMES
    kit.blob(fig.part(n["torso"], "BodyPivot"), shirt, F.TORSO_C, **(torso or F.TORSO))
    torso_surface = kit.Surface(fig.part(n["torso"]))
    kit.blob(fig.part(n["trousers"], "BodyPivot"), trousers, F.WAIST_C, **(waist or F.WAIST))
    core = F.TORSO_C + Vector((0.0, 0.0, 0.05))
    fig.panel(n["bib"], trousers, torso_surface, Vector((0.0, 0.2, bib_z)), core, bib_half[0], bib_half[1],
              height=0.03, power=3.6)
    bib = kit.Surface(fig.part(n["bib"]))
    if pocket is not None:
        fig.panel(n["pocket"], pocket, bib, Vector((0.0, 0.22, pocket_z)), core, 0.068, 0.112, height=0.014,
                  power=3.4, segments=18, rim=0.01)
    straps(fig, trousers, torso_surface, strap_path, node=n["strap"])
    for name, sx in F.SIDES:
        fig.buckle(f"{n['buckle']}_{name}", buckles, bib, core, Vector((sx * buckle_at[0], 0.2, buckle_at[1])),
                   0.046)
    return {"torso": torso_surface, "bib": bib, "chest": fig.surface(n["torso"], n["bib"]), "core": core}
