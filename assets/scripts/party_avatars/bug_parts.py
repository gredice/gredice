"""Parts the bug avatars share (bumblebee, butterfly, ladybug).

These three are not two-legged figures (`figure.FLYER_RIG`, `CRAWLER_RIG`):
the bumblebee and the butterfly hover as large bugs, the ladybug crawls on
six legs. They keep the avatars' face kit and finish, so this module holds
what a bug needs on top of `party_avatars/figure.py`:

- `axis_frame`: the frame of a body that hangs nose up in a hover.
- `face`: the avatars' face on any round head, tipped up toward the game
  camera, with `white_eye` for a head too dark for ink eyes.
- `antennae`: two stalks from the crown to ball tips.
- `stub_leg`: a short round leg from inside a body to a ball foot.
- `mirrored`: the L side of a part built for the R side.
- `clearance_report`: how deep a moving part (a wing, a shell half) reaches
  into the parts it must stay clear of, over every motion extreme.
- `side_report`: how close the R side's wings or shell half come to the
  bug's middle, where they would meet their mirror images.

Everything is authored in the rest pose (Blender world, +Z up, the bug faces
+Y, its L nodes are on -X), like `figure.py`.
"""

import math

import bpy
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

from party_avatars import figure as F


def axis_frame(origin, pitch):
    """The frame of a body whose nose points `pitch` (radians) above level:
    local +Y is the nose axis, +Z the back (dorsal side), +X the world's."""
    c, s = math.cos(pitch), math.sin(pitch)
    o = Vector(origin)
    return Matrix(((1.0, 0.0, 0.0, o.x), (0.0, c, -s, o.y), (0.0, s, c, o.z), (0.0, 0.0, 0.0, 1.0)))


def mirrored(kit, part):
    """The L side of an R part: x negated, winding reversed."""
    out = kit.Part()
    out.materials = list(part.materials)
    out.verts = [Vector((-v.x, v.y, v.z)) for v in part.verts]
    out.faces = [(list(reversed(f)), s) for f, s in part.faces]
    return out


def stub_leg(kit, part, material, top, top_radius, foot, foot_radius, segments=8):
    """A short round leg: the tangent hull of a ball at `top` (inside the
    body, or on a leg pivot) and a ball foot."""
    kit.capsule(part, material, top, top_radius, foot, foot_radius, segments=segments, arc=3, mid=0)


# ------------------------------------------------------------------ face
def face_point(centre, reach, tilt, x, z):
    """A point on the face plane `reach` in front of `centre`, by (x, z),
    with the whole plane tipped `tilt` (radians) up about the head centre."""
    c, s = math.cos(tilt), math.sin(tilt)
    return centre + Vector((x, reach * c - z * s, reach * s + z * c))


def white_eye(fig, side, surface, core, target, size, white, ink, glint, pupil=(0.7, 0.72, 0.06),
              glint_size=0.058, dome=0.02, segments=16):
    """An eye with a white: a cream oval, a big ink pupil raised on it and
    a glint at the viewer's upper left.

    `size` is the white's (height, width); `pupil` its height and width as
    fractions of that, and how far it is raised. The white keeps the eye
    readable on a dark head, where ink alone disappears.
    """
    kit = fig.kit
    return kit.eye(fig.part(f"EyeWhite_{side}", "HeadPivot"), fig.part(f"EyeGlint_{side}", "HeadPivot"), surface,
                   core, target, size[0], size[1], white, glint, glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0),
                   dome=dome, segments=segments, glint_segments=9,
                   pupil=(fig.part(f"Eye_{side}", "HeadPivot"), ink, pupil[0], pupil[1], pupil[2]),
                   glint_raise=pupil[2] + 0.14, glint_side=0.1)


def face(fig, surface, centre, reach, ink, glint, rosy, tilt=0.0, eye=(0.2, 0.03), eye_size=(0.21, 0.14),
         glint_size=0.058, white=None, pupil=(0.7, 0.72, 0.06), blush=(0.33, -0.125), blush_size=(0.105, 0.15),
         smile=(0.06, -0.178, 0.032), smile_material=None, smile_radius=F.SMILE_R, nose=None, nose_z=-0.062,
         nose_material=None, brow=None, brow_points=((0.15, 0.198), (0.205, 0.2), (0.255, 0.176))):
    """The portraits' face on a bug's head: oval eyes set wide with a glint
    at the viewer's upper left, blush and a small smile.

    Offsets are (x, z) from `centre` on the face plane `reach` in front of
    it; `tilt` tips that plane up about the head centre, so the whole face
    looks up at the game camera. `white` (a material) gives the eyes a
    white under an ink pupil, for a dark head. `smile` is (half width, z,
    dip) and `smile_radius` half its stroke (0.022 is the thinnest the
    thickness floor allows); None leaves the mouth to the design. `nose` is
    its size, `brow` the brow material.
    """
    kit = fig.kit

    def at(x, z):
        return face_point(centre, reach, tilt, x, z)

    for side, sx in F.SIDES:
        core = centre + Vector((sx * 0.05, 0.0, 0.0))
        target = at(sx * eye[0], eye[1])
        if white is None:
            kit.eye(fig.part(f"Eye_{side}", "HeadPivot"), fig.part(f"EyeGlint_{side}", "HeadPivot"), surface, core,
                    target, eye_size[0], eye_size[1], ink, glint, glint_size=glint_size, glint_dir=(1.0, 0.0, 0.0),
                    dome=0.022, segments=16, glint_segments=9, glint_raise=0.2, glint_side=0.14)
        else:
            white_eye(fig, side, surface, core, target, eye_size, white, ink, glint, pupil=pupil,
                      glint_size=glint_size)
        if rosy is not None and blush is not None:
            kit.blush(fig.part(f"Blush_{side}", "HeadPivot"), rosy, surface, centre, at(sx * blush[0], blush[1]),
                      blush_size[0], blush_size[1], segments=12)
        if brow is not None:
            # the inner end is the higher one: level or lower, it reads as a frown from above
            points = [surface.project(centre, at(sx * x, z))[0] for x, z in brow_points]
            fig.strip(f"Brow_{side}", brow, surface, points, 0.046, 0.036, segments=6, pivot="HeadPivot")
    if smile is not None:
        width, z, dip = smile
        points = [surface.project(centre, at(t * width, z - dip * (1.0 - t * t)))[0]
                  for t in (-1.0, -0.55, 0.0, 0.55, 1.0)]
        kit.smile(fig.part("Smile", "HeadPivot"), smile_material or ink, surface, points, smile_radius,
                  segments=F.SMILE_SEGMENTS)
    if nose is not None:
        tip, normal = surface.project(centre, at(0.0, nose_z))
        kit.blob(fig.part("Nose", "HeadPivot"), nose_material or rosy, tip + normal * (nose * 0.2), nose,
                 nose * 0.85, nose * 0.9, res=2)


def antennae(fig, stalk, tip, centre, path, radius=0.03, ball=0.08, ball_res=3):
    """Two antennae from the crown, up and out to a ball tip.

    `path` is the stalk for the R side as (x outward, y, z) offsets from the
    head centre; the first point is inside the head. The balls stand above
    and outside the eyes, clear of the face from the game camera.
    """
    kit = fig.kit
    for side, sx in F.SIDES:
        points = [centre + Vector((sx * x, y, z)) for x, y, z in path]
        curve, _ = kit.catmull_rom(points, samples=2)
        kit.tube(fig.part(f"Antenna_{side}", "HeadPivot"), stalk, curve, [radius] * len(curve), segments=6,
                 cap_rings=1, cap_start=False)
        kit.blob(fig.part(f"AntennaTip_{side}", "HeadPivot"), tip, points[-1], ball, ball, ball, res=ball_res)


# ------------------------------------------------------------------ checks
def clearance_report(kit, prefix, poses, pairs, label="clearance"):
    """How deep moving parts reach into the parts they must stay clear of.

    `pairs` are (moving node, static node, pivot or None, radius): the
    vertices of the moving node farther than `radius` from the pivot (its
    root, which is buried on purpose) are tested against the closed mesh of
    the static node in every pose of `poses`. Prints the deepest reach per
    pair with its pose; under about 0.01 nothing shows.
    """
    O = bpy.data.objects
    rest = {o.name: o.matrix_basis.copy() for o in O}
    worst = {}
    for pose, offsets in poses.items():
        for o in O:
            o.matrix_basis = rest[o.name]
        kit.apply_pose(offsets)
        dg = bpy.context.evaluated_depsgraph_get()
        trees = {}
        for mover, static, pivot, radius in pairs:
            if static not in trees:
                verts, polys = kit._world_mesh(O[prefix + static], dg)
                trees[static] = BVHTree.FromPolygons(verts, polys)
            verts = kit._world_mesh(O[prefix + mover], dg)[0]
            if pivot is not None:
                origin = O[prefix + pivot].matrix_world.translation
                verts = [v for v in verts if (v - origin).length > radius]
            depth = kit._depth_into(trees[static], verts)
            key = (mover, static)
            if depth > worst.get(key, (-1.0, ""))[0]:
                worst[key] = (depth, pose)
    for o in O:
        o.matrix_basis = rest[o.name]
    bpy.context.view_layer.update()
    text = ", ".join(f"{a} in {b} {depth:.3f} ({pose})" for (a, b), (depth, pose) in worst.items())
    flag = "  <-- CLIPS" if any(depth > 0.012 for depth, _ in worst.values()) else ""
    print(f"CHECK {label}: {text}{flag}")


def side_report(kit, prefix, poses, nodes, label="wing sides"):
    """How close the R-side nodes come to the bug's middle (x = 0) over
    every pose, in the body pivot's frame, and in the seated pose (folded
    wings, tucked legs): under 0 they would pass through their mirror
    images on the L side."""
    O = bpy.data.objects
    rest = {o.name: o.matrix_basis.copy() for o in O}
    closest, perched = (1e9, ""), float("nan")
    for pose, offsets in poses.items():
        for o in O:
            o.matrix_basis = rest[o.name]
        kit.apply_pose(offsets)
        dg = bpy.context.evaluated_depsgraph_get()
        to_body = O[prefix + "BodyPivot"].matrix_world.inverted()
        x = min((to_body @ v).x for node in nodes for v in kit._world_mesh(O[prefix + node], dg)[0])
        if x < closest[0]:
            closest = (x, pose)
        if pose == "seated":
            perched = x
    for o in O:
        o.matrix_basis = rest[o.name]
    bpy.context.view_layer.update()
    flag = "  <-- CROSSES" if closest[0] < 0.0 else ""
    print(f"CHECK {label}: closest to the middle {closest[0]:+.3f} ({closest[1]}), seated {perched:+.3f}{flag}")

